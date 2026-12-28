import test from "node:test";
import assert from "node:assert/strict";
import { riskPlan, explain, legend } from "../trading_bot/insights.js";
import { sampleReport, render } from "../trading_bot/manualReport.js";
import { easternDate, sessionOpen } from "../trading_bot/market/calendar.js";
import { generateTechnicalSignal } from "../trading_bot/signals/technical.js";

test("ATR stops and risk/reward use the correct side", () => {
  const [long, wait, short] = sampleReport().rows;
  assert.equal(riskPlan(long).stop, 97);
  assert.equal(riskPlan(long).reward, 8/3);
  assert.equal(riskPlan(short).stop, 78.25);
  assert.equal(riskPlan(short).reward, 6/2.25);
  assert.equal(riskPlan(wait), null);
  assert.equal(riskPlan({ ...long, atr: 0 }), null);
  assert.match(explain({ ...wait, conflict: true }).why, /opposes/);
});

test("text includes full guide while notifications carry compact levels and definitions",()=>{
  const report=sampleReport();
  for (const line of legend) assert.ok(report.text.includes(line));
  for (const output of Object.values(render(report))) {
    assert.match(output,/Entry.*Target.*Stop-loss.*R:R/);
    assert.match(output,/1:2.67/);
    assert.match(output,/Watch support/);
    assert.match(output,/Signal guide/);
    assert.match(output,/Short losses can be unlimited/);
  }
});

test("flat prices have neutral momentum and valid moving averages", () => {
  const signal = generateTechnicalSignal(Array.from({length: 80}, () => ({c: 100})));
  assert.equal(signal.details.rsi14, 50);
  assert.equal(signal.details.sma50, 100);
  assert.equal(signal.details.macd, 0);
  assert.equal(signal.score, 0);
});

test("US holiday, early close, calendar errors and Eastern date", async () => {
  const env = { APCA_API_KEY_ID: "PKtest", APCA_API_SECRET_KEY: "dummy" };
  assert.equal(easternDate(new Date("2026-07-04T01:00Z")), "2026-07-03");
  assert.equal(await sessionOpen("2026-12-25", env, async () => Response.json([])), false);
  assert.equal(await sessionOpen("2026-12-24", env, async () =>
    Response.json([{date: "2026-12-24", close: "13:00"}])), true);
  await assert.rejects(sessionOpen("2026-12-24", env, async () => new Response("", {status: 403})));
});
