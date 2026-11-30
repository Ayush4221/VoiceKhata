import { randomUUID } from 'node:crypto';
import { Fault, labels, maxPaise, money, type Draft, type Kind, type Ledger } from './ledger.ts';
import { dashboard } from './dashboard.ts';
import type { EnglishFields } from './voice-english.ts';

const words: Record<string, number> = { ek:1, do:2, teen:3, char:4, chaar:4, paanch:5, chhe:6, saat:7, aath:8, nau:9, das:10, chaudah:14, pandrah:15, bees:20, bis:20, pachis:25, pachchis:25, tees:30, tis:30, paintis:35, chaalis:40, chalis:40, paintalis:45, pachaas:50, pachas:50, pachpan:55, saath:60, sattar:70, assi:80, nabbe:90, sau:100, hazaar:1000, one:1, two:2, ten:10, twenty:20, thirty:30, forty:40, fifty:50, eighty:80, hundred:100, thousand:1000 };
const native: Record<string,string> = {'राजू':'raju','ऑटो':'auto','डेयरी':'dairy','श्याम':'shyam','साइकिल':'cycle','रुपये':'rupaye','रुपए':'rupaye','पैसे':'paise','उधार':'udhaar','दिया':'diya','दिए':'diye','दिये':'diye','लिया':'liya','लिए':'liye','लिये':'liye','मिले':'mile','हाँ':'haan','हां':'haan','नहीं':'nahi','पिछली':'pichhli','भुगतान':'payment','कल':'kal','का':'ka','की':'ki','को':'ko','से':'se','ने':'ne','कितना':'kitna','बाकी':'baaki','हिसाब':'hisaab','सुनाओ':'sunao','नया':'naya','वाले':'wale','वाला':'wala','बीस':'bees','तीस':'tees','पचास':'pachaas','चालीस':'chaalis','चौदह':'chaudah','दस':'das','अस्सी':'assi','रुको':'ruko','बदलो':'badlo','रद्द':'radd','करो':'karo','क्यों':'kyun','कैसे':'kaise','पान':'paan','माल':'maal','पूरे':'poore','बंद':'band'};
const marathi: Record<string,string> = {
  'डेअरी':'dairy','यांना':'ko','यांच्याकडून':'se','दिलं':'diya','दिले':'diya','घेतले':'liya',
  'मिळाले':'mile','हो':'haan','नाही':'nahi','मागील':'pichhli','बदला':'badlo','सांगा':'sunao',
  'किती':'kitna','पन्नास':'pachaas','वीस':'bees','चाळीस':'chaalis','साठ':'saath','ऐंशी':'assi',
  'हिशोब':'hisaab','शिल्लक':'baaki','करा':'karo','थांबा':'ruko'
};
const spokenWords: Record<string,string> = {
  'राजु':'raju','आटो':'auto','अटो':'auto','ऑटॊ':'auto','रुपैय्या':'rupaye','रुपया':'rupaye','रुपे':'rupaye','रुपय':'rupaye',
  'दियें':'diye','दी':'diya','बेचा':'becha','बेचे':'becha','उधारी':'udhaar','उधारीवर':'udhaar','लौटाए':'lautaye','वापस':'wapas','में':'mein','पर':'par',
  'एक':'ek','दो':'do','दोन':'do','तीन':'teen','चार':'chaar','पाँच':'paanch','पांच':'paanch','पाच':'paanch',
  'छह':'chhe','छः':'chhe','सहा':'chhe','सात':'saat','आठ':'aath','नौ':'nau','नऊ':'nau',
  'दहा':'das','पंद्रह':'pandrah','पंधरा':'pandrah','पच्चीस':'pachchis','पंचवीस':'pachchis','पैंतीस':'paintis',
  'पैंतालीस':'paintalis','पचपन':'pachpan','साठ':'saath','सत्तर':'sattar','नब्बे':'nabbe','नव्वद':'nabbe',
  'सौ':'sau','शंभर':'sau','हज़ार':'hazaar','हजार':'hazaar','साडे':'saade','साढ़े':'saade','डेढ़':'dedh','अडीच':'dhai','ढाई':'dhai',
  'माइनस':'minus','ऋण':'negative','लाख':'lakh','करोड़':'crore','कोटी':'crore','रकम':'rakam',
  'उसी':'usi','इसी':'isi','उस':'us','इस':'is','उन':'un','इन':'in'
};
export function normalize(s:string) {
  return s.normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(/,/g,'').replace(/[!?।:;]/g,' ').trim().replace(/\.$/,'').replace(/पैसे (?:दिलं|दिले)(?=\s|$)/g,'paise diye').split(/\s+/).map(w=>native[w]??marathi[w]??spokenWords[w]??w).join(' ');
}
export function amount(s:string) {
  const p=s.split(' ');
  if (p.some(w=>/^(?:-\d|minus|negative|dedh|dhai|saade|lakh|lac|crore|million|billion)/.test(w))) return undefined;
  if (p.some(w=>/^₹?\d/.test(w)&&!/^₹?\d+(?:\.\d{1,2})?$/.test(w))) return undefined;
  let total:number|undefined, current:number|undefined;
  for(let i=0;i<p.length;i++){
    const w=p[i].replace(/^₹/,'');
    const n=/^\d+(?:\.\d{1,2})?$/.test(w)?Number(w):words[w];
    if (n===undefined) continue;
    if ((n===100||n===1000) && current!==undefined) current*=n;
    else if (current===undefined) current=n;
    else return undefined;
    if (/^(rupay[ea]?|rupees?)$/.test(p[i+1]??'')) { if(total!==undefined)return undefined; total=Math.round(current*100);current=undefined; }
  }
  if(total!==undefined && current!==undefined && (!/\bpaise?\b/.test(s)||current>=100||!Number.isInteger(current))) return undefined;
  const result=total===undefined ? (current===undefined ? 0 : Math.round(current*(/\bpaise?\b/.test(s)?1:100))) : total+(current??0);
  return result>0&&result<=maxPaise?result:undefined;
}
const day = (yesterday=false) => new Date(Date.now()-(yesterday?86400000:0)+19800000).toISOString().slice(0,10);
const has=(s:string,phrase:string)=>(' '+s+' ').includes(' '+phrase+' ');
const answer=(say:string)=>({ kind:'answer',say });
export function reminderPreview(l:Ledger,shop:string,d:Draft,personId:string,onReminder=()=>{}){
  const st=l.statement(shop,personId);
  if(!st.receivablePaise)return answer(`${st.person.alias} ka kuch baaki nahi hai.`);
  onReminder();
  Object.assign(d,{person:personId,expected:st.person.version,amount:st.receivablePaise,reminder:true,ready:true});
  l.save(shop,d);
  return {kind:'preview',draftId:d.id,version:d.version,alias:st.person.alias,amountPaise:d.amount,say:`${st.person.alias} ko ${money(d.amount!)} rupaye yaad dilane ka message banayein?`};
}
export function turn(l: Ledger, shop:string, body:{text?:string; draftId?:string; version?:number; key?:string; personId?:string; accountChoiceId?:string; replaceDraft?:boolean},onReminder=()=>{},english?:EnglishFields) {
  const utterance = body.accountChoiceId ? '' : body.text ?? '';
  // Whisper can drop the aspirated consonant in उधार before a transaction verb.
  const s=normalize(utterance.normalize('NFKC').replace(
    /(?<![\p{L}\p{M}])उदार(?=\s+(?:दिया|दिए|दिये|दिलं|दिले|लिया|लिए|लिये|घेतले|बेचा)(?![\p{L}\p{M}]))/gu,
    'उधार'
  ));
  const prior=body.draftId?l.get(shop,body.draftId):undefined;
  if(prior?.draft.importBatch)throw new Fault(409,'Review imported rows on the import screen.');
  const yes=/^(haan|ha|han|yes|confirm|sahi hai|theek hai)$/.test(s);
  if(body.replaceDraft&&(!prior||yes))throw new Fault(422,'Enter the full transaction command.');
  if(prior?.receipt && yes) return prior.receipt;
  if(prior && (prior.state!=='pending'||prior.expired||prior.draft.version!==body.version)) throw new Fault(prior.expired?410:409,'Draft closed or changed. Check the latest entry.');
  let d:Draft=prior&&!body.replaceDraft?{...prior.draft,version:prior.draft.version+1,ready:false}:
    {id:prior?.draft.id??randomUUID(),version:prior?prior.draft.version+1:1,date:day(has(s,'kal')||has(s,'yesterday'))};
  const people=l.people(shop);
  const ask=(say:string, needsEntryKind?: true)=>{
    l.save(shop,d);
    return {kind:'clarification',draftId:d.id,version:d.version,say,needsAccount:d.needsAccount,needsEntryKind,
      alias:people.find(p=>p.id===d.person)?.alias,amountPaise:d.amount,entryKind:d.kind,
      choices:(d.choices??[]).map(id=>people.find(p=>p.id===id)?.alias).filter(Boolean)};
  };
  const accountChoice = body.accountChoiceId ? l.getPerson(shop,body.accountChoiceId) : undefined;
  if (body.accountChoiceId && (!prior?.draft.needsAccount || !accountChoice)) throw new Fault(422,'Choose an account from this shop.');
  if(yes) return prior ? l.confirm(shop,d.id,body.version!,body.key??'') : answer('Koi entry review mein nahi hai.');
  if(s==='band karo') return {kind:'stopped',say:'Mic band hai.'};
  if(/^(radd karo|cancel)$/.test(s)){
    if(prior) l.db.prepare("UPDATE draft SET state='cancelled' WHERE shop=? AND id=?").run(shop,d.id);
    return {kind:'cancelled',say:'Entry radd ho gayi.'};
  }
  if(/^(repeat|phir sunao|dobara sunao)$/.test(s)) return answer('Aakhri jawaab screen par hai.');
  if(!prior && /^(aaj ka hisaab sunao|sabse zyada udhaar kiska|kisko yaad dilana hai)$/.test(s)){
    const stats=dashboard(l,shop);
    if(s==='aaj ka hisaab sunao')return answer(`Aaj ${money(stats.todayPaise.sale)} rupaye udhaar diye, ${money(stats.todayPaise.received)} mile. Total ${money(stats.receivablePaise)} rupaye milne baaki hain.`);
    const largest=stats.topDebtors.slice(0,3);
    if(!largest.length)return answer('Kisi ka udhaar baaki nahi hai.');
    const list=largest.map(p=>p.alias+' '+money(p.paise)+' rupaye').join('. ');
    if(s.startsWith('sabse'))return answer(list);
    d.reminder=true;d.choices=largest.map(p=>p.personId);
    return ask(list+'. Kaunse khaate ke liye reminder?');
  }
  if(d.reminder&&d.choices?.length&&/^(pehle ko|teeno ko)$/.test(s)){
    d.reminderQueue=s==='teeno ko'?d.choices.slice(1):[];
    return reminderPreview(l,shop,d,d.choices[0],onReminder);
  }
  const create=s.match(/^(?:naya|new) ([\p{L}\p{M}]+) ([\p{L}\p{M} ]{2,50})$/u);
  if(create){
    if(people.some(p=>normalize(p.alias)===create[1]+' '+create[2])) return answer('Yeh nickname pehle se hai. Alag naam boliye.');
    const display=(value:string)=>value.split(' ').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ');
    d={id:d.id,version:d.version,date:d.date,name:display(create[1]),alias:display(create[1]+' '+create[2]),ready:true};
    l.save(shop,d);return {kind:'preview',draftId:d.id,version:d.version,alias:d.alias,say:`${d.alias} ka naya khaata banayein?`};
  }
  const translatedName=english?.account?normalize(english.account.name):undefined;
  const aliasMatches=people.map(person=>({person,alias:normalize(person.alias)})).filter(({alias})=>has(s,alias)||alias===translatedName);
  const longestAlias=aliasMatches.reduce((length,{alias})=>Math.max(length,alias.length),0);
  const exact=aliasMatches.filter(({alias})=>alias.length===longestAlias);
  const named=people.filter(p=>has(s,normalize(p.name))||normalize(p.name)===translatedName);
  const options=people.filter(p=>d.choices?.includes(p.id));
  const chosen=options.filter(p=>normalize(p.alias).split(' ').slice(1).some(w=>has(s,w)));
  const renamed=has(s,'naam badlo');
  const usesSharedName=named.length>1&&named.some(p=>normalize(p.name)===exact[0]?.alias);
  const matches=exact.length&&!usesSharedName?exact.map(({person})=>person):chosen.length?chosen:named;
  const withoutReferences=s.replace(/\b(?:us|usi|is|isi|un|in) (?:ko|se|ne|ka|ki)\b/g,'');
  const explicitlyNamed=Boolean(translatedName)||(!english||!d.person)&&
    /\b(?:ko|se|ne|ka balance|ka hisaab)\b/.test(withoutReferences) && !/^rakam\b/.test(s);
  const person=accountChoice ?? (matches.length===1?matches[0]:matches.length>1||renamed||explicitlyNamed||d.needsAccount?undefined:l.getPerson(shop,d.person??body.personId));
  if(person&&d.person&&person.id!==d.person){d.target=undefined;d.expected=undefined;}
  d.person=person?.id;
  if(/\b(yaad dilao|reminder bhejo|paise maango|remind)\b/.test(s))d.reminder=true;
  const transactionPending=Boolean(prior&&!body.replaceDraft&&!d.query&&!d.reminder&&(d.amount||d.kind||d.person));
  if(!transactionPending&&/\b(balance|baaki|kitna|hisaab|statement|kyun|kaise)\b/.test(s)&&!/\b(badlo|payment|diya|liye|liya|diye)\b/.test(s))
    d.query=/\b(kyun|kaise|sunao|statement)\b/.test(s)?'explain':'balance';
  const query=d.query;
  const correcting=!d.kind&&(d.correcting||/\b(pichhli|pichla|pichli|sudharo|correct|correction)\b/.test(s));
  d.correcting=correcting;
  if(!person && matches.length>1) d.choices=matches.slice(0,3).map(p=>p.id);
  const gaveOnCredit=/\budhaa?r (?:mein |par )?(?:diya|diye|becha)\b/;
  const creditFromNamedParty=gaveOnCredit.test(s)&&has(s,'ne')&&!has(s,'ko');
  const paymentKinds:[RegExp,Kind][]=[
    [/\b(?:credit purchase|udhaa?r (?:mein |par )?(?:liya|liye))\b/,'purchase'],
    [/\b(?:payment in|(?:paise|rupaye)(?: wapas)? mile|ne .*?(?:diya|diye|lautaye)|received)\b/,'received'],
    [/\b(?:payment out|wapas diye|paise diye)\b/,'paid'],
  ];
  const inferred=creditFromNamedParty?undefined:has(s,'credit sale')||gaveOnCredit.test(s)?'sale':paymentKinds.find(([pattern])=>pattern.test(s))?.[1];
  const priorDraft=body.replaceDraft?undefined:prior?.draft;
  const answeringOtherThanType=english&&priorDraft?.kind&&(priorDraft.needsAccount||!priorDraft.amount);
  const entryKind=creditFromNamedParty?undefined:(answeringOtherThanType?undefined:inferred)??english?.entryKind;
  if(!correcting && entryKind) d.kind=entryKind;
  const spokenName=english?.account?normalize(english.account.words):undefined;
  const mentionedAccount=spokenName||exact[0]?.alias||(named[0]?normalize(named[0].name):undefined);
  const transactionText=mentionedAccount?(' '+s+' ').replace(' '+mentionedAccount+' ',' ').trim():s;
  const answeringOtherThanAmount=english&&priorDraft?.amount&&(priorDraft.needsAccount||!priorDraft.kind);
  const changingAmount=/\b(?:rakam badlo|amount badlo)\b/.test(s);
  const amountText=transactionText.split(/\b(?:nahi|nahin)\b/).at(-1)!;
  const singleCurrency=(amountText.match(/₹|\b(?:rupaye|rupees?)\b/g)??[]).length===1;
  const interpretedAmount=singleCurrency&&amountText===transactionText&&english?.amountHasCurrency?english.amountPaise:undefined;
  const numeric=answeringOtherThanAmount&&!changingAmount?undefined:amount(amountText)??interpretedAmount;
  if(!query&&numeric) d.amount=numeric;
  if(!query&&!numeric&&!answeringOtherThanAmount&&/\b(?:minus|negative|dedh|dhai|saade)\b|\d/.test(transactionText)) d.amount=undefined;
  d.needsAccount = !person;
  if(!person) return ask(d.choices?.length ? `Kaunse? ${people.filter(p=>d.choices!.includes(p.id)).map(p=>p.alias).join(' ya ')}?`:'Kiska khaata? Poora nickname boliye.');
  d.choices=undefined;
  if(d.reminder)return reminderPreview(l,shop,d,person.id,onReminder);
  const st=l.statement(shop,person.id);
  if(query){
    if(prior) l.db.prepare("UPDATE draft SET state='cancelled' WHERE shop=? AND id=?").run(shop,d.id);
    const why=query==='explain';
    const recent=st.entries.map(e=>`${e.date}, ${labels[e.kind]} ${money(e.amount)} rupaye`).join('. ');
    return {...answer(`${person.alias}. Aapko ${money(st.receivablePaise)} rupaye milne hain. Aapko ${money(st.payablePaise)} rupaye dene hain.${why&&recent?' Haal ki entries. '+recent:''}`),statement:st};
  }
  if(correcting){
    const candidates=st.entries.filter(e=>e.kind==='received'||e.kind==='paid');
    const target=candidates.length===1?candidates[0]:candidates.find(e=>has(s,e.id.slice(0,6)));
    if(!target) return candidates.length ? ask(`Kaunsi payment? ${candidates.slice(-3).map(e=>money(e.amount)+' on '+e.date+', receipt '+e.id.slice(0,6)).join('. ')}.`) : answer('Koi payment nahi mili.');
    d.target=target.id;d.kind=target.kind;d.date=target.date;
  }
  if(!d.kind)return ask('Udhar diya, udhar liya, paise mile, ya paise diye?', true);
  if(changingAmount&&!numeric)d.amount=undefined;
  if(!d.amount)return ask('Kitne rupaye?');
  d.expected=person.version;
  let preview;
  try {preview=l.proposed(shop,d);}catch(e){if(e instanceof Fault&&e.status===422){d.amount=undefined;return ask(e.message);}throw e;}
  const {after,target}=preview;
  d.ready=true;l.save(shop,d);
  const rupees=Math.floor(d.amount/100),paise=d.amount%100;
  return {kind:'preview',draftId:d.id,version:d.version,alias:person.alias,amountPaise:d.amount,direction:labels[d.kind],date:d.date,balanceAfter:after,say:`${person.alias}. ${labels[d.kind]}. ${d.date}. ${target?`Pehle ${money(target.amount)} rupaye. Ab `:''}${rupees} rupaye${paise?` aur ${paise} paise`:''}. Save karun?`};
}
