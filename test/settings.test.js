import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { settings, SettingsError } from "../trading_bot/settings.js";
import { liquidity, classify, groups } from "../trading_bot/discovery.js";
import { render, sampleReport } from "../trading_bot/manualReport.js";

test("every screening variable is wired and documented", () => {
  const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const workflow = read(".github/workflows/stock-recommendations.yml");
  const docs = read("README.md");
  const names = new Set();
  settings(new Proxy({}, {get(_, key) { names.add(key); }}));
  for (const key of names) {
    assert.ok(workflow.includes(key + ": ${{ vars." + key + " }}"),key);
    assert.ok(docs.includes("`" + key + "`"),key);
  }
});

test("invalid settings fail safely and blanks preserve defaults", () => {
  assert.deepEqual(settings({MIN_STOCK_PRICE:""}), settings());
  for (const env of [{MIN_AVG_VOLUME:"1,000"}, {MAX_PER_GROUP:"0"}, {MAX_WATCH_PER_GROUP:"1.1"},
    {DELIVERY_CHANNEL:"typo"}, {EMERGING_RISK_REWARD:"3"}, {RSI_LOW:"60"}])
    assert.throws(() => settings(env), SettingsError);
});

test("custom thresholds change liquidity and classification", () => {
  const cfg = settings({ MIN_AVG_VOLUME:"500000", MIN_RELATIVE_VOLUME:"1.2", MIN_DOLLAR_VOLUME:"2000000", LOW_PRICE_MAX:"110" });
  const bars = Array.from({length:60}, () => ({c:10,l:9,h:11,v:600000}));
  bars.at(-1).v = 900000;
  assert.equal(liquidity(bars,1),null);
  assert.equal(liquidity(bars,1,cfg),1.5);
  const row = {...sampleReport().rows[0],kind:"stock",technical:{rsi14:58,macd:2,signal:1,sma20:3}};
  assert.equal(classify(row,bars,cfg),groups[3]);
  assert.equal(classify(row,bars,settings({MIN_RISK_REWARD:"3"})),null);
});

test("both outputs include monitoring details, unusual activity and escaped headlines", () => {
  const report = sampleReport();
  report.discovery.watch[1].news = "<img src=x>";
  const {html,telegram} = render(report);
  for (const body of [html, telegram]) {
    assert.match(body,/EARLY — Near confirmation[\s\S]*\+1.23% .*1:1.83/);
    assert.match(body,/DEMOX .*Unusual volume/);
  }
  assert.doesNotMatch(html,/<img/);
});

test("discovery limits default to three and accept independent overrides up to five",()=>{
  assert.deepEqual(settings().strong,{stock:3,etf:3});
  assert.deepEqual(settings().potential,{stock:3,etf:3});
  const cfg=settings({MAX_STRONG_ETFS:"5",MAX_STRONG_STOCKS:"2",MAX_POTENTIAL_ETFS:"4",MAX_POTENTIAL_STOCKS:"1"});
  assert.deepEqual(cfg.strong,{stock:2,etf:5});
  assert.deepEqual(cfg.potential,{stock:1,etf:4});
  for(const v of ["6","0","2.5"]) assert.throws(()=>settings({MAX_STRONG_ETFS:v}),SettingsError);
  assert.deepEqual(settings({MAX_PER_GROUP:"1",MAX_STRONG_ETFS:"4"}).strong,{stock:1,etf:4});
});
