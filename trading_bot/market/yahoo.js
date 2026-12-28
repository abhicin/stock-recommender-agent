/**
 * Yahoo Finance chart + headline fetch.
 * Chart bars are the same OHLC series a daily chart draws. Seeking Alpha has
 * no public quote API, so headlines come from Yahoo's search endpoint.
 */

import axios from "axios";

const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36";

async function getJson(pathAndQuery) {
  let lastErr;
  for (const host of HOSTS) {
    try {
      const res = await axios.get(`https://${host}${pathAndQuery}`, {
        timeout: 15000,
        headers: { "User-Agent": UA, Accept: "application/json" },
      });
      return res.data;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

function finite(n) {
  const x = Number(n);
  return Number.isFinite(x) ? x : null;
}

export async function fetchYahooChart(symbol, { range = "6mo", interval = "1d" } = {}) {
  const sym = encodeURIComponent(symbol);
  const data = await getJson(
    `/v8/finance/chart/${sym}?interval=${interval}&range=${range}&includePrePost=false`,
  );
  const result = data?.chart?.result?.[0];
  if (!result) {
    const msg = data?.chart?.error?.description || "no chart";
    throw new Error(msg);
  }
  const meta = result.meta || {};
  const quote = result.indicators?.quote?.[0] || {};
  const ts = result.timestamp || [];
  const bars = [];
  for (let i = 0; i < ts.length; i++) {
    const c = finite(quote.close?.[i]);
    const h = finite(quote.high?.[i]);
    const l = finite(quote.low?.[i]);
    const o = finite(quote.open?.[i]);
    if (c == null || h == null || l == null || o == null) continue;
    bars.push({ t: ts[i], o, h, l, c, v: finite(quote.volume?.[i]) || 0 });
  }
  const instrument = String(meta.instrumentType || "").toUpperCase();
  return {
    symbol,
    instrumentType: instrument,
    price: finite(meta.regularMarketPrice) || bars.at(-1)?.c || null,
    bars,
  };
}

function decodeXml(text) {
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Headlines tied to this symbol. Yahoo's search feed mixes in unrelated stories. */
export async function fetchYahooHeadlines(symbol, { limit = 3 } = {}) {
  const sym = encodeURIComponent(symbol);
  const url = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${sym}&region=US&lang=en-US`;
  const res = await axios.get(url, {
    timeout: 15000,
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml" },
    responseType: "text",
  });
  const xml = String(res.data || "");
  const items = xml.split("<item>").slice(1);
  const news = [];
  for (const item of items) {
    const title = decodeXml((item.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
    const description = decodeXml((item.match(/<description>([\s\S]*?)<\/description>/) || [])[1]);
    if (!title) continue;
    const url = decodeXml((item.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]);
    const date = decodeXml((item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1]);
    news.push({ title, description, url, date });
    if (news.length >= limit) break;
  }
  return news;
}
