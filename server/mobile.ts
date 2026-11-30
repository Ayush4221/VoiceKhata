import { createHash,randomUUID,randomBytes } from 'node:crypto';
import { Fault,type Ledger } from './ledger.ts';
const hash=(t:string)=>createHash('sha256').update(t).digest('hex');
export function mobileSessions(l:Ledger){
  const {db}=l;
  function issue(shop:string,label:string,family=randomUUID(),created=Date.now()){
    const accessToken=randomBytes(32).toString('hex'),refreshToken=randomBytes(32).toString('hex'),now=Date.now();
    db.prepare('INSERT INTO mobile_session VALUES(?,?,?,?,?,?,0,?,?,?)').run(shop,family,hash(accessToken),hash(refreshToken),now+900_000,now+30*86400_000,label.slice(0,80),created,now);
    return {accessToken,refreshToken,expiresIn:900};
  }
  function current(token:string){
    const row=db.prepare('SELECT shop,access_until,used FROM mobile_session JOIN shop ON shop.id=mobile_session.shop WHERE access=? AND shop.expires>?').get(hash(token),Date.now());
    if(!row||Number(row.used))throw new Fault(401,'Sign in again.','invalid');
    if(Number(row.access_until)<=Date.now())throw new Fault(401,'Access token expired.','token_expired');
    db.prepare('UPDATE mobile_session SET last_seen=? WHERE access=?').run(Date.now(),hash(token));
    return String(row.shop);
  }
  function refresh(token:unknown){
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new Fault(401,'Sign in again.','invalid');
    db.exec('BEGIN IMMEDIATE');
    let committed=false;
    try{
      const row=db.prepare('SELECT * FROM mobile_session WHERE refresh=?').get(hash(token));
      if(!row||Number(row.refresh_until)<=Date.now())throw new Fault(401,'Sign in again.','invalid');
      if(row.used){
        db.prepare('DELETE FROM mobile_session WHERE shop=? AND family=?').run(String(row.shop),String(row.family));
        db.exec('COMMIT');committed=true;throw new Fault(401,'Sign in again.','refresh_reuse');
      }
      db.prepare('UPDATE mobile_session SET used=1 WHERE refresh=?').run(hash(token));
      const response=issue(String(row.shop),String(row.label),String(row.family),Number(row.created));
      db.exec('COMMIT');committed=true;return response;
    }catch(e){if(!committed)db.exec('ROLLBACK');throw e;}
  }
  function revoke(token:unknown){
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return;
    const row=db.prepare('SELECT shop,family FROM mobile_session WHERE refresh=?').get(hash(token));
    if(row)db.prepare('DELETE FROM mobile_session WHERE shop=? AND family=?').run(String(row.shop),String(row.family));
  }
  return {issue,current,refresh,revoke};
}
