import { settings, SettingsError } from "./trading_bot/settings.js";
import { discover, watchlistKeys } from "./trading_bot/discovery.js";
import { easternDate, sessionOpen, previousSession } from "./trading_bot/market/calendar.js";
import { notifyConfig, emailReady, sendEmail, emailFailure } from "./trading_bot/notify.js";
import { buildReport } from "./trading_bot/recommend.js";
import { sampleReport, render, sendTelegram } from "./trading_bot/manualReport.js";

import { annotate } from "./trading_bot/ai.js";
import { track } from "./performance/tracker.js";

async function run(mode) {
  const scheduled = mode === "scheduled";
  const weekly = scheduled && process.env.REPORT_SLOT === "weekly";
  const tracking = scheduled && process.env.ENABLE_PERFORMANCE_TRACKING === "true";
  if (weekly && (!tracking || process.env.ENABLE_WEEKLY_REPORT !== "true")) return;
  if (weekly) mode = "weekly";
  const options = settings(process.env);
  if (mode === "ai-test") {
    const check = await annotate(sampleReport(),{...process.env,ENABLE_RAG:"false",AI_MARKET_SENTIMENT:"false",AI_MAX_TICKERS:"1"});
    if (!check.ai) return console.log("AI disabled. No request made.");
    if (!check.ai.provider) {
      console.log("AI check failed.",check.ai.message);
      process.exitCode = 1;
      return;
    }
    console.log("AI returned valid fictional ticker commentary. No notifications sent.");
    return;
  }
  if (mode === "config-test") {
    console.log("Valid screening settings", options);
    return;
  }
  if (mode === "scan-test") {
    console.log((await discover(new Set())).summary);
    return;
  }
  if (mode === "preview") {
    const sample = sampleReport();
    console.log(sample.text, "\nTelegram preview\n", render(sample).telegram);
    return;
  }
  const morning = mode === "scheduled" && process.env.REPORT_SLOT === "morning";
  let sessionDate;
  if (mode === "scheduled" || mode === "calendar-test") {
    sessionDate = easternDate(new Date());
    const open = await sessionOpen(sessionDate);
    console.log(open ? "Calendar verified: trading day." : "Calendar verified: market closed.");
    if (!open || mode === "calendar-test") return;
    if (morning) sessionDate = await previousSession(sessionDate);
    mode = "live";
  }
  if (!["sample", "live", "email-test","weekly"].includes(mode)) throw new Error();
  const env = process.env;
  const cfg = notifyConfig(env);
  const channel = mode === "email-test" ? "email" : options.channel;
  const email = channel !== "telegram";
  const telegramEnabled = channel !== "email";
  if ((email && !emailReady(cfg)) || (telegramEnabled && (!/^\d+:[\w-]+$/.test(env.TELEGRAM_BOT_TOKEN || "") ||
      !env.TELEGRAM_CHAT_ID?.trim()))) {
    console.log(channel === "email" ? "Check SMTP secrets and recipient. No messages sent." : "Check email and Telegram secrets. No messages sent.");
    process.exitCode = 1;
    return;
  }
  if (weekly) {
    const channels = {};
    if (email) channels.email = text => sendEmail(cfg,text);
    if (telegramEnabled) channels.telegram = text => sendTelegram(env.TELEGRAM_BOT_TOKEN,env.TELEGRAM_CHAT_ID,text);
    try { await track(null,true,channels); }
    catch {
      console.log("Weekly tracking failed. Check private storage, Alpaca and notification credentials.");
      process.exitCode = 1;
    }
    return;
  }
  if (mode === "live" && !env.STOCK_WATCHLIST?.trim()) throw new Error();
  let report = mode === "live" ? await buildReport(env.STOCK_WATCHLIST, sessionDate) : sampleReport();
  if (mode === "live" && env.APCA_API_KEY_ID && options.discovery) {
    const excluded = watchlistKeys(report);
    try {
      report.discovery = await discover(excluded, sessionDate);
    } catch {
      report.discovery = { rows: [], summary: "Market scan unavailable. Watchlist only." };
    }
  }
  if (sessionDate) {
    const title = morning ? "Pre-market · prior session " : "After close · ";
    report.text = title + sessionDate + " | " + report.text;
  }
  if (mode === "live") report = await annotate(report,env,sessionDate);
  if (report.ai) console.log(report.ai.provider ?
    "AI commentary received. Market sentiment "+(report.ai.market ? "included" : "absent")+
    ". Ticker commentary "+([...report.rows,...(report.discovery?.rows||[])].some(r=>r.ai) ? "included" : "absent") : report.ai.message);
  const { html, telegram } = render(report);
  if (report.ai?.rag) {
    const {evidenceCount,secCount,earningsCount}=report.ai;
    const links=[...report.rows,...(report.discovery?.rows||[])].flatMap(row=>row.ai?.sources||[]);
    console.log("RAG retrieved",evidenceCount-secCount,"news and",secCount,"SEC documents including",earningsCount,"earnings disclosures.");
    console.log("RAG citations",links.length,"including",links.filter(d=>d.type!=="News").length,"SEC links.");
  }
  const issued = new Date();
  const jobs = new Map();
  if (email) jobs.set("Email", sendEmail(cfg, telegram, html));
  if (telegramEnabled) jobs.set("Telegram", sendTelegram(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_CHAT_ID, render(report,true).telegram));
  const results = await Promise.allSettled(jobs.values());
  if (tracking && results.some(result => result.status === "fulfilled")) {
    try { await track(report,false,{},env,issued); }
    catch {
      console.log("Performance tracking failed. Check private storage and Alpaca access. Daily delivery ran independently.");
      process.exitCode = 1;
    }
  }
  results.forEach((result, index) => {
    const ok = result.status === "fulfilled";
    const name = [...jobs.keys()][index];
    console.log(name, ok ? "accepted" : "failed");
    if (!ok) {
      if (name === "Email") console.log(emailFailure(result.reason));
      process.exitCode = 1;
    }
  });
}

run(process.argv[2]).catch(error => {
  console.log(error instanceof SettingsError ? error.message : "Report failed. Check calendar credentials, watchlist JSON and market data access.");
  process.exitCode = 1;
});
