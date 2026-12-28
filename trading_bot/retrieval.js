import {setTimeout as pause} from "node:timers/promises";

const day=86400000;
const flag=(value,fallback=true)=>value ? value==="true" : fallback;
const bounded=(value,fallback,max)=>Number.isInteger(+value) && +value>0 ? Math.min(+value,max) : fallback;
export function safeLink(input) {
  try {
    const url=new URL(input);
    if (url.protocol==="https:" && !url.username && !url.password && !url.port &&
        url.hostname.includes(".") && url.href.length<=600) return url.href;
  } catch {}
}
const plain = html=>String(html).replace(/<(script|style|ix:header|ix:hidden)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
  .replace(/<[^>]*>/g," ").replace(/&(?:nbsp|#160);/gi," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
const themes=/\b(revenues?|earnings|guidance|forecast|sales|income|margins?|liquidity|debt|risks?|results|loss|cash flow)\b/gi;
function excerpt(html) {
  const text=plain(html);
  const chunks=text.match(/.{1,480}(?:\s|$)/gu)||[];
  const rank=s=>new Set(s.toLowerCase().match(themes)).size + (/\d%/.test(s)?1:0);
  return chunks.map(text=>({text,score:rank(text)})).sort((a,b)=>b.score-a.score)[0]?.text.trim();
}

function secReader(contact,request) {
  const deadline=Date.now()+30000;
  let blocked=false;
  return async url=>{
    if (blocked || Date.now()>=deadline) throw Error();
    await pause(180);
    const res=await request(url,{headers:{"User-Agent":"StockRecommenderAgent/1.0 "+contact},
      redirect:"error",signal:AbortSignal.timeout(5000)});
    if ([403,429].includes(res.status)) blocked=true;
    if (!res.ok) throw Error();
    const chunks=[];
    let size=0;
    for await (const bytes of res.body) {
      chunks.push(bytes);
      size+=bytes.length;
      if (size>=4000000) break;
    }
    return Buffer.concat(chunks).toString();
  };
}

async function filingDocs(read,cik,env,now,limit) {
  const filings=JSON.parse(await read("https://data.sec.gov/submissions/CIK"+String(cik).padStart(10,"0")+".json")).filings.recent;
  const docs=[];
  const seen=new Set();
  for (let i=0;i<filings.form.length && docs.length<limit;i++) {
    const form=filings.form[i], date=filings.filingDate[i], doc=filings.primaryDocument[i], acc=filings.accessionNumber[i];
    const earnings=form==="8-K" && /\b2\.02\b/.test(filings.items?.[i]);
    const type=earnings?"Earnings":form;
    if (!["10-Q","10-K","8-K"].includes(form) || seen.has(earnings?"earnings":"filing") ||
        !flag(earnings?env.RAG_ENABLE_EARNINGS:env.RAG_ENABLE_SEC_FILINGS) ||
        !/^\d{4}-\d\d-\d\d$/.test(date) || !(now>=Date.parse(date) && now-Date.parse(date)<=day*(form==="10-K"?400:120)) ||
        !/^\d{10}-\d{2}-\d{6}$/.test(acc) || !/^[\w.-]+\.html?$/i.test(doc)) continue;
    seen.add(earnings?"earnings":"filing");
    const root="https://www.sec.gov/Archives/edgar/data/"+cik+"/"+acc.replaceAll("-","")+"/";
    let url=root+doc;
    try {
      let html=await read(url);
      const exhibit=earnings && html.match(/href=["']([\w.-]*(?:ex|exhibit)[_-]?99[-_.]?1[\w.-]*\.html?)["']/i)?.[1];
      if (exhibit) {
        try { html=await read(root+exhibit); url=root+exhibit; } catch {}
      }
      const text=excerpt(html);
      if (text) docs.push({type,date,url,text});
    } catch {}
  }
  return docs;
}

export async function retrieve(rows,env,request,now=Date.now()) {
  const result=new Map();
  const max=bounded(env.RAG_MAX_DOCUMENTS,5,5);
  const lookback=bounded(env.RAG_NEWS_LOOKBACK_DAYS,7,30)*day;
  const contact=env.SEC_CONTACT_EMAIL?.trim();
  const read=secReader(contact,request);
  const tickers=new Map();
  if (rows.some(r=>r.kind==="stock") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact||"") &&
      (flag(env.RAG_ENABLE_SEC_FILINGS)||flag(env.RAG_ENABLE_EARNINGS))) {
    try {
      const index=JSON.parse(await read("https://www.sec.gov/files/company_tickers.json"));
      for (const item of Object.values(index)) if (Number.isSafeInteger(item.cik_str)) tickers.set(item.ticker,item.cik_str);
    } catch {}
  }
  for (const row of rows) {
    const news=[];
    if (flag(env.AI_NEWS_ANALYSIS) && flag(env.RAG_ENABLE_NEWS)) {
      for (const story of row.stories||[]) {
        const stamp=Date.parse(story.date),url=safeLink(story.url);
        if (!url || !(now>=stamp && now-stamp<=lookback) || news.some(s=>s.url===url)) continue;
        news.push({type:"News",date:new Date(stamp).toISOString().slice(0,10),url,
          text:plain(story.title+" "+(story.description||"")).slice(0,340)});
      }
    }
    news.sort((a,b)=>b.date.localeCompare(a.date));
    const cik=tickers.get(row.symbol.replaceAll(".","-"));
    const filings=cik && row.kind==="stock" ? await filingDocs(read,cik,env,now,max) : [];
    const all=[...news.slice(0,1),...filings,...news.slice(1)].slice(0,max);
    result.set(row.symbol,all.map((d,i)=>({...d,id:row.symbol+"-"+(i+1)})));
  }
  return result;
}
