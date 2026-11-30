import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { Fault, type Ledger } from './ledger.ts';

const lifetime = 7 * 86400_000;
const placeholderHash = Buffer.alloc(64);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const emailOf = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export function openAccounts(l: Ledger) {
  const { db } = l;
  db.exec(`
    CREATE TABLE IF NOT EXISTS owner(
      email TEXT PRIMARY KEY, shop TEXT UNIQUE REFERENCES shop ON DELETE CASCADE,
      title TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS login_session(
      digest TEXT PRIMARY KEY, shop TEXT NOT NULL REFERENCES shop ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS login_session_expiry ON login_session(expires);
  `);
  function issue(shop: string) {
    const token = randomBytes(32).toString('hex');
    const now=Date.now();
    db.prepare('INSERT INTO login_session(digest,shop,expires,created,last_seen) VALUES(?,?,?,?,?)').run(digest(token), shop, now+lifetime,now,now);
    return { token, maxAge:lifetime/1000 };
  }
  function tokenFrom(cookie: string|undefined) {
    return cookie?.match(/(?:^|;\s*)khata_login=([a-f0-9]{64})(?:;|$)/)?.[1];
  }
  function current(cookie: string|undefined) {
    const token = tokenFrom(cookie);
    if (!token) return undefined;
    const row=db.prepare('SELECT shop FROM login_session WHERE digest=? AND expires>?').get(digest(token),Date.now());
    if(row)db.prepare('UPDATE login_session SET last_seen=? WHERE digest=?').run(Date.now(),digest(token));
    return row ? String(row.shop) : undefined;
  }
  function revoke(cookie: string|undefined) {
    const token=tokenFrom(cookie);
    if(token)db.prepare('DELETE FROM login_session WHERE digest=?').run(digest(token));
  }
  function register(data: {email?:unknown; password?:unknown; title?:unknown}) {
    const email=emailOf(data.email);
    const password=data.password;
    const title=typeof data.title==='string'?data.title.trim():'';
    if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<12||password.length>200||!title||title.length>80)
      throw new Fault(422,'Enter a shop name, valid email and a password of 12 to 200 characters.');
    if(db.prepare('SELECT 1 FROM owner WHERE email=?').get(email))throw new Fault(409,'This email already has a shop. Sign in.');
    const salt=randomBytes(16).toString('hex');
    const hash=scryptSync(password,salt,64).toString('hex');
    const shop=randomUUID();
    db.exec('BEGIN IMMEDIATE');
    try{
      db.prepare('INSERT INTO shop(id,expires) VALUES(?,?)').run(shop,Number.MAX_SAFE_INTEGER);
      db.prepare('INSERT INTO owner(email,shop,title,salt,hash) VALUES(?,?,?,?,?)').run(email,shop,title,salt,hash);
      const login=issue(shop);
      db.exec('COMMIT');
      return {shop,...login};
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  function login(data:{email?:unknown;password?:unknown}) {
    const email=emailOf(data.email), password=data.password;
    if(typeof password!=='string'||password.length>200||email.length>254)throw new Fault(401,'Email or password is incorrect.');
    const row=db.prepare('SELECT shop,salt,hash FROM owner WHERE email=?').get(email);
    const hash=scryptSync(password,row?String(row.salt):'unused-account-salt',64);
    const now=Date.now();
    const attempts=db.prepare('SELECT failed_count,failed_since,locked_until FROM owner WHERE email=?').get(email);
    if(attempts&&Number(attempts.locked_until)>now)throw new Fault(401,'Email or password is incorrect.');
    if(!timingSafeEqual(hash,row?Buffer.from(String(row.hash),'hex'):placeholderHash)||!row){
      if(attempts){
        const sameWindow=now-Number(attempts.failed_since)<900_000;
        const count=sameWindow?Number(attempts.failed_count)+1:1;
        db.prepare('UPDATE owner SET failed_count=?,failed_since=?,locked_until=? WHERE email=?').run(count,sameWindow?Number(attempts.failed_since):now,count>=8?now+900_000:0,email);
      }
      throw new Fault(401,'Email or password is incorrect.');
    }
    db.prepare('UPDATE owner SET failed_count=0,failed_since=0,locked_until=0 WHERE email=?').run(email);
    return {shop:String(row.shop),...issue(String(row.shop))};
  }
  function profile(shop:string) {
    const row=db.prepare('SELECT title,verified_at FROM owner WHERE shop=?').get(shop);
    return {title:row?String(row.title):'Demo shop',demo:!row,verified:Boolean(row?.verified_at),people:l.people(shop)};
  }
  function verifyPassword(shop:string,password:unknown){
    const row=db.prepare('SELECT email,hash,salt,title FROM owner WHERE shop=?').get(shop);
    if(!row||typeof password!=='string'||password.length>200||!timingSafeEqual(scryptSync(password,String(row.salt),64),Buffer.from(String(row.hash),'hex')))throw new Fault(401,'Password is incorrect.');
    return row;
  }
  function revokeAll(shop:string){
    db.prepare('DELETE FROM login_session WHERE shop=?').run(shop);
    db.prepare('DELETE FROM mobile_session WHERE shop=?').run(shop);
  }
  function change(shop:string,data:{password?:unknown;newPassword?:unknown;email?:unknown}){
    verifyPassword(shop,data.password);
    if(data.newPassword===undefined&&data.email===undefined)throw new Fault(422,'Enter a new email or password.');
    db.exec('BEGIN IMMEDIATE');
    try{
      if(data.newPassword!==undefined)setPassword(shop,data.newPassword);
      if(data.email!==undefined){
        const email=emailOf(data.email);
        if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))throw new Fault(422,'Enter a valid email.');
        if(db.prepare('SELECT 1 FROM owner WHERE email=? AND shop<>?').get(email,shop))throw new Fault(409,'Email is unavailable.');
        db.prepare('DELETE FROM reset_token WHERE owner_email=(SELECT email FROM owner WHERE shop=?)').run(shop);
        db.prepare('UPDATE owner SET email=?,verified_at=NULL WHERE shop=?').run(email,shop);
      }
      revokeAll(shop);db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  function setPassword(shop:string,password:unknown){
    if(typeof password!=='string'||password.length<12||password.length>200)throw new Fault(422,'Password must be 12 to 200 characters.');
    const salt=randomBytes(16).toString('hex');
    db.prepare('UPDATE owner SET salt=?,hash=?,failed_count=0,failed_since=0,locked_until=0 WHERE shop=?').run(salt,scryptSync(password,salt,64).toString('hex'),shop);
  }
  function remove(shop:string,data:{password?:unknown;title?:unknown}){
    const row=verifyPassword(shop,data.password);
    if(data.title!==row.title)throw new Fault(422,'Type the exact shop name.');
    db.prepare('DELETE FROM shop WHERE id=?').run(shop);
  }
  function link(email:string,purpose:'reset'|'verify'){
    const token=randomBytes(32).toString('hex');
    db.prepare('DELETE FROM reset_token WHERE owner_email=? AND purpose=?').run(email,purpose);
    db.prepare('INSERT INTO reset_token VALUES(?,?,?,?)').run(digest(token),email,Date.now()+1_800_000,purpose);
    return token;
  }
  function useLink(token:unknown,purpose:'reset'|'verify',password?:unknown){
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new Fault(422,'Link is invalid or expired.');
    db.exec('BEGIN IMMEDIATE');
    try{
      const owner=db.prepare('SELECT owner.shop,owner.email FROM reset_token JOIN owner ON owner.email=owner_email WHERE digest=? AND purpose=? AND expires>?').get(digest(token),purpose,Date.now());
      if(!owner)throw new Fault(422,'Link is invalid or expired.');
      const shop=String(owner.shop);
      if(purpose==='reset'){setPassword(shop,password);revokeAll(shop);}
      else db.prepare('UPDATE owner SET verified_at=? WHERE shop=?').run(Date.now(),shop);
      db.prepare('DELETE FROM reset_token WHERE owner_email=? AND purpose=?').run(String(owner.email),purpose);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  return {register,login,current,revoke,profile,remove,change,link,useLink,revokeAll};
}
