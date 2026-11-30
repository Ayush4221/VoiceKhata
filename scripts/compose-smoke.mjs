import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const base=process.env.APP_URL||'http://localhost:4173';
const origin=process.env.APP_ORIGIN||new URL(base).origin;
let cookie='';
for(let i=0;i<45;i++){
  try { if((await fetch(base+'/health',{signal:AbortSignal.timeout(1500)})).ok)break; }
  catch(error){ if(i===44)throw error; }
  await new Promise(resolve=>setTimeout(resolve,1000));
}
const page=await fetch(base+'/');
assert.equal(page.status,200);
assert.match(await page.text(),/Voice Khata/);
async function call(path,body,idempotencyKey){
  const response=await fetch(base+'/api/v1'+path,{
    method:body?'POST':'GET',
    headers:{Origin:origin,Cookie:cookie,...(body?{'Content-Type':'application/json'}:{}),...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},
    body:body?JSON.stringify(body):undefined
  });
  const data=await response.json();
  assert.ok(response.ok,`HTTP ${response.status}: ${data.message??path}`);
  if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
  return data;
}
const guest=await call('/session');
assert.equal(guest.demoAvailable,false);
const expectedSpeech=process.env.TEST_SPEECH_PROVIDER||(process.env.TEST_WHISPER==='1'?'whisper':undefined);
if(expectedSpeech){
  assert.equal(guest.speech,true);
  assert.equal(guest.speechProvider,expectedSpeech);
}
const unavailable=await fetch(base+'/api/v1/demo-sessions',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
assert.equal(unavailable.status,404);
const owner={title:'Compose smoke shop',email:`smoke-${crypto.randomUUID()}@example.test`,password:crypto.randomUUID()};
const shop=await call('/register',owner);
assert.deepEqual(shop.people,[]);
const confirm=draft=>call('/drafts/'+draft.draftId+'/confirm',{version:draft.version},crypto.randomUUID());
const auto=(await confirm(await call('/manual-preview',{name:'Raju',alias:'Raju Auto'}))).person;
const dairy=(await confirm(await call('/manual-preview',{name:'Raju',alias:'Raju Dairy'}))).person;
for(const [env,language] of [['VOICE_SMOKE_HINDI','hi-IN'],['VOICE_SMOKE_MARATHI','mr-IN']]){
  const audio=process.env[env];
  if(!audio)continue;
  assert.equal(guest.speech,true);
  const mime=audio.endsWith('.webm')?'audio/webm':audio.endsWith('.mp4')?'audio/mp4':'audio/wav';
  const form=new FormData();
  form.set('audio',new Blob([await readFile(audio)],{type:mime}),audio.split(/[\\/]/).at(-1));
  form.set('language',language);
  form.set('durationMs','8000');
  form.set('clientTurnId',crypto.randomUUID());
  const response=await fetch(base+'/api/v1/turns',{method:'POST',headers:{Origin:origin,Cookie:cookie},body:form});
  const draft=await response.json();
  assert.ok(response.ok,`${language}: HTTP ${response.status} ${draft.message}`);
  if(expectedSpeech)assert.equal(draft.transcriptionProvider,process.env.TEST_TRANSCRIPTION_PROVIDER||expectedSpeech);
  assert.equal(draft.kind,'preview',`${language}: ${draft.transcript}`);
  assert.equal(draft.alias,'Raju Auto',`${language}: ${draft.transcript}`);
  assert.equal(draft.amountPaise,5000,`${language}: ${draft.transcript}`);
  assert.equal((await call('/people/'+auto.id+'/statement')).history.length,0);
  console.log(`${draft.transcriptionProvider} ${language} audio reached review with the correct account and ₹50.`);
}
const say=(text,draft)=>call('/turns',{text,clientTurnId:crypto.randomUUID(),draftId:draft?.draftId,version:draft?.version,key:crypto.randomUUID()});
const choice=await say('राजू यांना ५० रुपये उधार दिले');
assert.equal(choice.kind,'clarification');
assert.deepEqual(choice.choices,['Raju Auto','Raju Dairy']);
const preview=await say('Auto wale',choice);
assert.equal(preview.kind,'preview');
assert.equal(preview.amountPaise,5000);
const sale=await say('haan',preview);
assert.equal(sale.receivablePaise,5000);
const payment=await say('Raju Auto ne bees diye');
assert.equal((await say('haan',payment)).receivablePaise,3000);
const why=await say('Raju Auto ka balance kyun');
assert.match(why.say,/30 rupaye milne/);
const correction=await call('/manual-preview',{person:auto.id,target:sale.entry.id,amount:'६०.५०',note:'Corrected total'});
assert.equal(correction.amountPaise,6050);
assert.equal(correction.correction.oldAmountPaise,5000);
const before=await call('/people/'+auto.id+'/statement');
assert.equal(before.receivablePaise,3000);
const corrected=await confirm(correction);
assert.equal(corrected.receivablePaise,4050);
assert.equal(corrected.entry.note,'Corrected total');
const after=await call('/people/'+auto.id+'/statement');
assert.equal(after.history.find(entry=>entry.target===sale.entry.id)?.amount,5000);
assert.equal(after.entries.some(entry=>entry.id===sale.entry.id),false);
assert.equal((await call('/people/'+dairy.id+'/statement')).receivablePaise,0);
assert.equal((await call('/dashboard')).receivablePaise,4050);
await call('/logout',{});
cookie='';
await call('/login',{email:owner.email,password:owner.password});
assert.equal((await call('/people/'+auto.id+'/statement')).receivablePaise,4050);
console.log('Compose smoke passed: real shop sign-in, two-Raju clarification, credit, payment and confirmed edit with history.');
