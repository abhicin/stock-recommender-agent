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

// Independent of the directional signal. Extra volume above 5x or reward above 4R
// cannot drown out the remaining factors. Unknown news receives neutral credit.
export function priority(r) {
  const side = r.direction==="Bullish" ? 1 : r.direction==="Bearish" ? -1 : 0;
  const news = r.tone==="bullish" ? 1 : r.tone==="bearish" ? -1 : 0;
  const d=r.technical;
  const confirmations = d ? [d.rsi14-50,d.macd-d.signal,r.price-d.sma20].filter(n=>side*n>0).length : 0;
  return 30*Math.min(1,Math.abs(r.chartScore||0)) + 25*Math.min(1,(r.reward||0)/4) +
    20*Math.min(1,(r.relative||0)/5) + 5*confirmations + 5*(1+side*news);
}

function compare(a,b) {
  return priority(b)-priority(a) || b.relative-a.relative || a.symbol.localeCompare(b.symbol);
}

export function shortlist(items,limits={stock:3,etf:3},seen=new Set()) {
  const counts={stock:0,etf:0};
  return [...items].sort((a,b)=>compare(a.context||a,b.context||b)).filter(item=>{
    const key=tickerKey(item.symbol);
    const kind=item.kind || (/ETF|ETP/.test(item.type)?"etf":"stock");
    if (seen.has(key) || counts[kind]>=limits[kind]) return false;
    counts[kind]++;
    seen.add(key);
    return true;
  });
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
        technical:row.technical, chartScore:row.chartScore,
        breakout:row.stance==="GO LONG" && row.price >= (1-cfg.breakout/100)*Math.max(...bars.slice(-21,-1).map(b=>b.h)),
        change:100 * (row.price / bars.at(-2).c - 1), reward:riskPlan(row)?.reward,
        direction:row.stance === "GO LONG" ? "Bullish" : row.stance === "GO SHORT" ? "Bearish" : "Neutral",
        unusual:relative >= cfg.unusual,
        emerging: Boolean(reason) && !screeningReason(row, cfg.emerging, cfg) };

      const group = classify(row,bars,cfg);
      candidates.push({result, group, item, chart, relative});
    }
  }
  if (!covered) throw new Error("No coverage");
  const qualified = [];
  let newsErrors = 0;
  const news = async symbols => {
    try {
      const data = await get("/v1beta1/news", {symbols, start:new Date(now - cfg.days*day).toISOString(), limit:10, sort:"desc"});
      return data.news.map(n => ({title:n.headline, description:n.summary, url:n.url, date:n.created_at}));
    } catch { newsErrors++; return []; }
  };
  candidates.sort((a,b)=>compare(a.result,b.result));
  // Check the strongest setups first. Once a pool is full, news can add at
  // most five points to an unchecked candidate, so skip requests below that bound.
  for (const strong of [true,false]) {
    for (const {result,group,item,chart,relative} of candidates) {
      if (Boolean(group)!==strong) continue;
      const pool=strong ? qualified.map(r=>r.context) : screened;
      const limit=(strong ? cfg.strong : cfg.potential)[item.kind];
      const leaders=pool.filter(r=>r.kind===item.kind).sort(compare);
      if (leaders.length>=limit) {
        const best={...result,tone:result.direction.toLowerCase()};
        if (compare(best,leaders[limit-1])>=0) continue;
      }
      if (Date.now()>deadline) { newsErrors++; break; }
      const row=await evaluateWatchItem(item,undefined,chart,news);
      result.newsUrl=row.stories?.[0]?.url;
      result.tone=row.tone;
      const conflict=row.conflict || (result.direction==="Bullish" && row.tone==="bearish") ||
        (result.direction==="Bearish" && row.tone==="bullish");
      if (conflict) {
        result.reason="Conflicting news";
        result.emerging=false;
      }
      if (!strong || conflict) {
        screened.push(result);
        continue;
      }
      row.indicators += " · Volume " + relative.toFixed(2) + "× average";
      qualified.push({...row,group,context:result});
    }
  }
  const seen=new Set(excluded);
  const rows=shortlist(qualified,cfg.strong,seen);
  const watch=shortlist(screened,cfg.potential,seen);
  const summary = params.feed.toUpperCase() + " · " + date + " · " + covered + "/" + assets.length +
    " with daily history · " + liquid + " passed liquidity · " + rows.length + " strong · " + watch.length + " potential" +
    (failed ? " · incomplete batch coverage" : "") + (newsErrors ? " · incomplete news checks" : "");
  return {rows, summary, date, watch, cfg};
}
