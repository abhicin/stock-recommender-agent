import { notifyConfig, emailReady, sendEmail } from "./trading_bot/notify.js";
import { buildReport } from "./trading_bot/recommend.js";
import { sampleReport, render, sendTelegram } from "./trading_bot/manualReport.js";

async function run(mode) {
  if (mode === "preview") {
    const sample = sampleReport();
    console.log(sample.text, "\nTelegram preview\n", render(sample).telegram);
    return;
  }
  if (!["sample", "live"].includes(mode)) throw new Error();
  const env = process.env;
  const cfg = notifyConfig(env);
  if (!emailReady(cfg) || !/^\d+:[\w-]+$/.test(env.TELEGRAM_BOT_TOKEN || "") ||
      !env.TELEGRAM_CHAT_ID?.trim()) {
    console.log("Check email and Telegram secrets. No messages sent.");
    process.exitCode = 1;
    return;
  }
  if (mode === "live" && !env.STOCK_WATCHLIST?.trim()) throw new Error();
  const report = mode === "live" ? await buildReport(env.STOCK_WATCHLIST) : sampleReport();
  const { html, telegram } = render(report);
  const results = await Promise.allSettled([
    sendEmail(cfg, report.text, html),
    sendTelegram(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_CHAT_ID, telegram),
  ]);
  results.forEach((result, index) => {
    const ok = result.status === "fulfilled";
    console.log(index ? "Telegram" : "Email", ok ? "accepted" : "failed");
    if (!ok) process.exitCode = 1;
  });
}

run(process.argv[2]).catch(() => {
  console.log("Report failed. Check mode, watchlist JSON and market data access.");
  process.exitCode = 1;
});
