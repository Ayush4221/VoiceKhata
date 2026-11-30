import { Fault, type Entry, type Ledger } from './ledger.ts';

type RecentEntry = Pick<Entry, 'id' | 'kind' | 'amount' | 'date'> & {personId: string; alias: string};
type AccountBalance = {receivablePaise: number; payablePaise: number};

export function dashboard(l:Ledger,shop:string,today=new Date(Date.now()+19_800_000).toISOString().slice(0,10)){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(today)||!Number.isFinite(Date.parse(today))||new Date(today).toISOString().slice(0,10)!==today)throw new Fault(422,'Use a date in YYYY-MM-DD format.');
  const result={asOf:today,receivablePaise:0,payablePaise:0,todayPaise:{sale:0,received:0,purchase:0,paid:0},
    topDebtors:[] as {personId:string;alias:string;paise:number;oldestOpenDate:string;ageDays:number;lastReminderDate:string|null}[],
    payableTop:[] as {personId:string;alias:string;paise:number}[],
    aging:{'0-7':0,'8-30':0,'31-60':0,'61+':0},
    accountBalances: {} as Record<string, AccountBalance>,
    recentEntries: [] as RecentEntry[]};
  l.db.exec('BEGIN');
  try{
    for(const person of l.people(shop)){
      const st=l.statement(shop,person.id);
      result.accountBalances[person.id] = {receivablePaise: st.receivablePaise, payablePaise: st.payablePaise};
      result.receivablePaise+=st.receivablePaise;
      result.payablePaise+=st.payablePaise;
      if(st.payablePaise)result.payableTop.push({personId:person.id,alias:person.alias,paise:st.payablePaise});
      const sales=st.entries.filter(e=>e.kind==='sale').map(e=>({date:e.date,open:e.amount}));
      let paid=0;
      for(const e of st.entries){
        if(e.date===today)result.todayPaise[e.kind]+=e.amount;
        if(e.kind==='received')paid+=e.amount;
      }
      for(const sale of sales){const used=Math.min(paid,sale.open);sale.open-=used;paid-=used;}
      const open=sales.filter(s=>s.open);
      const age=(d:string)=>Math.max(0,(Date.parse(today)-Date.parse(d))/86400000);
      for(const s of open){const n=age(s.date);result.aging[n<=7?'0-7':n<=30?'8-30':n<=60?'31-60':'61+']+=s.open;}
      if(open.length){
        const reminder=l.db.prepare('SELECT MAX(created_utc) AS latest FROM reminder WHERE shop=? AND person=?').get(shop,person.id);
        result.topDebtors.push({personId:person.id,alias:person.alias,paise:st.receivablePaise,oldestOpenDate:open[0].date,ageDays:age(open[0].date),lastReminderDate:reminder?.latest?String(reminder.latest):null});
      }
    }
    result.topDebtors=result.topDebtors.sort((a,b)=>b.paise-a.paise||b.ageDays-a.ageDays||a.alias.localeCompare(b.alias)).slice(0,5);
    result.payableTop=result.payableTop.sort((a,b)=>b.paise-a.paise||a.alias.localeCompare(b.alias)).slice(0,5);
    result.recentEntries = l.db.prepare(`
      SELECT e.id, e.kind, e.amount, e.date, e.person AS personId, p.alias
      FROM entry e JOIN person p ON p.shop=e.shop AND p.id=e.person
      WHERE e.shop=? AND e.target IS NULL AND NOT EXISTS (
        SELECT 1 FROM entry reversal WHERE reversal.shop=e.shop AND reversal.target=e.id
      )
      ORDER BY e.date DESC, e.rowid DESC LIMIT 8
    `).all(shop) as RecentEntry[];
    l.db.exec('COMMIT');
    return result;
  }catch(e){l.db.exec('ROLLBACK');throw e;}
}
