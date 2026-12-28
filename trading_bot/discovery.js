import { settings } from "./settings.js";
import { setTimeout as pause } from "node:timers/promises";
import { evaluateWatchItem } from "./recommend.js";
import { riskPlan } from "./insights.js";
import { easternDate } from "./market/calendar.js";

export const groups = ["Bullish stocks", "Bearish stocks", "Breakout watch", "Low-priced stocks", "ETFs"];
const defaults = settings();
const day = 86400000;
const base = "https://data.alpaca.markets";

// Match common share-class spellings without changing provider request symbols.
export function tickerKey(symbol) {
  return symbol.trim().toUpperCase().replaceAll("-", ".");
}

export function watchlistKeys({ rows, skipped }) {
  return new Set([...rows.map(row => row.symbol), ...skipped].map(tickerKey));
}

export function eligible(asset, excluded) {
  return asset.tradable && asset.status === "active" && !excluded.has(tickerKey(asset.symbol)) &&
    ["NYSE","NASDAQ","AMEX","ARCA","BATS","NYSEARCA","NYSEAMERICAN"].includes(asset.exchange) &&
    /^[A-Z][A-Z.\-]{0,9}$/.test(asset.symbol) &&
    !/\b(warrants?|rights|units|preferred|depositary shares each representing|exchange.traded notes?)\b/i.test(asset.name);
}

export function liquidity(bars, floor, cfg = defaults) {
  const last = bars.at(-1);
  if (bars.length < 50 || !(last.c > floor) ||
      !bars.every(b => [b.c,b.h,b.l,b.v].every(x => Number.isFinite(x) && x > 0))) return null;
  const prior = bars.slice(-21,-1);
  const average = prior.reduce((sum,b) => sum + b.v, 0) / 20;
  const relative = last.v / average;
  if (average <= cfg.average || relative <= cfg.relative || last.c * last.v < cfg.turnover) return null;
  return relative;
}

export function screeningReason(row, minReward = defaults.reward, cfg = defaults) {
  const d = row.technical;
  const long = row.stance === "GO LONG";
  if (!d) return "Indicators unavailable";
  if (row.stance === "WAIT") return "Neutral chart signal";
  if (!(riskPlan(row)?.reward >= minReward)) return "No valid 1:" + minReward + " risk/reward setup";
  if (long ? !(d.rsi14 > 50 && d.rsi14 <= cfg.rsiHigh && d.macd > d.signal && row.price > d.sma20)
           : !(d.rsi14 < 50 && d.rsi14 >= cfg.rsiLow && d.macd < d.signal && row.price < d.sma20)) return "RSI, MACD and trend do not all confirm";
  return null;
}

export function classify(row, bars, cfg = defaults) {
  if (screeningReason(row, cfg.reward, cfg)) return null;
  const long = row.stance === "GO LONG";
  if (row.kind === "etf") return groups[4];
  if (row.price <= cfg.lowPrice) return groups[3];
  const high = Math.max(...bars.slice(-21,-1).map(b => b.h));
  if (long && row.price >= (1 - cfg.breakout / 100) * high) return groups[2];
  return groups[long ? 0 : 1];
}

function client(env, request) {
  const key = env.APCA_API_KEY_ID?.trim();
  const secret = env.APCA_API_SECRET_KEY?.trim();
  if (!key || !secret) throw new Error("Credentials required");
  const broker = key.startsWith("PK") ? "https://paper-api.alpaca.markets" : "https://api.alpaca.markets";
  let next = 0;
  async function get(path, params, host = base) {
    for (let retry = 0; retry < 3; retry++) {
      await pause(Math.max(0, next - Date.now()));
      next = Date.now() + 360;
      const res = await request(host + path + "?" + new URLSearchParams(params), {
        headers: { "APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret },
        redirect: "error", signal: AbortSignal.timeout(20000),
      });
      if (res.ok) return res.json();
      if (res.status !== 429 && res.status < 500) throw new Error("HTTP " + res.status);
      await pause(3000 * (retry + 1));
    }
    throw new Error("Retry limit");
  }
  return { get, broker };
}

export async function discover(excluded, date, env = process.env, request = fetch) {
  const { get, broker } = client(env, request);
  const cfg = settings(env);
  const now = Date.now();
  const deadline = now + 9 * 60000;
  if (!date) {
    const sessions = await get("/v2/calendar", {
      start: easternDate(new Date(now - 14 * day)), end: easternDate(new Date(now)),
    }, broker);
    const hour = Number(new Intl.DateTimeFormat("en-US", {timeZone:"America/New_York",hour:"2-digit",hourCycle:"h23",minute:"2-digit"}).format(now).replace(":",""));
    date = sessions.filter(s => s.date < easternDate(new Date(now)) || hour >= 1630).at(-1)?.date;
    if (!date) throw new Error("Missing session");
  }
  const assets = (await get("/v2/assets", {status:"active", asset_class:"us_equity"}, broker))
    .filter(a => eligible(a, excluded));
  const params = {
    timeframe:"1Day", adjustment:"split", limit:"10000", sort:"asc", feed:"sip",
    start:new Date(Date.parse(date) - 100 * day).toISOString(),
    end:new Date(Math.min(Date.parse(date) + day - 1, now - 17 * 60000)).toISOString(),
  };
  const fetchBars = query => get("/v2/stocks/bars", query);
  try {
    await fetchBars({...params, symbols:"SPY"});
  } catch (err) {
    if (err.message !== "HTTP 403") throw err;
    params.feed = "iex";
  }
  let covered = 0, liquid = 0, failed = 0;
  const candidates = [];
  const screened = [];
  for (let i = 0; i < assets.length; i += 100) {
    if (Date.now() > deadline) { failed += assets.length - i; break; }
    const batch = assets.slice(i,i+100);
    const series = {};
    try {
      const query = {...params, symbols:batch.map(a => a.symbol).join(",")};
      do {
        const page = await fetchBars(query);
        for (const [sym, rows] of Object.entries(page.bars || {})) (series[sym] ??= []).push(...rows);
        query.page_token = page.next_page_token;
      } while (query.page_token);
    } catch { failed += batch.length; continue; }
    for (const asset of batch) {
      const bars = series[asset.symbol] || [];
      if (bars.at(-1)?.t.slice(0,10) !== date || bars.length < 50) continue;
      covered++;
      const relative = liquidity(bars, cfg.floor, cfg);
      if (!relative) continue;
      liquid++;
      const name = String(asset.name || "").trim();
      const product = /\b(ETF|ETP|ETN|Bitcoin|Ether|Ethereum|ProShares|Direxion)\b|exchange.traded|SPDR.*trust|Invesco QQQ|iShares.*trust/i.test(name);
      const kind = product ? "etf" : "stock";
      const type = product ? (/leveraged|inverse|ultra|\d[xX]\b/i.test(name) ? "Leveraged/inverse ETP" : "ETF/ETP") : "Equity";
      const item = {symbol:asset.symbol,kind};
      const chart = async () => ({ bars, price:bars.at(-1).c });
      const row = await evaluateWatchItem(item, undefined, chart, async () => []);
      const reason = screeningReason(row, cfg.reward, cfg);
      const result = { symbol:item.symbol, kind, relative, reason, name, type, price:row.price,
        change:100 * (row.price / bars.at(-2).c - 1), reward:riskPlan(row)?.reward,
        direction:row.stance === "GO LONG" ? "Bullish" : row.stance === "GO SHORT" ? "Bearish" : "Neutral",
        unusual:relative >= cfg.unusual,
        emerging: Boolean(reason) && !screeningReason(row, cfg.emerging, cfg) };
      screened.push(result);
      const group = classify(row,bars,cfg);
      if (group) candidates.push({result, group, item, chart, relative, strength:Math.abs(row.chartScore)});
    }
  }
  if (!covered) throw new Error("No coverage");
  const rows = [];
  let newsErrors = 0;
  const news = async symbols => {
    try {
      const data = await get("/v1beta1/news", {symbols, start:new Date(now - cfg.days*day).toISOString(), limit:10, sort:"desc"});
      return data.news.map(n => ({title:n.headline, description:n.summary, url:n.url, date:n.created_at}));
    } catch { newsErrors++; return []; }
  };
  for (const c of candidates) c.result.reason = "News check pending at scan cutoff";
  candidates.sort((a,b) => b.strength - a.strength || b.relative - a.relative);
  for (const candidate of candidates) {
    if (Date.now() > deadline) { newsErrors++; break; }
    const {group,item,chart,relative} = candidate;
    if (rows.filter(r => r.group === group).length >= cfg.limit) {
      candidate.result.reason = "Outside group top " + cfg.limit;
      continue;
    }
    const row = await evaluateWatchItem(item, undefined, chart, news);
    candidate.result.checked = true;
    candidate.result.news = row.news;
    if (row.stance === "WAIT" || row.tone === (row.stance === "GO LONG" ? "bearish" : "bullish")) {
      candidate.result.reason = "Conflicting news";
      continue;
    }
    candidate.result.reason = null;
    row.indicators += " · Volume " + relative.toFixed(2) + "× average";
    rows.push({...row, group, context:candidate.result});
  }
  // Cap extra news calls so a loose screen cannot consume the delivery window.
  const alerts = screened.filter(r => r.reason && r.unusual && !r.checked)
    .sort((a,b) => b.relative - a.relative).slice(0,10);
  for (const alert of alerts) {
    if (Date.now() > deadline) break;
    const stories = await news(alert.symbol);
    alert.news = stories[0]?.title?.slice(0,120);
    alert.newsUrl = stories[0]?.url;
  }
  const summary = params.feed.toUpperCase() + " · " + date + " · " + covered + "/" + assets.length +
    " with daily history · " + liquid + " passed liquidity · " + rows.length + " selections" +
    (failed ? " · incomplete batch coverage" : "") + (newsErrors ? " · incomplete news checks" : "");
  const watch = screened.filter(r => r.reason).sort((a,b) => b.relative - a.relative);
  return {rows, summary, date, watch, cfg};
}
