import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import nodemailer from "nodemailer";
import { chartProvider } from "../trading_bot/market/alpaca.js";
import { sendReport } from "../trading_bot/notify.js";

const keys = { APCA_API_KEY_ID: "test", APCA_API_SECRET_KEY: "dummy" };
test("Alpaca requests IEX and returns chronological prices", async () => {
  const chart = chartProvider(keys, async (url, opts) => {
    assert.equal(url.origin, "https://data.alpaca.markets");
    assert.equal(url.searchParams.get("feed"), "iex");
    assert.equal(opts.headers["APCA-API-SECRET-KEY"], "dummy");
    assert.equal(opts.redirect, "error");
    return Response.json({ bars: { XYZ: Array.from({ length: 60 }, (_, i) =>
      ({ c: 100-i, h: 101-i, l: 99-i })) } });
  });
  const result = await chart("XYZ");
  assert.equal(result.bars[0].c, 41);
  assert.equal(result.price, 100);
});
test("partial credentials and rejected keys fail explicitly", async () => {
  assert.throws(() => chartProvider({ APCA_API_KEY_ID: "test" }), /both/);
  await assert.rejects(chartProvider(keys, async () => new Response("", { status: 401 }))("XYZ"), /401/);
});
const env = { SMTP_HOST: "smtp.example.org", SMTP_USER: "me@example.org", SMTP_PASS: "dummy",
  NOTIFY_EMAIL_TO: "you@example.org", NOTIFY_PHONE_TO: "+12025550101",
  TWILIO_ACCOUNT_SID: "test", TWILIO_AUTH_TOKEN: "dummy", TWILIO_FROM_NUMBER: "+12025550102" };
test("email receives full report and SMS receives short version", async t => {
  let mail, sms;
  t.mock.method(nodemailer, "createTransport", () => ({ sendMail: msg => { mail = msg; } }));
  t.mock.method(axios, "post", (_, params) => { sms = params; });
  const report = "Recommendations today\nStocks\n- XYZ — WAIT. Chart: data";
  assert.equal((await sendReport(report, env)).sent.length, 2);
  assert.equal(mail.text, report);
  assert.equal(mail.to, env.NOTIFY_EMAIL_TO);
  assert.equal(sms.get("To"), env.NOTIFY_PHONE_TO);
  assert.match(sms.get("Body"), /XYZ/);
  assert.doesNotMatch(sms.get("Body"), /Chart/);
});
test("no delivery by default and incomplete configuration reported", async () => {
  assert.deepEqual((await sendReport("test", {})).sent, []);
  assert.equal((await sendReport("test", { NOTIFY_EMAIL_TO: "me@example.org" })).problems.length, 1);
});

test("email diagnostics exclude raw provider errors and Gmail accepts grouped app passwords", async t => {
  const { emailFailure, sendEmail, notifyConfig } = await import("../trading_bot/notify.js");
  const diagnostic = emailFailure({ responseCode: 535, message: "private@example.org" });
  assert.match(diagnostic, /535/);
  assert.doesNotMatch(diagnostic, /private/);
  t.mock.method(nodemailer, "createTransport", options => {
    assert.equal(options.auth.pass, "abcdefgh");
    return { sendMail: () => {} };
  });
  await sendEmail(notifyConfig({ ...env, SMTP_HOST: "smtp.gmail.com", SMTP_PASS: "abcd efgh" }), "test");
});
