import { createServer, type IncomingMessage } from 'node:http';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { Fault, labels, money, openLedger, types, type Draft } from './ledger.ts';
import { amount, normalize, reminderPreview, turn } from './voice.ts';
import { openAccounts } from './accounts.ts';
import { migrate } from './migrations.ts';
import { dashboard } from './dashboard.ts';
import { mobileSessions } from './mobile.ts';
import { propose } from './fallback.ts';
import { imageType, openingNote, readRegister, stageImport, todayIST, undoImport } from './imports.ts';
import { speechCapabilities, transcribeSpeech } from './speech.ts';
import { interpretVoice, type EnglishFields } from './voice-english.ts';

const port=Number(process.env.PORT??4173);
const origin=process.env.APP_ORIGIN??`http://localhost:${port}`;
const secure=process.env.COOKIE_SECURE==='1'||origin.startsWith('https:');
if(process.env.NODE_ENV==='production'){
  const missing=['SESSION_SECRET','APP_ORIGIN','DB_PATH'].filter(key=>!process.env[key]);
  if(missing.length||!origin.startsWith('https:'))throw Error('Production requires HTTPS APP_ORIGIN and these settings: '+missing.join(', '));
}
const path=process.env.DB_PATH??'data/khata.sqlite';
mkdirSync(dirname(path),{recursive:true});
function sessionSecret(){
  if(process.env.SESSION_SECRET)return process.env.SESSION_SECRET;
  const file=process.env.DEMO_SECRET_FILE;
  if(!file)return randomBytes(32).toString('hex');
  if(!existsSync(file)){
    try{writeFileSync(file,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});}
    catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  }
  const saved=readFileSync(file,'utf8').trim();
  if(!/^[0-9a-f]{64}$/.test(saved))throw Error('Invalid demo session secret file.');
  return saved;
}
const secret=sessionSecret();
const ledger=openLedger(path);
const accounts=openAccounts(ledger);
migrate(ledger.db);
const mobile=mobileSessions(ledger);
const clientIp=(req:IncomingMessage)=>{
  const forwarded=req.headers['x-forwarded-for'];
  return process.env.TRUST_PROXY==='1'&&typeof forwarded==='string'?forwarded.split(',').at(-1)!.trim()||req.socket.remoteAddress:req.socket.remoteAddress;
};
const sign=(id:string)=>createHmac('sha256',secret).update(id).digest('hex');
const ttl=86400_000;
const limits=new Map<string,{count:number;until:number}>();
function limit(key:string,max:number,period:number) {
  const previous=limits.get(key);
  const item=previous&&previous.until>Date.now()?previous:{count:0,until:Date.now()+period};
  if(++item.count>max)throw new Fault(429,'Demo limit reached. Try again later.');
  limits.set(key,item);
}
function cleanup() {
  ledger.db.prepare('DELETE FROM login_session WHERE expires<?').run(Date.now());
  ledger.db.prepare('DELETE FROM mobile_session WHERE refresh_until<?').run(Date.now());
  ledger.db.prepare('DELETE FROM reset_token WHERE expires<?').run(Date.now());
  ledger.db.prepare('DELETE FROM turn WHERE created IS NULL OR created<? OR (created<? AND shop NOT IN (SELECT shop FROM owner))').run(Date.now()-7*86400_000,Date.now()-86400_000);
  ledger.db.prepare('DELETE FROM shop WHERE expires<?').run(Date.now());
  for(const [key,item] of limits) if(item.until<Date.now())limits.delete(key);
}
cleanup();
setInterval(cleanup,3600_000).unref();
function session(req:IncomingMessage,required=true) {
  if(req.headers.authorization){
    const token=req.headers.authorization.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if(!token)throw new Fault(401,'Sign in again.','invalid');
    return mobile.current(token);
  }
  const owned=accounts.current(req.headers.cookie);
  if(owned)return owned;
  const cookie=hasDemo()&&req.headers.cookie?.match(/(?:^|;\s*)khata=([\w-]+)\.([a-f0-9]{64})(?:;|$)/);
  if(cookie){
    const [,id,sig]=cookie;
    const row=timingSafeEqual(Buffer.from(sig),Buffer.from(sign(id)))&&ledger.db.prepare('SELECT id FROM shop WHERE id=? AND expires>?').get(id,Date.now());
    if(row)return id;
  }
  if(required)throw new Fault(401,'Sign in to your shop.');
}
const hasDemo = () => process.env.ENABLE_DEMO==='1';
const cookieFlags = `; HttpOnly; SameSite=Strict; Path=/${secure?'; Secure':''}`;
const csvCell = (value: unknown) => {
  const s=String(value??'');
  return '"'+(/^[\s]*[=+\-@]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';
};
async function sendLink(email:string,purpose:'verify'|'reset'){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)return;
  const token=accounts.link(email,purpose);
  const link=new URL('/',origin);
  link.hash=`${purpose}=${token}`;
  try{
    const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[email],subject:purpose==='verify'?'Verify Voice Khata email':'Reset Voice Khata password',text:link.href}),signal:AbortSignal.timeout(5000)});
    if(!result.ok)console.error('Email delivery failed');
  }catch{console.error('Email service unavailable');}
}
async function read(req:IncomingMessage,max:number) {
  const parts:Buffer[]=[];let count=0;
  for await(const part of req){count+=part.length;if(count>max)throw new Fault(413,'Upload too large.');parts.push(part);}
  return Buffer.concat(parts);
}
async function parse(req:IncomingMessage, shop:string) {
  const type=req.headers['content-type']??'';
  if(!type.startsWith('multipart/form-data')){
    try{return JSON.parse((await read(req,16_384)).toString()||'{}');}
    catch(e){if(e instanceof Fault)throw e;throw new Fault(400,'Invalid JSON.');}
  }
  let form:FormData;
  try{form=await new Response(new Uint8Array(await read(req,2_110_000)),{headers:{'Content-Type':type}}).formData();}
  catch(e){if(e instanceof Fault)throw e;throw new Fault(400,'Invalid audio form.');}
  const file=form.get('audio');
  const duration=Number(form.get('durationMs'));
  if(!(file instanceof Blob)||!file.type.startsWith('audio/')||file.size===0||file.size>2_000_000||!Number.isFinite(duration)||duration<=0||duration>15000)throw new Fault(422,'Use a recording up to 15 seconds and 2 MB.');
  const clientTurnId=String(form.get('clientTurnId')??'');
  if(!/^[\w-]{8,128}$/.test(clientTurnId))throw new Fault(422,'Missing turn ID.');
  const cached=ledger.db.prepare('SELECT body FROM turn WHERE shop=? AND id=?').get(shop,clientTurnId);
  if(cached)return {clientTurnId};
  if(!speechCapabilities.speech)throw new Fault(503,'Speech recording unavailable. Use the typed input.');
  limit('voice:'+shop,80,ttl);
  const marathi=form.get('language')==='mr-IN';
  if(speechCapabilities.speechProvider==='sarvam')limit('provider',Number(process.env.DAILY_SPEECH_LIMIT??200),ttl);
  const transcription=await transcribeSpeech(file,marathi);
  return {...transcription,clientTurnId,draftId:form.get('draftId')||undefined,version:Number(form.get('version')),key:form.get('key'),personId:form.get('personId')||undefined};
}
const root=resolve('dist');
const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=createServer(async(req,res)=>{
  const start=Date.now();
  let routeLabel='page',shopHash:null|string=null,errClass:null|string=null;
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Permissions-Policy','microphone=(self)');
  if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
  res.on('finish',()=>{if(process.env.NODE_ENV==='production')console.log(JSON.stringify({ts:new Date().toISOString(),route:routeLabel,status:res.statusCode,ms:Date.now()-start,shop_hash:shopHash,err_class:errClass}));});
  const send=(code:number,data:unknown)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try{
    const url=new URL(req.url??'/',origin);
    const route=url.pathname;
    if(route==='/health') {
      routeLabel='health';
      ledger.db.exec('BEGIN IMMEDIATE');
      try {ledger.db.exec('UPDATE schema_version SET version=version WHERE version=(SELECT MAX(version) FROM schema_version)');}
      finally {ledger.db.exec('ROLLBACK');}
      return send(200,{ready:true});
    }
    if (!route.startsWith('/api/v1/')) {
      const file=resolve(root,route==='/'?'index.html':'.'+route);
      if(!file.startsWith(root+sep)||!existsSync(file)||!statSync(file).isFile())return send(404,{message:'Page not found. Run npm run build first.'});
      res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':route.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'});createReadStream(file).pipe(res);return;
    }
    const area=route.split('/')[3];
    routeLabel=['auth','register','login','logout','account','sessions','manual-preview','people','drafts','session','demo-sessions','turns','dashboard','version','export','imports'].includes(area)?area:'api';
    const native=req.headers['x-client']==='mobile';
    const mobilePublic=native&&/^\/api\/v1\/(auth\/(register|login|refresh|logout|reset-request|reset|verify)|demo-sessions)$/.test(route);
    if(native&&!/^1\./.test(String(req.headers['x-app-version']??'')))throw new Fault(426,'Update Voice Khata.','app_too_old');
    const bearerOnly=Boolean(req.headers.authorization)&&!req.headers.cookie&&!['register','login','logout','demo-sessions'].includes(area);
    if((req.method==='POST'||req.method==='DELETE') && !mobilePublic && !bearerOnly && req.headers.origin!==origin)throw new Fault(403,'Request origin does not match the app.');
    if(req.method==='GET'&&route==='/api/v1/version')return send(200,{build:process.env.BUILD_ID??'local',schema:Number(ledger.db.prepare('SELECT MAX(version) AS version FROM schema_version').get()?.version),minApp:'1.0.0'});
    if(req.method==='POST'&&native&&['/api/v1/auth/refresh','/api/v1/auth/logout'].includes(route)){
      limit('auth:'+clientIp(req),15,600_000);
      const body=await parse(req,'');
      if(route.endsWith('/refresh'))return send(200,mobile.refresh(body?.refreshToken));
      mobile.revoke(body?.refreshToken);return send(200,{signedOut:true});
    }
    if(req.method==='POST' && /^\/api\/v1\/(auth\/)?(register|login)$/.test(route)){
      if(area==='auth'&&!native)throw new Fault(422,'Use the browser sign-in route.');
      limit('auth:'+clientIp(req),15,600_000);
      const form=await parse(req,'');
      if(!form||typeof form!=='object'||Array.isArray(form))throw new Fault(422,'Invalid account details.');
      const registration=route.endsWith('/register');
      const login=registration?accounts.register(form):accounts.login(form);
      if(registration)void sendLink(String(form.email).trim().toLowerCase(),'verify');
      if(native){
        accounts.revoke(`khata_login=${login.token}`);
        return send(registration?201:200,{...accounts.profile(login.shop),...speechCapabilities,...mobile.issue(login.shop,String(req.headers['x-device']??'Android'))});
      }
      accounts.revoke(req.headers.cookie);
      res.setHeader('Set-Cookie',`khata_login=${login.token}${cookieFlags}; Max-Age=${login.maxAge}`);
      return send(registration?201:200,{...accounts.profile(login.shop),...speechCapabilities});
    }
    if(req.method==='POST'&&/^\/api\/v1\/auth\/(reset-request|reset|verify)$/.test(route)){
      limit('account-link:'+clientIp(req),15,600_000);
      const body=await parse(req,'');
      if(route.endsWith('/reset-request')){
        if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Fault(503,'Email recovery is disabled on this server.');
        const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
        if(ledger.db.prepare('SELECT 1 FROM owner WHERE email=? AND verified_at IS NOT NULL').get(email))void sendLink(email,'reset');
        return send(200,{message:'If an eligible account exists, we sent a link.'});
      }
      accounts.useLink(body?.token,route.endsWith('/verify')?'verify':'reset',body?.password);
      return send(200,{message:'Done. You can sign in.'});
    }
    if(req.method==='POST' && route==='/api/v1/logout'){
      accounts.revoke(req.headers.cookie);
      res.setHeader('Set-Cookie',[`khata_login=${cookieFlags}; Max-Age=0`,`khata=${cookieFlags}; Max-Age=0`]);
      return send(200,{signedOut:true});
    }
    if(req.method==='GET'&&route==='/api/v1/session'){
      const shop=session(req,false);
      return send(200,{...(shop?accounts.profile(shop):{people:[],title:null}),demoAvailable:hasDemo(),...speechCapabilities,recovery:Boolean(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM)});
    }
    if(req.method==='POST' && route==='/api/v1/demo-sessions') {
      if(!hasDemo())throw new Fault(404,'Sample shops are disabled.');
      let shop=native?undefined:session(req,false);
      if(!shop){
        limit('session:'+clientIp(req),30,3600_000);
        shop=randomUUID();
        ledger.db.exec('BEGIN IMMEDIATE');
        try{
          ledger.db.prepare('INSERT INTO shop(id,expires) VALUES(?,?)').run(shop,Date.now()+ttl);
          for(const [name,alias] of [['Raju','Raju Auto'],['Raju','Raju Dairy'],['Shyam','Shyam Supplier']]) ledger.db.prepare('INSERT INTO person(shop,id,name,alias) VALUES(?,?,?,?)').run(shop,randomUUID(),name,alias);
          ledger.db.exec('COMMIT');
        }catch(e){ledger.db.exec('ROLLBACK');throw e;}
        res.setHeader('Set-Cookie',`khata=${shop}.${sign(shop)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secure?'; Secure':''}`);
      }
      return send(201,{...accounts.profile(shop),...speechCapabilities,...(native?mobile.issue(shop,String(req.headers['x-device']??'Android')):{})});
    }
    const shop=session(req)!;
    shopHash=sign(shop).slice(0,12);
    if(req.method==='POST'&&route==='/api/v1/imports'){
      const bytes=await read(req,4_000_000),mediaType=imageType(bytes);
      limit('imports:'+shop,5,ttl);
      limit('imports-global',Number(process.env.PHOTO_DAILY_LIMIT??40),ttl);
      const output=await readRegister(bytes,mediaType);
      session(req);
      return send(201,stageImport(ledger,shop,output));
    }
    const importRoute=route.match(/^\/api\/v1\/imports\/([\w-]+)\/(review|undo)$/);
    if(req.method==='POST'&&importRoute){
      const [,batch,action]=importRoute;
      const b=await parse(req,shop);
      session(req);
      if(action==='undo'){
        if(b?.confirmed!==true)throw new Fault(422,'Confirm that you want to reverse the import.');
        return send(200,undoImport(ledger,shop,batch));
      }
      if(!b||typeof b.draftId!=='string')throw new Fault(422,'Choose a row to review.');
      const current=ledger.get(shop,b.draftId);
      const d=current.draft;
      if(d.importBatch!==batch||current.state!=='pending'||current.expired||d.version!==b.version)throw new Fault(409,'Review a current import row.');
      if(!ledger.db.prepare('SELECT 1 FROM import_batch WHERE shop=? AND id=? AND undone IS NULL').get(shop,batch))throw new Fault(409,'This import is closed.');
      const account=ledger.getPerson(shop,b.person), value=String(b.amount??'');
      if(!account||!['sale','purchase'].includes(b.kind)||!/^\d{1,5}(?:\.\d{1,2})?$/.test(value))throw new Fault(422,'Choose a party, direction and exact amount.');
      const [rupees,paise='']=value.split('.');
      const amountPaise=Number(rupees)*100+Number(paise.padEnd(2,'0'));
      const next:Draft={...d,version:d.version+1,person:account.id,expected:account.version,kind:b.kind,amount:amountPaise,ready:true,note:openingNote(amountPaise)};
      const {after}=ledger.proposed(shop,next);
      ledger.save(shop,next);
      return send(200,{kind:'preview',draftId:d.id,version:next.version,alias:account.alias,amountPaise,balanceAfter:after,say:`${account.alias}, opening balance ${money(amountPaise)} rupees. ${labels[b.kind as keyof typeof labels]}. Save this row?`});
    }
    if(req.method==='GET'&&route==='/api/v1/sessions'){
      const sessions=ledger.db.prepare("SELECT digest AS id,label,created,last_seen AS lastSeen,'web' AS type FROM login_session WHERE shop=? AND expires>? UNION ALL SELECT family AS id,label,created,last_seen,'mobile' FROM mobile_session WHERE shop=? AND used=0 AND refresh_until>?").all(shop,Date.now(),shop,Date.now());
      return send(200,{sessions});
    }
    const sessionPath=route.match(/^\/api\/v1\/sessions\/([a-f0-9-]+)$/);
    if(req.method==='DELETE'&&sessionPath){
      ledger.db.prepare('DELETE FROM login_session WHERE shop=? AND digest=?').run(shop,sessionPath[1]);
      ledger.db.prepare('DELETE FROM mobile_session WHERE shop=? AND family=?').run(shop,sessionPath[1]);
      return send(200,{revoked:true});
    }
    if(req.method==='POST'&&route==='/api/v1/sessions/revoke-all'){
      accounts.revokeAll(shop);return send(200,{revoked:true});
    }
    if(req.method==='POST'&&['/api/v1/account/delete','/api/v1/account/change'].includes(route)){
      const body=await parse(req,shop);
      session(req);
      if(!body||typeof body!=='object')throw new Fault(422,'Provide account details.');
      if(route.endsWith('/delete'))accounts.remove(shop,body);
      else {
        accounts.change(shop,body);
        if(typeof body.email==='string')void sendLink(body.email.trim().toLowerCase(),'verify');
      }
      return send(200,{done:true});
    }
    if(req.method==='GET'&&route==='/api/v1/dashboard')return send(200,dashboard(ledger,shop,url.searchParams.get('today')??undefined));
    const reminder=route.match(/^\/api\/v1\/people\/([\w-]+)\/reminders$/);
    const reminderLimit=()=>limit('reminder:'+shop,30,3600_000);
    if(req.method==='POST'&&reminder)return send(200,reminderPreview(ledger,shop,{id:randomUUID(),version:1,date:new Date().toISOString().slice(0,10)},reminder[1],reminderLimit));
    if(req.method==='POST'&&route==='/api/v1/account/locale'){
      const body=await parse(req,shop);
      session(req);
      if(!['hi','hinglish','en'].includes(body?.locale))throw new Fault(422,'Choose Hindi, Hinglish or English.');
      ledger.db.prepare('UPDATE shop SET locale=? WHERE id=?').run(body.locale,shop);
      return send(200,{locale:body.locale});
    }
    if(req.method==='GET'&&route==='/api/v1/people')return send(200,{people:ledger.people(shop)});
    const profilePath=route.match(/^\/api\/v1\/people\/([\w-]+)\/profile$/);
    if(req.method==='POST'&&profilePath){
      const data=await parse(req,shop);
      session(req);
      const account=ledger.getPerson(shop,profilePath[1]);
      if(!account)throw new Fault(404,'Account not found.');
      const name=typeof data?.name==='string'?data.name.trim():'';
      const alias=typeof data?.alias==='string'?data.alias.trim().replace(/\s+/g,' '):'';
      if(!name||name.length>60||!alias||alias.length>80)throw new Fault(422,'Enter a name and distinct nickname.');
      if(ledger.people(shop).some(p=>p.id!==account.id&&normalize(p.alias)===normalize(alias)))throw new Fault(409,'This nickname already exists.');
      if(account.version!==data.version)throw new Fault(409,'This account changed. Refresh it and try again.');
      const phone=data.phone===undefined?account.phone??null:data.phone||null;
      if(phone!==null&&(typeof phone!=='string'||!/^\+91[6-9]\d{9}$/.test(phone)))throw new Fault(422,'Use +91 and a 10-digit mobile number.');
      ledger.db.prepare('UPDATE person SET name=?,alias=?,phone=?,version=version+1 WHERE shop=? AND id=?').run(name,alias,phone,shop,account.id);
      return send(200,{people:ledger.people(shop)});
    }
    if(req.method==='GET'&&route==='/api/v1/export'){
      const people=ledger.people(shop), entries=people.flatMap(p=>ledger.statement(shop,p.id).history.map(e=>({...e,personId:p.id})));
      const reminders=ledger.db.prepare('SELECT id,person,created_utc,amount_paise_at_send,channel,draft_id FROM reminder WHERE shop=?').all(shop);
      if(url.searchParams.get('format')==='json'){
        res.setHeader('Content-Disposition','attachment; filename="voice-khata.json"');
        return send(200,{title:accounts.profile(shop).title,people,entries,reminders});
      }
      const rows:unknown[][]=[['Account','Phone','Date (IST)','Entry type','Amount (INR)','Entry ID','Reverses entry','Receipt ID','Note']];
      for(const account of ledger.people(shop)){
        rows.push([account.alias,account.phone,'','Account']);
        for(const e of entries.filter(e=>e.personId===account.id))rows.push([account.alias,account.phone,e.date,labels[e.kind],(e.amount/100).toFixed(2),e.id,e.target,e.receipt,e.note]);
        for(const r of reminders.filter(r=>r.person===account.id))rows.push([account.alias,account.phone,r.created_utc,'Reminder prepared',(Number(r.amount_paise_at_send)/100).toFixed(2),r.id,'',r.draft_id]);
      }
      res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="voice-khata.csv"','Cache-Control':'no-store'});
      res.end('\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'));
      return;
    }
    if(req.method==='POST'&&route==='/api/v1/manual-preview'){
      const b=await parse(req,shop);
      session(req);
      const d:Draft={id:randomUUID(),version:1,date:todayIST()};
      if(b?.name!==undefined){
        const name=typeof b.name==='string'?b.name.trim():'',alias=typeof b.alias==='string'?b.alias.trim().replace(/\s+/g,' '):'';
        if(!name||name.length>60||!alias||alias.length>80)throw new Fault(422,'Enter a name and distinct nickname.');
        if(ledger.people(shop).some(p=>normalize(p.alias)===normalize(alias)))throw new Fault(409,'This nickname already exists.');
        Object.assign(d,{name,alias,ready:true});
        ledger.save(shop,d);
        return send(201,{kind:'preview',draftId:d.id,version:d.version,name,alias,say:`Create the account ${alias}?`});
      }
      const account=ledger.getPerson(shop,b?.person);
      if(!account)throw new Fault(404,'Choose an account.');
      if(b.date!==undefined){
        const yesterday=new Date(Date.now()+19_800_000-86400_000).toISOString().slice(0,10);
        if(b.date!==d.date&&b.date!==yesterday)throw new Fault(422,'Choose today or yesterday.');
        d.date=b.date;
      }
      const old=b.target?ledger.statement(shop,account.id).entries.find(e=>e.id===b.target):undefined;
      if(b.target&&!old)throw new Fault(409,'Choose a current entry.');
      const kind=old?.kind??b.kind;
      if(!types.includes(kind))throw new Fault(422,'Choose an entry type.');
      const value=String(b.amount??'').trim().replace(/[०-९]/g,digit=>String(digit.charCodeAt(0)-2406));
      if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(value))throw new Fault(422,'Enter an amount in rupees with up to two decimal places.');
      const [rupees,paise='']=value.split('.');
      const note=typeof b.note==='string'?b.note.trim().slice(0,120):old?.note??'';
      Object.assign(d,{person:account.id,expected:account.version,kind,amount:Number(rupees)*100+Number(paise.padEnd(2,'0')),target:old?.id,date:old?.date??d.date,note});
      const {after}=ledger.proposed(shop,d);
      d.ready=true;ledger.save(shop,d);
      const correction=old?{oldAmountPaise:old.amount,oldNote:old.note,newNote:note}:undefined;
      return send(201,{kind:'preview',draftId:d.id,version:d.version,alias:account.alias,amountPaise:d.amount,balanceAfter:after,correction,say:`${account.alias}. ${labels[kind as keyof typeof labels]}. ${old?'Change '+money(old.amount)+' to ':''}${money(d.amount!)} rupaye. Save karun?`});
    }
    const person=route.match(/^\/api\/v1\/people\/([\w-]+)\/statement$/);
    if(req.method==='GET'&&person){
      const st=ledger.statement(shop,person[1]);
      const from=url.searchParams.get('from')??'0000',to=url.searchParams.get('to')??'9999';
      return send(200,{...st,asOf:todayIST(),entries:st.entries.filter(e=>e.date>=from&&e.date<=to)});
    }
    if(req.method==='POST'&&route==='/api/v1/turns'){
      limit('turn:'+shop,180,3600_000);
      const b=await parse(req,shop);
      session(req);
      if(!b || !/^[\w-]{8,128}$/.test(b.clientTurnId??''))throw new Fault(422,'Missing turn ID.');
      const cached=ledger.db.prepare('SELECT body FROM turn WHERE shop=? AND id=?').get(shop,b.clientTurnId);
      if(cached)return send(200,JSON.parse(String(cached.body)));
      if(b.accountChoiceId!==undefined){
        if(typeof b.accountChoiceId!=='string'||!b.accountChoiceId||typeof b.draftId!=='string'||!Number.isInteger(b.version))
          throw new Fault(422,'Choose an account for the current draft.');
      }else if(typeof b.text!=='string'||b.text.length>500||!b.text.trim())throw new Fault(422,'Short command required.');
      if(b.replaceDraft!==undefined&&(b.replaceDraft!==true||b.accountChoiceId!==undefined||typeof b.draftId!=='string'||!Number.isInteger(b.version)))
        throw new Fault(422,'Choose the current draft to edit.');
      const transcriptionProvider=req.headers['content-type']?.startsWith('multipart/form-data')?b.transcriptionProvider:undefined;
      const normalized=normalize(b.accountChoiceId?'':b.text),people=ledger.people(shop);
      let english:EnglishFields|undefined;
      if(transcriptionProvider&&process.env.GROQ_API_KEY?.trim()&&
        !/^(?:haan|ha|han|yes|confirm|sahi hai|theek hai|radd karo|cancel|band karo|repeat|phir sunao|dobara sunao)$/.test(normalized)){
        const current=b.draftId?ledger.get(shop,b.draftId):undefined;
        if(!current||current.state==='pending'&&!current.expired&&current.draft.version===b.version){
          try{
            limit('groq-understanding',300,ttl);
            english=await interpretVoice(b.text,current?.draft);
          }catch(error){if(!(error instanceof Fault)||error.status!==429)throw error;}
          session(req);
          const duplicate=ledger.db.prepare('SELECT body FROM turn WHERE shop=? AND id=?').get(shop,b.clientTurnId);
          if(duplicate)return send(200,JSON.parse(String(duplicate.body)));
        }
      }
      let result=turn(ledger,shop,b,reminderLimit,english);
      if(!b.accountChoiceId&&process.env.ANTHROPIC_API_KEY&&result.kind==='clarification'&&
        !result.needsAccount&&/^Kitne rupaye/.test(result.say)&&!amount(normalized)&&people.length<=100&&
        !people.some(p=>(' '+normalized+' ').includes(' '+normalize(p.name)+' '))){
        try{
          limit('llm:'+shop,40,3600_000);limit('llm-global',Number(process.env.LLM_DAILY_LIMIT??300),ttl);
          const initial=ledger.get(shop,result.draftId).draft;
          const suggestion=await propose(people,normalized,{intent:initial.kind??null,amountPaise:initial.amount??null});
          if(suggestion){
            session(req);
            const current=ledger.get(shop,result.draftId);
            if(current.state==='pending'&&current.draft.version===initial.version&&!current.expired)
              result=turn(ledger,shop,{text:suggestion.person.alias,draftId:initial.id,version:initial.version},reminderLimit);
          }
        }catch(e){if(!(e instanceof Fault)||e.status!==429)throw e;}
      }
      const response=b.accountChoiceId?result:{...result,transcript:b.text,transcriptionProvider,englishText:english?.englishText};
      ledger.db.prepare('INSERT INTO turn(shop,id,body,created) VALUES(?,?,?,?)').run(shop,b.clientTurnId,JSON.stringify(result),Date.now());
      return send(200,response);
    }
    const draft=route.match(/^\/api\/v1\/drafts\/([\w-]+)(?:\/(confirm|cancel))?$/);
    if(draft){
      const [,id,action]=draft;
      if(req.method==='GET'&&!action)return send(200,ledger.get(shop,id));
      if(req.method==='POST'&&action){
        const b=await parse(req,shop);
        session(req);
        if(!b||!Number.isInteger(b.version))throw new Fault(422,'Draft version required.');
        if(action==='confirm')return send(201,ledger.confirm(shop,id,b.version,String(req.headers['idempotency-key']??'')));
        const current=ledger.get(shop,id);
        if(current.expired||current.draft.version!==b.version||current.state!=='pending')throw new Fault(409,'Draft changed or closed.');
        ledger.db.prepare("UPDATE draft SET state='cancelled' WHERE shop=? AND id=?").run(shop,id);
        return send(200,{kind:'cancelled',say:'Entry radd ho gayi.'});
      }
    }
    return send(404,{message:'Not found.'});
  }catch(e){
    errClass=e instanceof Error?e.name:'Unknown';
    if(e instanceof Fault){if(e.status===429)res.setHeader('Retry-After','60');return send(e.status,{message:e.message,code:e.code});}
    console.error('Request failed',e instanceof Error?e.name:'Unknown');
    return send(503,{message:'Save status unavailable. Check the draft and retry safely.'});
  }
});
server.listen(port,process.env.HOST??'127.0.0.1',()=>console.log(`Voice Khata at ${origin}`));
function shutdown(){server.close(()=>{ledger.db.close();process.exit(0);});setTimeout(()=>server.closeAllConnections(),8000).unref();}
process.once('SIGTERM',shutdown);
process.once('SIGINT',shutdown);
