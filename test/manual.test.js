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
