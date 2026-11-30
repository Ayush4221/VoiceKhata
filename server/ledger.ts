import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

export const maxPaise = 9_999_999;
export const types = ['sale', 'received', 'purchase', 'paid'] as const;
export type Kind = typeof types[number];
export const labels = { sale: 'Udhar diya', received: 'Paise mile', purchase: 'Udhar liya', paid: 'Paise diye' };
export const money = (n: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n / 100);
export type Person = { id: string; name: string; alias: string; version: number; phone?: string|null };
export type Entry = { id: string; kind: Kind; amount: number; date: string; target: string | null; receipt: string; note: string };
export type Draft = { id: string; version: number; date: string; person?: string; expected?: number; kind?: Kind; amount?: number; name?: string; alias?: string; target?: string; note?: string; choices?: string[]; needsAccount?: boolean; ready?: boolean; query?: 'balance'|'explain'; correcting?: boolean; reminder?: boolean; reminderQueue?: string[]; importBatch?: string; importCreated?: boolean };
export class Fault extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) { super(message); this.status=status; this.code=code; }
}
export function openLedger(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS shop(id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS person(shop TEXT REFERENCES shop ON DELETE CASCADE, id TEXT, name TEXT, alias TEXT, version INTEGER DEFAULT 0, PRIMARY KEY(shop,id), UNIQUE(shop,alias COLLATE NOCASE));
    CREATE TABLE IF NOT EXISTS draft(shop TEXT REFERENCES shop ON DELETE CASCADE, id TEXT, body TEXT, expires INTEGER, state TEXT, PRIMARY KEY(shop,id));
    CREATE TABLE IF NOT EXISTS receipt(shop TEXT REFERENCES shop ON DELETE CASCADE, key TEXT, draft_id TEXT, version INTEGER, body TEXT, PRIMARY KEY(shop,key), UNIQUE(shop,draft_id));
    CREATE TABLE IF NOT EXISTS entry(shop TEXT, id TEXT, person TEXT, kind TEXT CHECK(kind IN ('sale','received','purchase','paid')), amount INTEGER CHECK(amount BETWEEN 1 AND 9999999), date TEXT, target TEXT, receipt TEXT, note TEXT, PRIMARY KEY(shop,id), FOREIGN KEY(shop,person) REFERENCES person ON DELETE CASCADE, FOREIGN KEY(shop,target) REFERENCES entry, UNIQUE(shop,target));
    CREATE INDEX IF NOT EXISTS entry_person ON entry(shop,person,date);
    CREATE TABLE IF NOT EXISTS turn(shop TEXT REFERENCES shop ON DELETE CASCADE, id TEXT, body TEXT, PRIMARY KEY(shop,id));`);
  const people = (shop: string) => {
    const phone=db.prepare("SELECT 1 FROM pragma_table_info('person') WHERE name='phone'").get()?',phone':'';
    return db.prepare('SELECT id,name,alias,version'+phone+' FROM person WHERE shop=? ORDER BY alias').all(shop) as Person[];
  };
  const entries = (shop: string, person: string) => db.prepare('SELECT id,kind,amount,date,target,receipt,note FROM entry WHERE shop=? AND person=? ORDER BY date,rowid').all(shop,person) as Entry[];
  function balances(rows: Entry[]) {
    const out = { receivablePaise: 0, payablePaise: 0 };
    for (const row of rows) {
      const amount = row.amount * (row.target ? -1 : 1);
      if (row.kind === 'sale') out.receivablePaise += amount;
      if (row.kind === 'received') out.receivablePaise -= amount;
      if (row.kind === 'purchase') out.payablePaise += amount;
      if (row.kind === 'paid') out.payablePaise -= amount;
    }
    return out;
  }
  function active(rows: Entry[]) {
    const reversed = new Set(rows.map(row => row.target));
    return rows.filter(row => !row.target && !reversed.has(row.id));
  }
  const getPerson = (shop: string, id?: string) => people(shop).find(p => p.id === id);
  function statement(shop: string, id: string) {
    const person = getPerson(shop,id);
    if (!person) throw new Fault(404,'Khaata nahi mila.');
    const history = entries(shop,id);
    return {person, history, entries: active(history), ...balances(history)};
  }
  function save(shop: string, draft: Draft) {
    const row = db.prepare('SELECT state FROM draft WHERE shop=? AND id=?').get(shop,draft.id);
    if (row && row.state !== 'pending') throw new Fault(409,'Start a new entry.');
    db.prepare("INSERT INTO draft VALUES(?,?,?,?,'pending') ON CONFLICT(shop,id) DO UPDATE SET body=excluded.body,expires=excluded.expires").run(shop,draft.id,JSON.stringify(draft),Date.now()+300_000);
  }
  function get(shop: string,id: string) {
    const row = db.prepare('SELECT body,state,expires FROM draft WHERE shop=? AND id=?').get(shop,id);
    if (!row) throw new Fault(404,'Draft not found.');
    const receipt = db.prepare('SELECT body FROM receipt WHERE shop=? AND draft_id=?').get(shop,id);
    return { draft: JSON.parse(String(row.body)) as Draft, state: row.state, expired: Number(row.expires)<Date.now(), receipt: receipt ? JSON.parse(String(receipt.body)) : undefined };
  }
  function proposed(shop: string, d: Draft) {
    const rows = entries(shop,d.person ?? '');
    const target = d.target ? active(rows).find(e=>e.id===d.target) : undefined;
    if (d.target && !target) throw new Fault(409,'Entry changed. Select it again.');
    if (!d.kind || !Number.isInteger(d.amount) || d.amount!<1 || d.amount!>maxPaise) throw new Fault(422,'Rakam dobara boliye.');
    const source = {id:randomUUID(),kind:d.kind,amount:d.amount!,date:target?.date ?? d.date,target:null,receipt:d.id,note:d.note ?? target?.note ?? ''};
    const newRows: Entry[] = target ? [{...target,id:randomUUID(),target:target.id,receipt:d.id},source] : [source];
    const after = balances([...rows,...newRows]);
    if (after.receivablePaise<0 || after.payablePaise<0) throw new Fault(422,'Rakam baaki hisaab se zyada hai. Rakam badlo.');
    return {newRows,after,target};
  }
  function confirm(shop: string,id: string,version: number,key: string) {
    if (!/^[\w-]{8,128}$/.test(key)) throw new Fault(422,'Missing confirmation key.');
    db.exec('BEGIN IMMEDIATE');
    try {
      const previous = db.prepare('SELECT draft_id,version,body FROM receipt WHERE shop=? AND key=?').get(shop,key);
      if (previous && (previous.draft_id!==id || previous.version!==version)) throw new Fault(409,'Confirmation key already used.');
      const { draft:d,state,expired,receipt }=get(shop,id);
      if (d.version!==version) throw new Fault(409,'Review the latest draft.');
      if (receipt) { db.exec('COMMIT'); return receipt; }
      if (expired) throw new Fault(410,'Draft expired. Start again.');
      if (state!=='pending'||!d.ready) throw new Fault(409,'Review the entry before saving.');
      if(d.importBatch&&!db.prepare('SELECT 1 FROM import_batch WHERE shop=? AND id=? AND undone IS NULL').get(shop,d.importBatch))
        throw new Fault(409,'This import is closed.');
      let person = getPerson(shop,d.person);
      if (d.alias && d.name) {
        if (people(shop).some(p=>p.alias.toLowerCase()===d.alias!.toLowerCase())) throw new Fault(409,'Nickname already exists.');
        const id=randomUUID();
        db.prepare('INSERT INTO person(shop,id,name,alias) VALUES(?,?,?,?)').run(shop,id,d.name,d.alias);
        person=getPerson(shop,id);
      }
      if (!person || (d.person && person.version!==d.expected)) throw new Fault(409,'Hisaab badal gaya. Review again.');
      if(d.reminder){
        const {receivablePaise}=statement(shop,person.id);
        if(receivablePaise!==d.amount||receivablePaise<1)throw new Fault(409,'The balance changed. Review a new reminder.');
        const row=db.prepare('SELECT owner.title,shop.locale FROM shop LEFT JOIN owner ON owner.shop=shop.id WHERE shop.id=?').get(shop);
        const title=String(row?.title??'Voice Khata'), due='₹'+money(receivablePaise);
        const text=row?.locale==='en'? `Hello ${person.name}, your balance with ${title} is ${due}. Please pay when convenient. Thank you.`:
          row?.locale==='hinglish'?`Namaste ${person.name} ji, ${title} ka ${due} balance baaki hai. Jab convenient ho, bhej dijiye.`:
          `Namaste ${person.name} ji, ${title} ka hisaab: ${due} baaki hain. Jab suvidha ho, bhej dijiye. Dhanyavaad.`;
        const saved={kind:'reminder',draftId:id,text,phone:person.phone??null,nextPeople:d.reminderQueue??[],say:'Reminder tayyar hai.'};
        db.prepare('INSERT INTO reminder VALUES(?,?,?,?,?,?,?)').run(shop,randomUUID(),person.id,new Date().toISOString(),receivablePaise,'prepared',id);
        db.prepare('INSERT INTO receipt VALUES(?,?,?,?,?)').run(shop,key,id,version,JSON.stringify(saved));
        db.prepare("UPDATE draft SET state='committed' WHERE shop=? AND id=?").run(shop,id);
        db.exec('COMMIT');return saved;
      }
      const result = d.kind ? proposed(shop,{...d,person:person.id}) : undefined;
      for (const e of result?.newRows ?? []) {
        db.prepare('INSERT INTO entry(shop,id,person,kind,amount,date,target,receipt,note) VALUES(?,?,?,?,?,?,?,?,?)').run(shop,e.id,person.id,e.kind,e.amount,e.date,e.target,e.receipt,e.note);
        if(d.importBatch)db.prepare('UPDATE entry SET import_batch=? WHERE shop=? AND id=?').run(d.importBatch,shop,e.id);
      }
      db.prepare('UPDATE person SET version=version+1 WHERE shop=? AND id=?').run(shop,person.id);
      const saved={kind:'receipt',draftId:id,person:{...person,version:person.version+1},entry:result?.newRows.at(-1)??null,...(result?.after ?? balances([])),say:result ? `${person.alias}. ${labels[d.kind!]} ${money(d.amount!)} rupaye. Save ho gaya.` : `${person.alias} ka khaata ban gaya.`};
      db.prepare('INSERT INTO receipt VALUES(?,?,?,?,?)').run(shop,key,id,version,JSON.stringify(saved));
      db.prepare("UPDATE draft SET state='committed' WHERE shop=? AND id=?").run(shop,id);
      db.exec('COMMIT');
      return saved;
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  return {db,people,statement,getPerson,save,get,confirm,proposed};
}
export type Ledger = ReturnType<typeof openLedger>;
