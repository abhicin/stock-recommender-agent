#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { annotate, recommend, render, sampleReport, scan, watchItems } from "../index.js";
import { notifyConfig, emailReady, sendEmail, emailFailure } from "../trading_bot/notify.js";
import { sendTelegram } from "../trading_bot/manualReport.js";
import { settings, SettingsError } from "../trading_bot/settings.js";

const file = join(homedir(), ".stock-agent", "config.json");
const [command = "help", ...args] = process.argv.slice(2);
const usage = `Stock Recommender Agent
  stock-agent init                  Create private settings
  stock-agent config                Show settings file location
  stock-agent preview               Show a fictional report offline
  stock-agent recommend [AAPL SPY]  Print watchlist analysis
  stock-agent scan                  Print market discoveries (Alpaca)
  stock-agent test-email            Send one fictional email
  stock-agent test-telegram         Send one fictional Telegram report
  stock-agent --version             Show installed version
Reports are informational. No trades or recurring jobs are created.`;

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function init() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return fail("Run init in an interactive terminal.");
  let hidden = false;
  const output = new Writable({ write(data, _, done) {
    if (!hidden) process.stdout.write(data);
    done();
  }});
  const rl = createInterface({ input:process.stdin, output, terminal:true, historySize:0 });
  rl.on("SIGINT", () => { rl.close(); process.exit(130); });
  async function ask(label, secret = false) {
    process.stdout.write(label + " ");
    hidden = secret;
    try { return (await rl.question("")).trim(); }
    finally { hidden = false; if (secret) process.stdout.write("\n"); }
  }
  const config = {};
  try {
    console.log("Optional fields can be left blank. Secrets are hidden during entry and stored locally as plaintext.");
    const stocks = await ask("Stock symbols, comma separated [AAPL]:");
    const funds = await ask("ETF symbols, comma separated [SPY]:");
    const items = (text,kind) => text.split(",").map(symbol => ({symbol,kind}));
    config.STOCK_WATCHLIST = watchItems([...items(stocks || "AAPL","stock"),...items(funds || "SPY","etf")]);
    config.APCA_API_KEY_ID = await ask("Alpaca key ID (optional):",true);
    if (config.APCA_API_KEY_ID) {
      config.APCA_API_SECRET_KEY = await ask("Alpaca secret:",true);
      if (!config.APCA_API_SECRET_KEY) return fail("Both Alpaca credentials are required.");
    }
    config.SMTP_USER = await ask("Gmail sender (optional):");
    if (config.SMTP_USER) {
      config.SMTP_PASS = await ask("Gmail app password:",true);
      config.NOTIFY_EMAIL_TO = await ask("Recipient [same as sender]:") || config.SMTP_USER;
      if (!config.SMTP_PASS) return fail("Missing app password.");
    }
    config.TELEGRAM_BOT_TOKEN = await ask("Telegram bot token (optional):",true);
    if (config.TELEGRAM_BOT_TOKEN) {
      config.TELEGRAM_CHAT_ID = await ask("Telegram chat ID:",true);
      if (!config.TELEGRAM_CHAT_ID) return fail("Missing chat ID.");
    }
  } finally { rl.close(); }
  await mkdir(join(homedir(), ".stock-agent"), {recursive:true,mode:0o700});
  await writeFile(file,JSON.stringify(config,null,2)+"\n",{flag:"wx",mode:0o600});
  console.log("Saved",file);
}

async function main() {
  if (["help","--help","-h"].includes(command)) return console.log(usage);
  if (["--version","-v"].includes(command)) return console.log(JSON.parse(await readFile(new URL("../package.json",import.meta.url))).version);
  if (command === "config") return console.log(file);
  if (command === "preview") return console.log(render(sampleReport()).telegram);
  if (!["init","scan","recommend","test-email","test-telegram"].includes(command) ||
      (args.length && command !== "recommend")) return fail(usage);
  let local = {};
  try {
    const raw = await readFile(file,"utf8");
    if (command === "init") return fail("Configuration already exists. Edit " + file);
    local = JSON.parse(raw);
  } catch (error) {
    if (error.code !== "ENOENT") return fail("Cannot read settings. Check " + file);
  }
  if (command === "init") return init();
  const defaults = {};
  settings({}, defaults);
  const allowed = new Set([...Object.keys(defaults),
    "ENABLE_RAG", "RAG_ENABLE_NEWS", "RAG_ENABLE_SEC_FILINGS", "RAG_ENABLE_EARNINGS", "RAG_NEWS_LOOKBACK_DAYS", "RAG_MAX_DOCUMENTS", "RAG_INCLUDE_CITATIONS",
    "ENABLE_AI_ANALYSIS", "AI_PROVIDER", "AI_MODEL", "AI_MAX_TICKERS", "WATCHLIST_MIN_RISK_REWARD", "AI_CONFLICT_POLICY", "AI_NEWS_ANALYSIS", "AI_RISK_ANALYSIS", "AI_MARKET_SENTIMENT",
    "APCA_API_KEY_ID", "APCA_API_SECRET_KEY",
    "SMTP_USER", "SMTP_PASS", "SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "NOTIFY_EMAIL_TO",
    "NOTIFY_EMAIL_FROM", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "ALPACA_DATA_FEED"]);
  for (const [key,value] of Object.entries(local)) {
    if (allowed.has(key) && typeof value !== "object")
      process.env[key] ??= String(value);
  }
  const env = process.env;
  if (command === "test-email") {
    const cfg = notifyConfig({...env,SMTP_HOST:env.SMTP_HOST || "smtp.gmail.com"});
    if (!emailReady(cfg)) return fail("Set SMTP_USER, SMTP_PASS and NOTIFY_EMAIL_TO.");
    const sample = sampleReport();
    try { await sendEmail(cfg,sample.text,render(sample).html); }
    catch (error) { return fail(emailFailure(error)); }
    return console.log("Sample accepted by email provider.");
  }
  if (command === "test-telegram") {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return fail("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.");
    await sendTelegram(env.TELEGRAM_BOT_TOKEN,env.TELEGRAM_CHAT_ID,render(sampleReport(),true).telegram);
    return console.log("Sample accepted by Telegram.");
  }
  const list = args.length ? args : env.STOCK_WATCHLIST ? JSON.parse(env.STOCK_WATCHLIST) : local.STOCK_WATCHLIST || [];
  if (command === "recommend") {
    if (!list.length) return fail("Run stock-agent init or supply symbols, e.g. stock-agent recommend AAPL.");
    const result = await annotate(await recommend(list),env);
    return console.log(result.ai ? render(result).telegram : result.text);
  }
  settings(env);
  if (!env.APCA_API_KEY_ID || !env.APCA_API_SECRET_KEY) return fail("Scan requires both Alpaca credentials.");
  const discovery = await scan(list);
  console.log(render(await annotate({rows:[], skipped:[], text:"US market scan", discovery},env)).telegram);
}

main().catch(error => fail(error instanceof SettingsError ? error.message :
  "Command failed. Check configuration, symbols, credentials and provider access."));
