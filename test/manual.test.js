import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { sampleReport, render, sendTelegram } from "../trading_bot/manualReport.js";

test("sample clearly labels both outputs and escapes untrusted headlines", () => {
  const report = sampleReport();
  report.rows[0].news = "<img src=x>";
  const { html, telegram } = render(report);
  assert.match(html, /SAMPLE/);
  assert.doesNotMatch(html, /img src/);
  assert.match(telegram, /SAMPLE/);
  assert.match(telegram, /GO SHORT/);
  assert.doesNotMatch(telegram, /img/);
});

test("Telegram handles long messages and rejects provider errors", async () => {
  const parts = [];
  const message = "🚀".repeat(2500);
  await sendTelegram("123:dummy", "456", message, async (_, options) => {
    assert.equal(options.redirect, "error");
    parts.push(JSON.parse(options.body).text);
    return Response.json({ ok: true });
  });
  assert.equal(parts.length, 2);
  assert.equal(parts.join(""), message);
  await assert.rejects(sendTelegram("123:dummy", "456", "test", async () => Response.json({ ok: false })));
});

test("missing channel stops sample delivery without exposing private settings", () => {
  const result = spawnSync(process.execPath, ["manual.js", "sample"], {
    env: { STOCK_WATCHLIST: "private-symbol", SMTP_USER: "private-email" }, encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /No messages sent/);
  assert.doesNotMatch(result.stdout + result.stderr, /private-/);
});

test("Telegram preserves complete ticker blocks and links to the guide",async()=>{
  const report=sampleReport();
  report.rows=Array.from({length:18},(_,i)=>({...report.rows[0],symbol:"T"+i}));
  const {telegram}=render(report,true);
  const parts=[];
  await sendTelegram("123:test","1",telegram,async(_,opt)=>{
    const payload=JSON.parse(opt.body);
    assert.equal(payload.parse_mode,"HTML");
    assert.equal(payload.link_preview_options.is_disabled,true);
    parts.push(payload.text);
    return Response.json({ok:true});
  });
  assert.ok(parts.length>1);
  for(const part of parts) {
    assert.ok(part.length<=3900);
    assert.equal(part.split("<pre>").length,part.split("</pre>").length);
    assert.equal(part.split("GO LONG").length,part.split("<pre>").length);
  }
  assert.match(parts.at(-1),/indicator-glossary/);
});

test("discovery colors each row by signal, independent of daily price movement", () => {
  const report = sampleReport();
  report.discovery.watch.push({ ...report.discovery.watch[0], symbol:"DOWN", direction:"Bearish", change:3 });
  const { html, telegram } = render(report);
  for (const [symbol, background, marker] of [
    ["IDEA","#def5ec","🟢"], ["EARLY","#def5ec","🟢"], ["DOWN","#ffeaea","🔴"], ["DEMOX","#fff4d6","🟡"],
  ]) {
    assert.match(html, new RegExp("background:" + background + '[^>]*><b>' + marker + ' ' + symbol));
    assert.ok(telegram.includes(marker + " " + symbol));
  }
});

test("watchlist and each discovery tier group assets with bold labels",()=>{
  const report=sampleReport();
  const d=report.discovery;
  d.rows.push({...d.rows[0],symbol:"STRONGFUND",kind:"etf"});
  d.watch.push({...d.watch[1],symbol:"FUND",kind:"etf"},{...d.watch[0],symbol:"EARLYSTOCK",kind:"stock"});
  report.rows[0].ai={sentiment:"bullish",reason:"Trend",risk:"Reversal"};
  for(const output of [render(report).html,render(report,true).telegram.join("\n")]){
    for (const label of ["RSI(14)","MACD","SMA20","SMA50","AI (bullish):","Risk:","Chart score"])
      assert.ok(output.includes("<b>"+label+"</b>"),label);
    assert.match(output,/My watchlist.*ETFs \(1\).*DEMO.*Stocks \(2\).*Market discovery/s);
    assert.match(output,/Strong Opportunities \(2\).*ETFs \(1\).*STRONGFUND.*Stocks \(1\).*IDEA/s);
    assert.match(output,/Potential Opportunities \(4\).*ETFs \(2\).*Stocks \(2\)/s);
    for (const symbol of ["EARLY","EARLYSTOCK","FUND","DEMOX"]) assert.ok(output.includes(symbol+" —"));
    assert.doesNotMatch(output,/Emerging Opportunities|Watch Opportunities/);
  }
});

test("directional points show threshold context without rounding WAIT into a qualifying score",()=>{
  for(const [score,stance,expected] of [[.19,"GO LONG","+19 · Long threshold +15"],
    [-.19,"GO SHORT","−19 · Short threshold −15"],[.1499,"WAIT","<+15 · Thresholds ±15"],
    [-.1499,"WAIT",">−15 · Thresholds ±15"],[.15,"GO LONG","+15 · Long threshold +15"]]){
    const report=sampleReport();
    Object.assign(report.rows[0],{chartScore:score,stance});
    const {telegram}=render(report);
    assert.ok(telegram.includes("Chart score "+expected));
    assert.doesNotMatch(telegram,/Strength \d+\/100/);
  }
});
