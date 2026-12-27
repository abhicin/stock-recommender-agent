import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { sampleReport, render, sendTelegram } from "../trading_bot/manualReport.js";

test("sample clearly labels both outputs and escapes untrusted headlines", () => {
  const report = sampleReport();
  report.rows[0].news = "<img src=x>";
  const { html, telegram } = render(report);
  assert.match(html, /SAMPLE/);
  assert.match(html, /&lt;img/);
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

test("Telegram keeps the indicator glossary together after a long report", async () => {
  const { telegram } = render(sampleReport());
  const parts = [];
  const full = "Example watchlist\n".repeat(100) + telegram;
  await sendTelegram("123:dummy", "456", full, async (_, options) => {
    parts.push(JSON.parse(options.body).text);
    return Response.json({ok:true});
  });
  assert.equal(parts.join(""), full);
  for (const term of ["Signal guide", "Relative Strength Index", "Moving Average Convergence Divergence",
    "Simple moving averages", "Relative volume", "Average True Range", "Risk/reward", "SIP"]) {
    assert.ok(parts.at(-1).includes(term), term);
  }
});

test("discovery colors each row by signal, independent of daily price movement", () => {
  const report = sampleReport();
  report.discovery.watch.push({ ...report.discovery.watch[0], symbol:"DOWN", direction:"Bearish", change:3 });
  const { html, telegram } = render(report);
  for (const [symbol, background, marker] of [
    ["IDEA","#def5ec","🟢"], ["EARLY","#def5ec","🟢"], ["DOWN","#ffeaea","🔴"], ["DEMOX","#fff4d6","🟡"],
  ]) {
    assert.match(html, new RegExp("background:" + background + '[^>]*><b>' + symbol));
    assert.ok(telegram.includes(marker + " " + symbol));
  }
});
