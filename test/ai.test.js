import test from "node:test";
import assert from "node:assert/strict";
import {annotate,render,sampleReport} from "../index.js";
import {capture,summary} from "../performance/model.js";

const env = {ENABLE_AI_ANALYSIS:"true",AI_MODEL:"example/test",AI_PROVIDER:"openai",
  AI_API_KEY:"fake-key", AI_MARKET_SENTIMENT:"false",AI_NEWS_ANALYSIS:"false"};
const data = {tickers:[
  {symbol:"DEMO",sentiment:"bullish",reason:"<test> momentum",risk:"Weakening",stance:"GO SHORT",buyAt:1},
  {symbol:"TEST",sentiment:"bad",reason:"unknown"}],
  market:{sentiment:"mixed",reason:"Divergent moves"}};
const response = (value=data)=>Response.json({choices:[{message:{content:JSON.stringify(value)}}]});

test("off by default and invalid opt-ins make zero requests",async()=>{
  const report=sampleReport();
  let calls=0;
  for(const flag of [undefined,false,"false","yes","1",""]) {
    assert.equal(await annotate(report,{...env,ENABLE_AI_ANALYSIS:flag},null,()=>calls++),report);
  }
  assert.equal(calls,0);
});
test("safe provider routing and configurable model, no credentials or watchlist in prompt",async()=>{
  for (const provider of ["openai","gemini","groq","mistral","anthropic","openrouter","deepseek","ollama"]) {
    let url,options;
    const out=await annotate(sampleReport(),{...env,AI_PROVIDER:provider,AI_MAX_TICKERS:"1",STOCK_WATCHLIST:"private"},
      null,async(u,o)=>{
        url=u;options=o;
        return provider==="anthropic" ? Response.json({content:[{type:"text",text:JSON.stringify(data)}]}) : response();
      });
    assert.equal(out.ai.provider,provider);
    assert.equal(JSON.parse(options.body).model,env.AI_MODEL);
    assert.equal(options.redirect,"error");
    assert.doesNotMatch(options.body,/fake-key|private|MOCK|IDEA|positive fund flows/);
    if (provider==="ollama") assert.equal(options.headers.Authorization,undefined);
    else assert.match(url,/^https:/);
    assert.equal(out.rows[0].stance,"GO LONG");
    assert.equal(out.rows[0].buyAt,100);
    assert.equal(out.rows[1].ai,undefined);
    assert.equal(out.ai.market,undefined);
    assert.match(render(out).html,/&lt;test&gt;/);
    assert.match(render(out).telegram,/Risk: Weakening/);
  }
});
test("missing key, model, invalid provider or cap, hosted Ollama fail closed",async()=>{
  let calls=0;
  for (const settings of [{AI_PROVIDER:"unknown"},{AI_MODEL:""},{AI_API_KEY:""},{AI_MAX_TICKERS:"0"},
    {AI_PROVIDER:"ollama",GITHUB_ACTIONS:"true"}]) {
    const r=await annotate(sampleReport(),{...env,...settings},null,()=>calls++);
    assert.match(r.ai.message,/unavailable/);
  }
  assert.equal(calls,0);
});
test("outage, malformed JSON and unsupported labels preserve signals",async()=>{
  for(const request of [async()=>{throw Error("private")},async()=>new Response("",{status:429}),
    async()=>new Response("bad"),async()=>response({tickers:[{symbol:"DEMO",sentiment:"certain",reason:"bad"}]})]) {
    const original=sampleReport();
    const out=await annotate(original,env,null,request);
    assert.match(out.ai.message,/unavailable/);
    assert.doesNotMatch(render(out).telegram,/private/);
    assert.deepEqual(out.rows,original.rows);
  }
});
test("market uses same-date proxy returns only and needs two valid ETFs",async()=>{
  for(const count of [1,2,3]) {
    let prompt,calls=0;
    const out=await annotate(sampleReport(),{...env,AI_MARKET_SENTIMENT:"true",AI_RISK_ANALYSIS:"false",
      APCA_API_KEY_ID:"test",APCA_API_SECRET_KEY:"private"},"2026-04-10",async(url,opt)=>{
      if (opt.method==="POST") { prompt=JSON.parse(JSON.parse(opt.body).messages.at(-1).content);return response(); }
      const symbol=new URL(url).searchParams.get("symbols");
      const bars=Array.from({length:51},(_,i)=>({t:new Date(Date.UTC(2026,3,10+i-49)).toISOString(),c:i+1,h:i+2,l:i+1}));
      return ++calls>count ? new Response("",{status:403}) : Response.json({bars:{[symbol]:bars.reverse()}});
    });
    assert.equal(prompt.proxies.length,count<2?0:count);
    assert.equal(out.ai.market,count<2?undefined:"mixed");
    assert.equal(out.rows[0].ai.risk,undefined);
    if(count>=2) assert.match(render(out).telegram,/SPY \+2\.04%/);
  }
});
test("private tracking keeps labels and compares agreement only for closed trades",async()=>{
  const r=await annotate(sampleReport(),env,null,async()=>response());
  const records=[];
  capture(records,r,new Date("2026-12-28T14:00Z"),{});
  assert.equal(records[0].aiSentiment,"bullish");
  assert.equal(records[0].aiModel,env.AI_MODEL);
  assert.doesNotMatch(summary(records,"2027-01-01"),/Aligned/);
  Object.assign(records[0],{end:"2026-12-29",result:2});
  assert.match(summary(records,"2027-01-01"),/Aligned \(1\) · Wins 100.00% · Mean 2.00%/);
});
test("news can be sent separately from risk and from market sentiment",async()=>{
  const report=sampleReport();
  report.rows[0].news="News: mixed (0.00) — Example earnings headline";
  let sent;
  const out=await annotate(report,{...env,AI_NEWS_ANALYSIS:"true",AI_RISK_ANALYSIS:"false"},
    undefined,async(url,opt)=>{sent=opt.body;return response();});
  assert.match(sent,/Example earnings headline/);
  assert.doesNotMatch(render(out).telegram,/Risk: Weakening/);
  assert.equal(report.rows[0].ai,undefined);
});

test("quota diagnostics exclude provider text and credentials",async()=>{
  const out=await annotate(sampleReport(),env,null,async()=>Response.json({
    error:{code:"insufficient_quota",message:"sensitive",type:"fake-key"}
  },{status:429}));
  assert.match(out.ai.message,/HTTP 429 · insufficient_quota/);
  assert.doesNotMatch(out.ai.message,/sensitive|fake-key/);
});

test("coverage appears only with AI enabled, including when no notes are usable",async()=>{
  for (const flag of ["false","true"]) {
    const out=await annotate(sampleReport(),{...env,ENABLE_AI_ANALYSIS:flag},null,async()=>response({}));
    for (const body of [render(out).html,render(out,true).telegram.join("\n"),render(out).telegram]) {
      assert.equal(body.includes("AI coverage 0/3"),flag==="true");
      if(flag==="false") assert.doesNotMatch(body,/AI coverage|Alignment:/);
    }
  }
});

test("GLW and INTU show independent signals and review warnings on both channels",async()=>{
  const report=sampleReport();
  report.rows=["GLW","INTU"].map((symbol,i)=>({...report.rows[0],symbol,kind:"stock",sellAt:i?103.69:107.77}));
  delete report.discovery;
  const out=await annotate(report,{...env,WATCHLIST_MIN_RISK_REWARD:"2",AI_CONFLICT_POLICY:"review"},null,
    async()=>response({tickers:[{symbol:"GLW",sentiment:"neutral",reason:"Mixed"},
      {symbol:"INTU",sentiment:"bearish",reason:"Downtrend"}]}));
  for(const body of [render(out).html,render(out,true).telegram.join("\n")]) {
    assert.match(body.replaceAll("<b>","").replaceAll("</b>",""),/GLW — GO LONG.*Partially aligned.*INTU — GO LONG.*Conflicting.*AI opposes chart.*R:R below 1:2/s);
    assert.match(body,/Technical risk:/);
    assert.match(body,/AI coverage 2\/2/);
  }
});

test("batched AI isolates failed batches and counts capped symbols in total",async()=>{
  const report=sampleReport();
  delete report.discovery;
  report.rows=Array.from({length:23},(_,i)=>({...report.rows[0],symbol:"S"+i}));
  for(const cap of ["","11"]) {
    const sizes=[];
    const out=await annotate(report,{...env,AI_MAX_TICKERS:cap},null,async(url,opt)=>{
      const {tickers}=JSON.parse(JSON.parse(opt.body).messages.at(-1).content);
      sizes.push(tickers.length);
      if(sizes.length===2) throw Error("offline");
      return response({tickers:tickers.map(({symbol})=>({symbol,sentiment:"bullish",reason:"Momentum"}))});
    });
    assert.deepEqual(sizes,cap?[10,1]:[10,10,3]);
    assert.equal(out.ai.coverage,"AI coverage "+(cap?10:13)+"/23 actionable tickers");
    assert.equal(out.rows[10].ai,undefined);
  }
});
