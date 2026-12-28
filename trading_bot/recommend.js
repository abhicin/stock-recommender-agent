import { legend, explain, price as formatPrice } from "./insights.js";
/**
 * Watchlist recommendations in two lists: ETF and Stocks.
 * Each line is only for a ticker already on data/stock_watchlist.json.
 * Chart direction comes from the existing RSI / MACD / mean-reversion score.
 * Headlines come from Yahoo Finance and shift that score.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultBotConfig } from "./config.js";
import { generateTechnicalSignal } from "./signals/technical.js";
import { keywordSentiment } from "./signals/news.js";
import { chartLevels, entryTargets } from "./signals/levels.js";
import { chartProvider } from "./market/alpaca.js";
import { fetchYahooHeadlines } from "./market/yahoo.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const watchlistPath = path.join(root, "data", "stock_watchlist.json");
const outputPath = path.join(root, "data", "latest_recommendations.txt");

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

function avg(nums) {
  const clean = nums.filter((n) => Number.isFinite(n));
  if (!clean.length) return 0;
  return clean.reduce((a, b) => a + b, 0) / clean.length;
}

export const chartThreshold = 0.15;
export function stanceFromScore(score, threshold = chartThreshold) {
  if (score >= threshold) return "GO LONG";
  if (score <= -threshold) return "GO SHORT";
  return "WAIT";
}

export function classifyKind({ itemKind, quoteType, instrumentType }) {
  const explicit = String(itemKind || "").toLowerCase();
  if (explicit === "etf" || explicit === "stock") return explicit;
  const q = String(quoteType || "").toUpperCase();
  const i = String(instrumentType || "").toUpperCase();
  if (q === "ETF" || i === "ETF") return "etf";
  return "stock";
}

function newsBlurb(headlines, score) {
  if (!headlines.length) return "News: no recent headlines.";
  const tone = score > 0.15 ? "bullish" : score < -0.15 ? "bearish" : "mixed";
  const raw = String(headlines[0].title || headlines[0]);
  const title = raw.length > 90 ? `${raw.slice(0, 87)}...` : raw;
  return `News: ${tone} (${score.toFixed(2)}) — ${title}`;
}

export function formatLine(row) {
  const { header, why, levels } = explain(row);
  return "- " + header + " · " + levels + ". Chart: " + why + " " + row.chart + " " + row.indicators + " " + row.news;
}

export function formatReport(rows, generatedAt = new Date()) {
  const etf = rows.filter((r) => r.kind === "etf");
  const stocks = rows.filter((r) => r.kind !== "etf");
  const section = (title, list) => {
    if (!list.length) return `${title}\n- none on your list`;
    return `${title}\n${list.map(formatLine).join("\n")}`;
  };
  const stamp = generatedAt.toISOString();
  return [
    `Recommendations ${stamp}`,
    "Prices are daily-chart levels for tickers on your list. Not an order.",
    "",
    section("ETF", etf),
    "",
    section("Stocks", stocks),
    "", "Signal guide", ...legend,
    "",
  ].join("\n");
}

async function readWatchlist(privateList) {
  const raw = privateList ?? await fs.readFile(watchlistPath, "utf8");
  const parsed = JSON.parse(raw);
  const items = Array.isArray(parsed) ? parsed : parsed.items || [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const symbol = String(item?.symbol || "").trim().toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push({ symbol, kind: item?.kind || "" });
  }
  return out;
}

async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  const n = Math.max(1, Math.min(limit, items.length || 1));
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

export async function evaluateWatchItem(item, config = defaultBotConfig(), getChart = chartProvider(), getNews = fetchYahooHeadlines) {
  const symbol = item.symbol;
  let chart;
  let headlines = [];
  try {
    chart = await getChart(symbol);
  } catch (err) {
    return {
      symbol,
      kind: classifyKind({ itemKind: item.kind }),
      error: err instanceof Error ? err.message : String(err),
    };
  }
  try {
    headlines = await getNews(symbol);
  } catch {
    headlines = [];
  }

  const kind = classifyKind({
    itemKind: item.kind,
    instrumentType: chart.instrumentType,
  });
  const technical = generateTechnicalSignal(chart.bars, symbol);
  const newsScore = headlines.length
    ? clamp(
      avg(headlines.map((h) => keywordSentiment(`${h.title}. ${h.description || ""}`))),
      -1,
      1,
    )
    : 0;
  const score = headlines.length
    ? clamp(
      technical.score * config.technicalSignalWeight + newsScore * config.newsSignalWeight,
      -1,
      1,
    )
    : technical.score;
  // Chart sets the direction. A conflicting headline can only downgrade a call
  // to WAIT. News does not flip GO LONG into GO SHORT or the reverse.
  const chartStance = stanceFromScore(technical.score);
  let stance = chartStance;
  const newsConflicts = headlines.length
    && chartStance !== "WAIT"
    && Math.abs(newsScore) >= 0.3
    && Math.sign(newsScore) === -Math.sign(technical.score);
  if (newsConflicts) stance = "WAIT";
  const levels = chartLevels(chart.bars);
  const price = chart.price || levels?.price;
  if (!levels || !(price > 0)) {
    return { symbol, kind, error: "chart had no usable bars" };
  }
  const d = technical.details;
  if (![d.rsi14, d.macd, d.signal, d.sma20, d.sma50].every(Number.isFinite)) {
    return { symbol, kind, error: "insufficient technical history" };
  }
  const targets = entryTargets({ stance, ...levels, price });
  return {
    symbol,
    kind,
    stance,
    score,
    ...levels, price,
    conflict: Boolean(newsConflicts),
    chartScore: technical.score,
    technical: d,
    tone: headlines.length ? (newsScore > 0.15 ? "bullish" : newsScore < -0.15 ? "bearish" : "mixed") : "unavailable",
    indicators: "RSI(14) " + d.rsi14.toFixed(1) + " · MACD " + d.macd.toFixed(3) +
      " vs signal " + d.signal.toFixed(3) + " · SMA20 $" + formatPrice(d.sma20) +
      " · SMA50 $" + formatPrice(d.sma50),
    buyAt: targets.buyAt,
    sellAt: targets.sellAt,
    chart: `${technical.reasoning || "Mixed signals"} (net ${technical.score.toFixed(2)})`,
    news: newsBlurb(headlines, newsScore),
    stories: headlines,
  };
}

function errorLine(row) {
  return `- ${row.symbol} — no chart. ${row.error || "unknown error"}`;
}

export async function buildReport(privateList, sessionDate) {
  const items = await readWatchlist(privateList);
  const config = defaultBotConfig();
  const provider = chartProvider();
  const getChart = async symbol => {
    const chart = await provider(symbol);
    if (!sessionDate) return chart;
    const bars = chart.bars.filter(b => b.t.slice(0, 10) <= sessionDate);
    if (bars.at(-1)?.t.slice(0, 10) !== sessionDate) {
      throw new Error("Missing current session bar");
    }
    return { ...chart, bars, price: bars.at(-1).c };
  };
  const evaluated = await mapPool(items, 4, (item) => evaluateWatchItem(item, config, getChart));
  const ok = evaluated.filter((r) => !r.error && r.buyAt != null);
  const bad = evaluated.filter((r) => r.error || r.buyAt == null);
  ok.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  const generatedAt = new Date();
  let text = formatReport(ok, generatedAt);
  if (bad.length) {
    text += `\nCould not price\n${bad.map(errorLine).join("\n")}\n`;
  }
  if (!ok.length) throw new Error("No priced symbols. Check the watchlist and data access.\n" + bad.map(errorLine).join("\n"));
  return { rows: ok, skipped: bad.map(row => row.symbol), text };
}

export async function buildRecommendations() {
  const { text } = await buildReport();
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, text, "utf8");
  return text;
}
