import { fetchYahooChart } from "./yahoo.js";

export function chartProvider(env = process.env, request = fetch) {
  const key = env.APCA_API_KEY_ID?.trim();
  const secret = env.APCA_API_SECRET_KEY?.trim();
  if (!key && !secret) return fetchYahooChart;
  if (!key || !secret) throw new Error("Set both APCA_API_KEY_ID and APCA_API_SECRET_KEY in .env");

  return async symbol => {
    const url = new URL("https://data.alpaca.markets/v2/stocks/bars");
    url.search = new URLSearchParams({
      symbols: symbol, timeframe: "1Day", feed: "iex", adjustment: "split",
      start: new Date(Date.now() - 180 * 86400000).toISOString(),
      sort: "desc", limit: "100",
    });
    const response = await request(url, {
      headers: { "APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret },
      redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Alpaca IEX request failed (HTTP " + response.status + ")");
    const rows = (await response.json()).bars?.[symbol];
    if (!Array.isArray(rows) || rows.length < 50 ||
        !rows.every(b => [b?.c, b?.l, b?.h].every(v => Number.isFinite(v) && v > 0))) {
      throw new Error("Alpaca requires at least 50 usable daily bars for this report");
    }
    return { bars: rows.reverse(), price: rows.at(-1).c };
  };
}
