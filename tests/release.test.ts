import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { backup, DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openLedger, type Draft, type Kind } from '../server/ledger.ts';
import { openAccounts } from '../server/accounts.ts';
import { migrate } from '../server/migrations.ts';
import { amount, normalize, reminderPreview, turn } from '../server/voice.ts';
import { validateEnglishFields } from '../server/voice-english.ts';
import { dashboard } from '../server/dashboard.ts';
import { cleanRows, imageType, stageImport, todayIST, undoImport } from '../server/imports.ts';

const values:[string,number|undefined][]=[
 ['५० रुपये',5000],['५० रुपये ५० पैसे',5050],['1.05',105],['0.01',1],['99999.99',9999999],
 ['100000',undefined],['0',undefined],['2.005',undefined],['-50',undefined],['negative fifty',undefined],
 ['50 paise',50],['50 rupees',5000],['fifty rupees paanch paise',5005],['pachaas rupaye',5000],
 ['tees',3000],['chaalis',4000],['bees',2000],['do sau',20000],['teen hazaar',300000],
 ['one lakh',undefined],['two ten',undefined],['20 30',undefined],['dedh sau',undefined],['999999999999',undefined],
 ['2.2',220],['2.22',222],['10 rupees 100 paise',undefined],['50 rupees 3.5 paise',undefined],
 ['mera khata',undefined],['₹40',4000],['2,000',200000],['७० रुपये',7000]
];
for(const [phrase,want] of values)test('amount: '+phrase,()=>assert.equal(amount(normalize(phrase)),want));

function database(){
 const l=openLedger(':memory:'); openAccounts(l);migrate(l.db);
 for(const shop of ['a','b']){
  l.db.prepare('INSERT INTO shop(id,expires) VALUES(?,?)').run(shop,Date.now()+60000);
  l.db.prepare('INSERT INTO person(shop,id,name,alias) VALUES(?,?,?,?)').run(shop,'auto','Raju','Raju Auto');
  l.db.prepare('INSERT INTO person(shop,id,name,alias) VALUES(?,?,?,?)').run(shop,'dairy','Raju','Raju Dairy');
 }
 return l;
}
function post(l:ReturnType<typeof database>,kind:Kind,amount:number,date=todayIST()){
 const draft:Draft={id:randomUUID(),version:1,date,person:'auto',expected:l.statement('a','auto').person.version,kind,amount,ready:true};
 l.save('a',draft);return l.confirm('a',draft.id,draft.version,randomUUID());
}
test('additive migrations can be applied twice to an existing ledger',()=>{
 const l=openLedger(':memory:');openAccounts(l);
 l.db.prepare('INSERT INTO shop VALUES(?,?)').run('old',Date.now()+60000);
 l.db.prepare('INSERT INTO person(shop,id,name,alias) VALUES(?,?,?,?)').run('old','p','Asha','Asha');
 migrate(l.db);migrate(l.db);
 assert.equal(l.db.prepare('SELECT COUNT(*) AS n FROM schema_version').get()?.n,4);
 assert.equal(l.people('old')[0].phone,null);l.db.close();
});
test('both directions stay separate and overpaying either side fails',()=>{
 const l=database();
 post(l,'sale',1000);post(l,'purchase',800);post(l,'paid',500);
 assert.throws(()=>post(l,'received',1001),/zyada/);
 assert.throws(()=>post(l,'paid',301),/zyada/);
 const st=l.statement('a','auto');
 assert.deepEqual([st.receivablePaise,st.payablePaise],[1000,300]);l.db.close();
});
test('bare Raju produces safe choices and cannot be confirmed',()=>{
 const l=database();
 const preview=turn(l,'a',{text:'Raju ko pachaas udhaar diya'});
 assert.equal(preview.kind,'clarification');assert.deepEqual(preview.choices,['Raju Auto','Raju Dairy']);
 assert.throws(()=>l.confirm('a',preview.draftId,preview.version,randomUUID()),/Review/);
 l.db.close();
});
test('a missed name lets the user select the only account without losing the amount',()=>{
 const l=database();
 l.db.prepare('DELETE FROM person WHERE shop=? AND id=?').run('a','dairy');
 const clarification=turn(l,'a',{text:'Rajo ko pachaas rupaye udhaar diya'});
 assert.equal(clarification.kind,'clarification');
 assert.equal(clarification.needsAccount,true);
 const draft={draftId:clarification.draftId,version:clarification.version};
 assert.throws(()=>turn(l,'a',{...draft,accountChoiceId:'dairy'}),/from this shop/);
 const preview=turn(l,'a',{...draft,accountChoiceId:'auto'});
 assert.equal(preview.kind,'preview');
 assert.equal(preview.alias,'Raju Auto');
 assert.equal(preview.amountPaise,5000);
 assert.equal(l.statement('a','auto').history.length,0);
 l.confirm('a',preview.draftId,preview.version,randomUUID());
 assert.equal(l.statement('a','auto').receivablePaise,5000);
 l.db.close();
});
test('Whisper spelling उदार दिया resolves credit sale on the current draft',()=>{
 const l=database();
 const missingKind=turn(l,'a',{text:'राजू ऑटो को पचास रुपये'});
 assert.equal(missingKind.kind,'clarification');
 assert.equal(missingKind.needsEntryKind,true);
 const preview=turn(l,'a',{text:'उदार दिया',draftId:missingKind.draftId,version:missingKind.version});
 assert.equal(preview.kind,'preview');
 assert.equal(preview.amountPaise,5000);
 const saved=l.confirm('a',preview.draftId,preview.version,randomUUID());
 assert.equal(saved.entry?.kind,'sale');
 const purchase=turn(l,'a',{text:'राजू ऑटो से बीस रुपये उदार लिये'});
 assert.equal(purchase.kind,'preview');
 assert.equal(l.confirm('a',purchase.draftId,purchase.version,randomUUID()).entry?.kind,'purchase');
 l.db.close();
});
test('local-language amounts and common Whisper spellings are understood in the ledger',()=>{
 const l=database();
 const sale=turn(l,'a',{text:'राजु अटो को पाँच सौ रुपये उदार दिया।'});
 assert.equal(sale.kind,'preview');
 assert.equal(sale.alias,'Raju Auto');
 assert.equal(sale.amountPaise,50000);
 l.confirm('a',sale.draftId,sale.version,randomUUID());
 const payment=turn(l,'a',{text:'राजू ऑटो ने सौ रुपये वापस दिए।'});
 assert.equal(payment.kind,'preview');
 assert.equal(l.confirm('a',payment.draftId,payment.version,randomUUID()).entry?.kind,'received');
 const marathi=turn(l,'a',{text:'राजू ऑटो यांना शंभर रुपये उधारीवर दिले.'});
 assert.equal(marathi.kind,'preview');
 assert.equal(marathi.amountPaise,10000);
 l.db.close();
});
test('rechecking edited speech rebuilds the draft and still requires confirmation',()=>{
 const l=database();
 const original=turn(l,'a',{text:'Raju Auto ko pachaas udhaar diya'});
 assert.equal(original.kind,'preview');
 const edit={draftId:original.draftId,version:original.version,replaceDraft:true};
 assert.throws(()=>turn(l,'a',{...edit,text:'haan',key:randomUUID()}),/full transaction/);
 const revised=turn(l,'a',{...edit,text:'Raju Dairy ko udhaar diya'});
 assert.equal(revised.kind,'clarification');
 assert.equal(revised.say,'Kitne rupaye?');
 const ready=turn(l,'a',{text:'bees',draftId:revised.draftId,version:revised.version});
 assert.equal(ready.kind,'preview');
 assert.equal(ready.alias,'Raju Dairy');
 assert.equal(ready.amountPaise,2000);
 assert.throws(()=>l.confirm('a',original.draftId,original.version,randomUUID()),/Review/);
 assert.equal(l.statement('a','dairy').history.length,0);
 l.db.close();
});
test('voice follow-ups keep the only account and the amount while resolving direction',()=>{
 const l=database();
 l.db.prepare('DELETE FROM person WHERE shop=? AND id=?').run('a','dairy');
 const first=turn(l,'a',{text:'राजू ने पचास रुपये उधार दिए.'});
 assert.equal(first.kind,'clarification');
 assert.equal(first.needsEntryKind,true);
 assert.equal(first.alias,'Raju Auto');
 assert.equal(first.amountPaise,5000);
 const reply=turn(l,'a',{text:'कितना था?',draftId:first.draftId,version:first.version});
 assert.equal(reply.kind,'clarification');
 assert.equal(reply.draftId,first.draftId);
 assert.equal(reply.amountPaise,5000);
 const preview=turn(l,'a',{text:'रकम credit sale',draftId:reply.draftId,version:reply.version});
 assert.equal(preview.kind,'preview');
 assert.equal(preview.alias,'Raju Auto');
 assert.equal(preview.amountPaise,5000);
 assert.equal(l.statement('a','auto').history.length,0);
 const followUp=turn(l,'a',{text:'उसी को उधार दिया',draftId:preview.draftId,version:preview.version});
 assert.equal(followUp.kind,'preview');
 assert.equal(followUp.alias,'Raju Auto');
 assert.equal(followUp.amountPaise,5000);
 l.db.close();
});
test('a number in an account nickname does not replace the amount during clarification',()=>{
 const l=database();
 l.db.prepare('UPDATE person SET alias=? WHERE shop=? AND id=?').run('Raju','a','auto');
 l.db.prepare('UPDATE person SET alias=? WHERE shop=? AND id=?').run('Raju 2','a','dairy');
 const first=turn(l,'a',{text:'Raju ko pachaas rupaye udhaar diya'});
 assert.equal(first.kind,'clarification');
 assert.equal(first.amountPaise,5000);
 const next=turn(l,'a',{text:'Raju 2',draftId:first.draftId,version:first.version});
 assert.equal(next.kind,'preview');
 assert.equal(next.alias,'Raju 2');
 assert.equal(next.amountPaise,5000);
 l.db.close();
});
test('English interpretation matches a local account and keeps saved draft fields across a reply',()=>{
 const l=database();
 l.db.prepare('INSERT INTO person(shop,id,name,alias) VALUES(?,?,?,?)').run('a','ganesh','Ganesh','Ganesh');
 const speech='गणेश ने पचास रुपये उधार दिए।';
 const translated=validateEnglishFields({english:'Ganesh gave 50 rupees on credit.',account:'Ganesh',accountWords:'गणेश',
   rupees:'50',amountWords:'पचास रुपये',entryKind:'unknown',kindWords:''},speech);
 const draft=turn(l,'a',{text:speech},undefined,translated);
 assert.equal(draft.kind,'clarification');
 assert.equal(draft.alias,'Ganesh');
 assert.equal(draft.amountPaise,5000);
 const reply='मैंने उनसे उधार लिया था।';
 const interpreted=validateEnglishFields({english:'I borrowed from them.',account:'Unse',accountWords:'उनसे',
   rupees:'70',amountWords:'सत्तर',entryKind:'received',kindWords:'उधार लिया'},reply);
 assert.equal(interpreted?.account,undefined);
 assert.equal(interpreted?.amountPaise,undefined);
 const review=turn(l,'a',{text:reply,draftId:draft.draftId,version:draft.version},undefined,interpreted);
 assert.equal(review.kind,'preview');
 assert.equal(review.draftId,draft.draftId);
 assert.equal(review.alias,'Ganesh');
 assert.equal(review.amountPaise,5000);
 assert.equal(l.get('a',review.draftId).draft.kind,'purchase');
 assert.equal(l.statement('a','ganesh').history.length,0);
 l.db.close();
});
test('reminders require positive balance and reject changed balances',()=>{
 const l=database();
 const draft=():Draft=>({id:randomUUID(),version:1,date:todayIST()});
 assert.equal(reminderPreview(l,'a',draft(),'auto').kind,'answer');
 post(l,'sale',5000);
 const preview=reminderPreview(l,'a',draft(),'auto');
 post(l,'received',1000);
 assert.throws(()=>l.confirm('a',preview.draftId,preview.version,randomUUID()),/Review/);
 assert.equal(l.db.prepare('SELECT COUNT(*) AS n FROM reminder').get()?.n,0);
 const next=reminderPreview(l,'a',draft(),'auto');
 assert.equal(l.confirm('a',next.draftId,next.version,randomUUID()).phone,null);
 l.db.close();
});
test('photo validation flags ambiguous digits and rejects unsupported bytes',()=>{
 assert.equal(cleanRows({rows:[{nameText:'Raju',amountRupees:'5O',direction:'unknown'}]})[0].amountRupees,null);
 assert.equal(imageType(Uint8Array.from([255,216,255,1])),'image/jpeg');
 assert.throws(()=>imageType(Uint8Array.from([1,2,3,4])),/JPEG or PNG/);
 assert.throws(()=>imageType(new Uint8Array(4_000_001)),/4 MB/);
});
test('imports are isolated, replay-safe, reversible and refuse undo after a correction',()=>{
 const l=database();
 const fixture={rows:[{nameText:'Raju',amountRupees:'50',direction:'sale'},{nameText:'Raju Dairy',amountRupees:'30',direction:'sale'}]};
 const importRows=stageImport(l,'a',fixture);
 assert.equal(importRows.rows[0].personId,null);
 assert.equal(importRows.rows[1].personId,'dairy');
 const {draftId,version}=importRows.rows[0];
 assert.throws(()=>l.confirm('a',draftId,version,randomUUID()),/Review/);
 assert.throws(()=>l.get('b',draftId),/not found/);
 const save=(id:string,batch:string)=>{
  const d=l.get('a',id).draft;
  l.save('a',{...d,version:2,person:'auto',expected:l.statement('a','auto').person.version,kind:'sale',amount:5000,ready:true});
  const key=randomUUID(),receipt=l.confirm('a',id,2,key);
  assert.deepEqual(l.confirm('a',id,2,key),receipt);
  assert.equal(d.importBatch,batch);
  return receipt;
 };
 save(draftId,importRows.batch);
 assert.throws(()=>undoImport(l,'b',importRows.batch),/not found/);
 assert.equal(undoImport(l,'a',importRows.batch).undone,true);
 assert.equal(l.statement('a','auto').receivablePaise,0);
 assert.equal(l.statement('a','auto').history.length,2);
 const second=stageImport(l,'a',fixture);
 const saved=save(second.rows[0].draftId,second.batch);
 const correction:Draft={id:randomUUID(),version:1,date:todayIST(),person:'auto',kind:'sale',amount:2000,target:saved.entry.id,expected:l.statement('a','auto').person.version,ready:true};
 l.save('a',correction);l.confirm('a',correction.id,1,randomUUID());
 assert.throws(()=>undoImport(l,'a',second.batch),/corrected/);
 assert.equal(l.statement('a','auto').receivablePaise,2000);l.db.close();
});
test('aging allocations equal the brute-force receivable across deterministic mixed entries',()=>{
 const l=database();let expected=0,seed=12345;
 for(let i=0;i<75;i++){
  seed=(seed*16807)%2147483647;
  const n=1+seed%2500;
  if(i%3===0&&expected>=n){post(l,'received',n);expected-=n;}
  else{post(l,'sale',n);expected+=n;}
 }
 const stats=dashboard(l,'a');
 assert.equal(stats.receivablePaise,expected);
 assert.equal(Object.values(stats.aging).reduce((total,n)=>total+n,0),expected);
 assert.equal(dashboard(l,'b').receivablePaise,0);l.db.close();
});

test('an online database backup restores confirmed entries and scoped balances',async()=>{
 const l=database();
 const tmp=mkdtempSync(join(tmpdir(),'khata-release-fixture-'));
 try{
   post(l,'sale',4200);post(l,'received',1000);
   const snapshot=join(tmp,'restored.sqlite');
   await backup(l.db,snapshot);
   const db=new DatabaseSync(snapshot,{readOnly:true});
   try{
     assert.equal(db.prepare('PRAGMA quick_check').get()?.quick_check,'ok');
     assert.deepEqual(db.prepare('SELECT amount FROM entry WHERE shop=? ORDER BY rowid').all('a').map(r=>r.amount),[4200,1000]);
     assert.equal(db.prepare('SELECT COUNT(*) AS n FROM entry WHERE shop=?').get('b')?.n,0);
   }finally{db.close();}
 }finally{l.db.close();rmSync(tmp,{recursive:true,force:true});}
});
