import { notifyConfig, emailReady, sendEmail, emailFailure } from "./trading_bot/notify.js";
import { buildReport } from "./trading_bot/recommend.js";
import { sampleReport, render, sendTelegram } from "./trading_bot/manualReport.js";

async function run(mode) {
  if (mode === "preview") {
    const sample = sampleReport();
    console.log(sample.text, "\nTelegram preview\n", render(sample).telegram);
    return;
  }
  if (!["sample", "live", "email-test"].includes(mode)) throw new Error();
  const env = process.env;
  const cfg = notifyConfig(env);
  const emailOnly = mode === "email-test";
  if (!emailReady(cfg) || (!emailOnly && (!/^\d+:[\w-]+$/.test(env.TELEGRAM_BOT_TOKEN || "") ||
      !env.TELEGRAM_CHAT_ID?.trim()))) {
    console.log(emailOnly ? "Check SMTP secrets and recipient. No messages sent." : "Check email and Telegram secrets. No messages sent.");
    process.exitCode = 1;
    return;
  }
  if (mode === "live" && !env.STOCK_WATCHLIST?.trim()) throw new Error();
  const report = mode === "live" ? await buildReport(env.STOCK_WATCHLIST) : sampleReport();
  const { html, telegram } = render(report);
  const results = await Promise.allSettled([
    sendEmail(cfg, report.text, html),
    ...(emailOnly ? [] : [sendTelegram(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_CHAT_ID, telegram)]),
  ]);
  results.forEach((result, index) => {
    const ok = result.status === "fulfilled";
    console.log(index ? "Telegram" : "Email", ok ? "accepted" : "failed");
    if (!ok) {
      if (index === 0) console.log(emailFailure(result.reason));
      process.exitCode = 1;
    }
  });
}

run(process.argv[2]).catch(() => {
  console.log("Report failed. Check mode, watchlist JSON and market data access.");
  process.exitCode = 1;
});
