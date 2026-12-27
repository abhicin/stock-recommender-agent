export { annotate } from "./trading_bot/ai.js";
import { buildReport } from "./trading_bot/recommend.js";
import { discover, tickerKey } from "./trading_bot/discovery.js";
export { render, sampleReport } from "./trading_bot/manualReport.js";
export { generateTechnicalSignal } from "./trading_bot/signals/technical.js";

export function watchItems(list) {
  if (!Array.isArray(list)) throw new TypeError("Expected an array of tickers");
  const unique = new Map();
  for (const value of list) {
    const item = typeof value === "string" ? { symbol:value } : value;
    const symbol = String(item?.symbol ?? "").trim().toUpperCase();
    const kind = item?.kind ?? "stock";
    if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol) || !["stock","etf"].includes(kind))
      throw new TypeError("Invalid watchlist item");
    unique.set(tickerKey(symbol), { symbol, kind });
  }
  return [...unique.values()];
}

export async function recommend(list) {
  const items = watchItems(list);
  if (!items.length) throw new TypeError("Watchlist is empty");
  return buildReport(JSON.stringify(items));
}

export async function scan(exclude = []) {
  return discover(new Set(watchItems(exclude).map(item => tickerKey(item.symbol))));
}
