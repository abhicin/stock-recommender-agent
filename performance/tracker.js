import { calendar,easternDate } from "../trading_bot/market/calendar.js";
import { capture,evaluate,summary,policy } from "./model.js";

const timeout = () => ({redirect:"error",signal:AbortSignal.timeout(30000)});
export async function storage(env, request=fetch) {
  const owner = env.GITHUB_REPOSITORY_OWNER;
  const repo = env.PERFORMANCE_REPO || "stock-recommender-data";
  if (!owner || !/^[\w-]+$/.test(owner) || !/^[\w-]+$/.test(repo) || !env.PERFORMANCE_TOKEN) throw Error("storage");
  const root = "https://api.github.com/repos/"+owner+"/"+repo;
  const api = (path,body) => request(root+path,{...timeout(),
    headers:{Authorization:"Bearer "+env.PERFORMANCE_TOKEN,"Content-Type":"application/json"},
    ...(body && {method:"PUT",body:JSON.stringify(body)})});
  async function check() {
    const res = await api("");
    if (!res.ok) throw Error("repository");
    const meta = await res.json();
    if (!meta.private || meta.visibility !== "private" || !meta.permissions?.push || meta.archived ||
        meta.full_name.toLowerCase() !== (owner+"/"+repo).toLowerCase()) throw Error("private access required");
  }
  await check();
  const path = "/contents/performance.json";
  const res = await api(path);
  let state = {records:[],sent:{}}, sha;
  if (res.status !== 404) {
    if (!res.ok) throw Error("read");
    const file = await res.json();
    sha = file.sha;
    if (!sha) throw Error("revision");
    const raw = file.content ? Buffer.from(file.content,"base64").toString() :
      await (async()=>{
        const blob = await api("/git/blobs/"+sha);
        if (!blob.ok) throw Error("blob");
        return Buffer.from((await blob.json()).content,"base64").toString();
      })();
    state = JSON.parse(raw);
    if (!Array.isArray(state.records) || !state.sent) throw Error("schema");
  }
  return {state, get exists(){ return Boolean(sha); }, async save(){
    await check();
    const updated = await api(path,{sha,message:"Update simulated results",
      content:Buffer.from(JSON.stringify(state)).toString("base64")});
    if (!updated.ok) throw Error("write conflict");
    sha = (await updated.json()).content.sha;
  }};
}

const clock = new Intl.DateTimeFormat("en-GB",{timeZone:"America/New_York",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const time = date => clock.format(date);
async function prices(symbols,day,env,request) {
  // At 15:00 UTC the Eastern clock reads 10:00 in winter and 11:00 in summer.
  const offset = 15 - Number(time(new Date(day.date+"T15:00Z")).slice(0,2));
  const close = new Date(Date.parse(day.date+"T"+day.close.slice(0,5)+":00Z")+offset*3600000);
  const query = new URLSearchParams({symbols:symbols.join(","),timeframe:"5Min",feed:"sip",
    start:day.date+"T12:00:00Z",end:close.toISOString().replace(".000Z","Z"),
    adjustment:"raw",limit:"10000",sort:"asc"});
  const result = new Map();
  for (;;) {
    const res = await request("https://data.alpaca.markets/v2/stocks/bars?"+query,{...timeout(),
      headers:{"APCA-API-KEY-ID":env.APCA_API_KEY_ID,"APCA-API-SECRET-KEY":env.APCA_API_SECRET_KEY}});
    if (!res.ok) throw Error("bars");
    const data = await res.json();
    if (!data.bars) throw Error("bars");
    for (const [symbol,bars] of Object.entries(data.bars)) {
      if (!result.has(symbol)) result.set(symbol,[]);
      for (const b of bars) {
        const date = new Date(b.t);
        if (easternDate(date)!==day.date || time(date)<day.open || time(date)>=day.close) continue;
        if (![b.o,b.h,b.l,b.c].every(x=>Number.isFinite(x)&&x>0)) throw Error("invalid price");
        result.get(symbol).push(b);
      }
    }
    if (!data.next_page_token) return result;
    query.set("page_token",data.next_page_token);
  }
}

export async function update(records,now,env,request=fetch) {
  const open = records.filter(r=>!r.end);
  if (!open.length) return;
  const today = easternDate(now);
  const start = open.map(r=>r.last || r.date).sort()[0];
  const sessions = await calendar(start,today,env,request);
  for (const day of sessions) {
    if (day.date>today || (day.date===today && (time(now)<day.close ||
        time(new Date(+now-20*60000))<day.close))) continue;
    const due = open.filter(r=>!r.end && (!r.last || r.last<day.date) &&
      (r.date<day.date || (r.date===day.date && time(new Date(Date.parse(r.issued)+299999))<day.close)));
    if (!due.length) continue;
    const symbols = [...new Set(due.flatMap(r=>[r.symbol,r.benchmark]))];
    const data = new Map();
    for (let i=0;i<symbols.length;i+=80)
      for (const [s,b] of await prices(symbols.slice(i,i+80),day,env,request)) data.set(s,b);
    if (!data.size) throw Error("empty session");
    for (const r of due) evaluate(r,day.date,data.get(r.symbol)||[],
      new Map((data.get(r.benchmark)||[]).map(b=>[b.t,b])));
  }
}

export async function track(report,weekly,deliver,env=process.env,now=new Date(),request=fetch) {
  policy(env);
  const {state,save} = await storage(env,request);
  const date = easternDate(now);
  const previous = structuredClone(state.records);
  let failed = false;
  try { await update(state.records,now,env,request); }
  catch { state.records=previous; failed=true; }
  if (report) capture(state.records,report,now,env);
  if (report || !failed) await save();
  if (failed) throw Error("prices unavailable");
  if (!weekly) return;
  const text = summary(state.records,date);
  for (const [channel,send] of Object.entries(deliver)) {
    if (state.sent[channel]===date) continue;
    try {
      await send(text);
      state.sent[channel]=date;
      await save();
    } catch { failed=true; }
  }
  if (failed) throw Error("weekly delivery");
}
