import test from "node:test";
import assert from "node:assert/strict";
import { sampleReport } from "../trading_bot/manualReport.js";
import { capture,evaluate,summary,policy } from "../performance/model.js";
import { storage,track,update } from "../performance/tracker.js";

const monday = "2026-12-28";
const issued = new Date(monday+"T13:30:00Z");
const bars = (o=100,h=102,l=99,c=101,t="14:30")=>({o,h,l,c,t:monday+"T"+t+":00Z"});
function signals(env={}) {
  const records=[];
  capture(records,sampleReport(),issued,env);
  return records;
}
const step = (r,b,date=monday)=>evaluate(r,date,b,new Map());
test("only actionable unique signals, with original metadata and frozen policy",()=>{
  const records=signals();
  capture(records,sampleReport(),issued,{});
  assert.deepEqual(records.map(r=>r.symbol),["DEMO","MOCK","IDEA"]);
  assert.equal(records[0].strength,36);
  assert.equal(records[1].tone,"bearish");
  assert.equal(records[2].source,"Discovery");
  assert.equal(signals({TRACK_WATCHLIST:"false"}).length,1);
  assert.equal(signals({TRACK_DISCOVERY:"false"}).length,2);
  assert.throws(()=>policy({ENTRY_EXPIRY_DAYS:"0"}));
  assert.throws(()=>policy({BENCHMARK_SYMBOL:"!"}));
});
test("entry, gap stop and no repeated session",()=>{
  const [r]=signals();
  step(r,[bars(99)]);
  step(r,[bars()]);
  assert.equal(r.held,1);
  step(r,[bars(93,95,92,94)],"2026-12-29");
  assert.equal(r.exit,93);
  assert.equal(r.status,"Stop hit");
  assert.ok(r.result<0);
});
test("short returns and matching long benchmark",()=>{
  const r=signals()[1], b=bars(76,77,69,70);
  evaluate(r,monday,[b],new Map([[b.t,{o:200,c:202}]]));
  assert.equal(r.status,"Target hit");
  assert.ok(r.result>0);
  assert.match(summary([r],"2027-01-01"),/SPY 1.00%/);
});
test("intrabar ambiguity and missing data never count as wins",()=>{
  for (const b of [bars(100,110,95),bars(103,109,99),bars(96,101,94),null]) {
    const [r]=signals();
    step(r,b?[b]:[]);
    assert.ok(["Ambiguous","Missing data","Gap skipped"].includes(r.status));
    assert.match(summary([r],monday),/Closed 0/);
  }
});
test("time exit and unfilled expiry count trading sessions",()=>{
  const [a,b]=signals({MAX_HOLDING_DAYS:"1",ENTRY_EXPIRY_DAYS:"1"});
  step(a,[bars()]);
  step(b,[bars(72,73,71,72)]);
  assert.equal(a.status,"Timed exit");
  assert.equal(b.status,"Expired");
});
const env = {GITHUB_REPOSITORY_OWNER:"example",PERFORMANCE_TOKEN:"dummy",APCA_API_KEY_ID:"dummy",APCA_API_SECRET_KEY:"dummy"};
const response = data=>Response.json(data);
test("public storage refused before reading history",async()=>{
  await assert.rejects(storage(env,async()=>response({private:false})),/private/);
});
test("holiday week, pagination, no pre-issue fills or after-hours bars, retry only failed channel",async()=>{
  let saved,revision=0,email=0,telegram=0;
  const request = async(url,opt)=>{
    if (url.includes("/calendar")) return response([{date:monday,open:"09:30",close:"16:00"}]);
    if (url.includes("/bars?")) {
      assert.equal(new URL(url).searchParams.get("end"),monday+"T21:00:00Z");
      if (!url.includes("page_token")) return response({bars:{DEMO:[bars(100,110,99)]},next_page_token:"next"});
      return response({bars:{DEMO:[bars(100,102,99,101,"14:35"),bars(100,112,99,106,"21:00")]}});
    }
    if (!url.includes("/contents/")) return response({private:true,visibility:"private",permissions:{push:true},full_name:"example/stock-recommender-data"});
    if (opt.method==="PUT") {
      const body=JSON.parse(opt.body);
      assert.equal(body.sha,saved?.sha);
      saved={content:body.content,sha:String(++revision)};
      return response({content:saved});
    }
    return saved?response(saved):new Response("",{status:404});
  };
  await track({rows:[sampleReport().rows[0]]},false,{},env,new Date(monday+"T14:31Z"),request);
  const send = ()=>track(null,true,{email:async text=>{email++;assert.match(text,/Active 1/);},
    telegram:async()=>{if (++telegram===1) throw Error();}},env,new Date("2027-01-01T22:30Z"),request);
  await assert.rejects(send());
  await send();
  assert.equal(email,1);
  assert.equal(telegram,2);
  assert.equal((await storage(env,request)).state.records[0].entryBar,monday+"T14:35:00Z");
});
test("after-close picks start next session",async()=>{
  const records=[];
  capture(records,sampleReport(),new Date(monday+"T21:30Z"),{});
  let calls=0;
  await update(records,new Date(monday+"T22:30Z"),env,async()=>{
    calls++;
    return response([{date:monday,open:"09:30",close:"16:00"}]);
  });
  assert.equal(calls,1);
  assert.equal(records[0].sessions,0);
});
