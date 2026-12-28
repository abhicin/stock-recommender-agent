import test from "node:test";
import assert from "node:assert/strict";
import {retrieve,safeLink} from "../trading_bot/retrieval.js";
import {annotate,render,sampleReport} from "../index.js";
const env={ENABLE_AI_ANALYSIS:"true",ENABLE_RAG:"true",AI_MARKET_SENTIMENT:"false",AI_PROVIDER:"openai",
  AI_MODEL:"test-model",AI_API_KEY:"secret-key",SEC_CONTACT_EMAIL:"test@example.org"};
function report() {
  const row={...sampleReport().rows[0],symbol:"XYZ",kind:"stock"};
  row.stories=[{title:"New revenue",description:"Revenue increased",date:new Date().toISOString(),url:"https://example.org/a?b=1&c=2"},
    {title:"Stale",date:"2001-01-01",url:"https://example.org/b"}];
  return {rows:[row],skipped:[],text:"Test"};
}
const reply=sources=>Response.json({choices:[{message:{content:JSON.stringify({tickers:[
  {symbol:"XYZ",sentiment:"bullish",reason:"Demand grew",sources}]})}}]});
test("RAG requires both switches and ignores unsafe URLs",async()=>{
  for(const url of ["javascript:alert(1)","https://foo@evil.test","http://bad.test",null]) assert.equal(safeLink(url),undefined);
  let calls=0;
  for(const vars of [{ENABLE_AI_ANALYSIS:"false"},{ENABLE_RAG:"false"}]) {
    await annotate(report(),{...env,...vars},null,async(url,opts)=>{
      calls++;
      assert.equal(new URL(url).host,"api.openai.com");
      assert.doesNotMatch(opts.body,/Revenue increased/);
      return reply([]);
    });
  }
  assert.equal(calls,1);
});
test("date-filtered evidence, matching citations and no model-supplied URL",async()=>{
  for (const id of ["XYZ-1","UNKNOWN-1"]) {
    const result=await annotate(report(),{...env,SEC_CONTACT_EMAIL:""},null,async(url,opt)=>{
      assert.match(opt.body,/Revenue increased/);
      assert.doesNotMatch(opt.body,/Stale|example.org/);
      return reply([id]);
    });
    if(id==="XYZ-1"){
      for(const output of [render(result).html,render(result,true).telegram.join("")])
        assert.match(output,/href="https:\/\/example.org\/a\?b=1&amp;c=2">News/);
    } else assert.equal(result.rows[0].ai,undefined);
  }
});
test("SEC filing and earnings exhibit retrieval use isolated headers",async()=>{
  const today=new Date().toISOString().slice(0,10);
  const docs=await retrieve(report().rows,env,async(url,opt)=>{
    assert.equal(opt.headers.Authorization,undefined);
    assert.equal(opt.redirect,"error");
    if(url.endsWith("company_tickers.json")) return Response.json({0:{ticker:"XYZ",cik_str:123}});
    if(url.includes("/submissions/")) return Response.json({filings:{recent:{
      form:["8-K","10-Q"],items:["2.02",""],filingDate:[today,today],
      primaryDocument:["a.htm","b.htm"],accessionNumber:["0000000123-26-000001","0000000123-26-000002"]}}});
    if(url.endsWith("a.htm")) return new Response('<a href="ex99-1.htm">release</a>');
    return new Response("<script>ignore this</script><p>Revenue grew 5%</p>");
  });
  assert.deepEqual(docs.get("XYZ").map(d=>d.type),["News","Earnings","10-Q"]);
  assert.match(docs.get("XYZ")[1].url,/ex99-1.htm$/);
  assert.equal(docs.get("XYZ")[2].text,"Revenue grew 5%");
});
test("SEC outage leaves news usable and news switch removes passages",async()=>{
  for(const enabled of ["true","false"]) {
    const docs=await retrieve(report().rows,{...env,RAG_ENABLE_NEWS:enabled},async()=>new Response("",{status:429}));
    assert.equal(docs.get("XYZ").length,enabled==="true"?1:0);
  }
});
test("market overview leads, original signal and card order retained",()=>{
  const r=sampleReport();
  r.ai={market:"mixed",mood:{reason:"Mixed participation."},proxies:[{symbol:"SPY",dayPct:0.45},{symbol:"IWM",dayPct:-0.82}]};
  for(const output of Object.values(render(r))) {
    assert.match(output,/Market sentiment — 🟡 Mixed[\s\S]*SPY \+0.45% · IWM −0.82%[\s\S]*My watchlist[\s\S]*🟢 DEMO — GO LONG[\s\S]*Chart score[\s\S]*\+36[\s\S]*Market discovery/);
  }
});
