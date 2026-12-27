import test from "node:test";
import assert from "node:assert/strict";
import { eligible, classify, liquidity, discover, groups } from "../trading_bot/discovery.js";
import { previousSession } from "../trading_bot/market/calendar.js";
import { sampleReport, render } from "../trading_bot/manualReport.js";

const asset = { symbol:"DEMO", name:"Demo ETF", status:"active", tradable:true, exchange:"ARCA" };
const env = { APCA_API_KEY_ID:"PKtest", APCA_API_SECRET_KEY:"dummy" };
const bars = Array.from({length:60}, () => ({c:10,l:9,h:11,v:2000000,t:"2025-01-03T05:00:00Z"}));
test("exclude watchlist, OTC and warrants", () => {
  assert.ok(eligible(asset,new Set()));
  assert.equal(eligible(asset,new Set(["DEMO"])),false);
  assert.equal(eligible({...asset,exchange:"OTC"},new Set()),false);
  assert.equal(eligible({...asset,name:"XYZ warrants"},new Set()),false);
});
test("strict price, volume and turnover thresholds", () => {
  const check = (c,v) => liquidity([...bars,{c,h:c,l:c,v}],1);
  assert.equal(check(1,6000000),null);
  assert.equal(check(1.01,6000000),3);
  assert.equal(check(10,3000000),null);
  assert.equal(check(1.01,3500000),null);
});
test("rank groups respect direction, risk and price", () => {
  const row = {...sampleReport().rows[0],technical:{rsi14:58,macd:2,signal:1,sma20:3}};
  assert.equal(classify(row,bars),groups[4]);
  row.kind = "stock";
  assert.equal(classify(row,bars),groups[2]);
  assert.equal(classify({...row,price:5},bars),groups[3]);
  assert.equal(classify({...row,atr:10},bars),null);
  assert.equal(classify({...row,stance:"WAIT"},bars),null);
  const report = sampleReport();
  const result = render({...report,discovery:{rows:[{...row,symbol:"NEW",group:groups[2]}],summary:"SIP"}});
  for (const body of Object.values(result)) assert.match(body,/My watchlist[\s\S]+Market discovery[\s\S]+Breakout watch/);
});
test("morning uses last trading day across a weekend", async () => {
  assert.equal(await previousSession("2025-01-06",env,async () =>
    Response.json([{date:"2025-01-03"},{date:"2025-01-06"}])), "2025-01-03");
});
test("scanner falls back on feed denial and combines paged bars", async () => {
  const result = await discover(new Set(),"2025-01-03",env,async url => {
    const {pathname,searchParams:p} = new URL(url);
    if (pathname === "/v2/assets") return Response.json([asset]);
    if (p.get("feed") === "sip") return new Response("",{status:403});
    const second = p.has("page_token");
    return Response.json({bars:{DEMO:bars.slice(0,30)},next_page_token:second ? null : "next"});
  });
  assert.match(result.summary,/IEX .*1\/1 with daily history/);
});

test("full scan ranks qualifying candidates, caps each group and excludes personal tickers", async () => {
  const series = bars.map((b,j) => {
    const c = 50 + Math.sin((j+3)*0.4) + j*0.01;
    return {...b,c,l:c-0.1,h:c+0.1};
  });
  const assets = [..."ABCDEFG"].map(symbol => ({...asset,symbol,name:"Common Stock"}));
  const result = await discover(new Set(["G"]),"2025-01-03",env,async url => {
    const {pathname,searchParams:p} = new URL(url);
    if (pathname === "/v2/assets") return Response.json(assets);
    if (pathname === "/v1beta1/news") return Response.json({news:[{headline:"Company update"}]});
    const data = {};
    for (const symbol of p.get("symbols").split(",")) {
      assert.notEqual(symbol,"G");
      data[symbol] = [...series.slice(0,-1),{...series.at(-1),v:4000000+symbol.charCodeAt(0)*10000}];
    }
    return Response.json({bars:data});
  });
  assert.deepEqual(result.rows.map(row => row.symbol), [..."FEDCB"]);
  assert.ok(result.rows.every(row => row.group === "Bearish stocks"));
});

test("zero selections still lists all 22 liquidity passers in both messages", async () => {
  const assets = [..."ABCDEFGHIJKLMNOPQRSTUV"].map(symbol => ({...asset,symbol}));
  const daily = [...bars.slice(0,-1),{...bars.at(-1),v:4000000}];
  const discovery = await discover(new Set(),"2025-01-03",env,async url => {
    if (url.includes("/v2/assets")) return Response.json(assets);
    return Response.json({bars:Object.fromEntries(assets.map(a => [a.symbol,daily]))});
  });
  assert.equal(discovery.rows.length,0);
  assert.equal(discovery.watch.length,22);
  for (const body of Object.values(render({...sampleReport(), discovery}))) {
    assert.match(body,/Neutral chart signal/);
    for (const a of assets) assert.ok(body.includes(a.symbol+" (2.00×)"));
  }
});

test("each ticker appears under its own discovery category", () => {
  for (const body of Object.values(render(sampleReport()))) {
    assert.match(body,/Strong Opportunities \(1\)[\s\S]*IDEA[\s\S]*Emerging Opportunities \(1\)[\s\S]*EARLY[\s\S]*Stocks to Watch \(1\)[\s\S]*DEMOX/);
  }
});

test("watchlist and unpriced symbols stay out of all discovery lists on both channels", () => {
  const report = sampleReport();
  report.skipped = ["BRK-B"];
  const d = report.discovery;
  d.rows.push({...d.rows[0], symbol:" demo "});
  d.watch.push({symbol:"BRK.B", emerging:true}, {symbol:"TEST"}, {symbol:"MOCK"}, {symbol:"IDEA"});
  for (const body of Object.values(render(report))) {
    const discovery = body.split("Market discovery")[1];
    assert.doesNotMatch(discovery, /\b(DEMO|BRK[.-]B|TEST|MOCK)\b/i);
    assert.equal(discovery.match(/\bIDEA\b/g).length, 1);
    assert.match(discovery, /Strong Opportunities \(1\)/);
    assert.match(discovery, /Emerging Opportunities \(1\)/);
    assert.match(discovery, /Stocks to Watch \(1\)/);
  }
});
