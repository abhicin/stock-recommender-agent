/**
 * TradingBot orchestrator (JS) — coordinates the ported signal, risk, and
 * execution modules. Designed to be used from the Express server as a
 * stateless (per-request) helper, with in-memory portfolio monitoring so the
 * dashboard can display daily P&L / drawdown between requests.
 */

import { defaultBotConfig } from "./config.js";
import { generateTechnicalSignal } from "./signals/technical.js";
import { generateNewsSignal } from "./signals/news.js";
import { calculatePositionShares } from "./risk/positionSizer.js";
import { PortfolioMonitor } from "./risk/portfolioMonitor.js";
import { SmartExecutor } from "./execution/smartExecutor.js";
import { resolveUniverse, normalizeSymbol } from "./universe.js";

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

/**
 * Fetch ~80 trading days of daily bars for each symbol in parallel batches.
 * Returns Map<symbol, bar[]>. Uses Alpaca's multi-bars v2 endpoint so we make
 * a single request per batch of symbols.
 */
async function fetchDailyBarsFor(
  alpaca,
  symbols,
  { lookbackDays = 120, batchSize = 100, feed = "iex", endDelayMinutes = 16 } = {},
) {
  const result = new Map();
  if (!alpaca || !symbols.length) return result;
  // Free-tier IEX feed requires `end` ≥ 15 min in the past — shift to be safe.
  const end = new Date(Date.now() - Math.max(0, endDelayMinutes) * 60 * 1000);
  const start = new Date(end.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    try {
      const bars = await alpaca.getMultiBarsV2(batch, {
        timeframe: "1Day",
        start: start.toISOString(),
        end: end.toISOString(),
        limit: 10000,
        adjustment: "raw",
        feed,
      });
      if (bars && typeof bars.forEach === "function") {
        bars.forEach((list, sym) => result.set(normalizeSymbol(sym), Array.isArray(list) ? list : []));
      }
    } catch {
      for (const s of batch) result.set(s, result.get(s) || []);
    }
  }
  return result;
}

function combineSignals({ technical, news, config, thresholdOverride = null }) {
  const t = Number(technical?.score) || 0;
  const n = Number(news?.score) || 0;
  const score = clamp(
    t * config.technicalSignalWeight + n * config.newsSignalWeight,
    -1,
    1,
  );
  // `threshold` is the minimum |score| for a BUY/SELL call. Callers can override
  // it per-request (e.g. dashboard slider). A second, higher tier escalates the
  // call to STRONG_BUY / STRONG_SELL so operators can see conviction at a glance.
  const threshold = Number.isFinite(thresholdOverride)
    ? Math.max(0, Math.min(1, Number(thresholdOverride)))
    : config.signalThreshold;
  const strongThreshold = Math.min(1, Math.max(threshold * 2, threshold + 0.15));

  let action = "HOLD";            // legacy 3-tier, still drives order placement
  let actionDetailed = "HOLD";    // 5-tier UI label
  if (score >= strongThreshold) { action = "BUY"; actionDetailed = "STRONG_BUY"; }
  else if (score > threshold)   { action = "BUY"; actionDetailed = "BUY"; }
  else if (score <= -strongThreshold) { action = "SELL"; actionDetailed = "STRONG_SELL"; }
  else if (score < -threshold)        { action = "SELL"; actionDetailed = "SELL"; }

  const confidence = clamp(Math.abs(score) / Math.max(strongThreshold, 1e-6), 0, 1);
  return { action, actionDetailed, score, threshold, strongThreshold, confidence };
}

export class TradingBot {
  constructor({ alpaca, readWatchlist, config = null } = {}) {
    this.alpaca = alpaca;
    this.readWatchlist = readWatchlist;
    this.config = config || defaultBotConfig();
    this.portfolioMonitor = new PortfolioMonitor(this.config);
    this.executor = new SmartExecutor(alpaca, this.config);
  }

  /** Expose computed config so API callers can see what's in effect. */
  getConfig() {
    return { ...this.config };
  }

  async getUniverse(mode = "active", opts = {}) {
    return resolveUniverse(
      { alpaca: this.alpaca, readWatchlist: this.readWatchlist },
      mode,
      {
        feed: this.config.dataFeed,
        endDelayMinutes: this.config.dataEndDelayMinutes,
        ...opts,
      },
    );
  }

  async evaluateSymbol(symbol, { includeNews = true, threshold = null } = {}) {
    const sym = normalizeSymbol(symbol);
    if (!sym) return { symbol: sym, action: "HOLD", actionDetailed: "HOLD", score: 0, error: "invalid symbol" };
    const barsMap = await fetchDailyBarsFor(this.alpaca, [sym], {
      feed: this.config.dataFeed,
      endDelayMinutes: this.config.dataEndDelayMinutes,
    });
    const bars = barsMap.get(sym) || [];
    const technical = generateTechnicalSignal(bars, sym);
    const news = includeNews
      ? await generateNewsSignal(this.alpaca, sym)
      : { score: 0, reasoning: "news skipped", details: {} };
    const combined = combineSignals({ technical, news, config: this.config, thresholdOverride: threshold });
    const last = bars.length ? Number(bars[bars.length - 1]?.ClosePrice ?? bars[bars.length - 1]?.c ?? 0) : null;
    return {
      symbol: sym,
      action: combined.action,
      actionDetailed: combined.actionDetailed,
      score: combined.score,
      confidence: combined.confidence,
      threshold: combined.threshold,
      strongThreshold: combined.strongThreshold,
      price: last,
      barsConsidered: bars.length,
      technical,
      news,
    };
  }

  /**
   * Evaluate many symbols concurrently with bounded concurrency. News is
   * optional (off by default for big universes because it's 1 HTTP call per
   * symbol) so operators can scan thousands of names without melting the API.
   */
  async evaluateUniverse(
    symbols,
    { includeNews = false, concurrency = 8, minScore = 0, threshold = null } = {},
  ) {
    const syms = Array.from(new Set((symbols || []).map(normalizeSymbol).filter(Boolean)));
    if (!syms.length) return [];

    const barsMap = await fetchDailyBarsFor(this.alpaca, syms, {
      feed: this.config.dataFeed,
      endDelayMinutes: this.config.dataEndDelayMinutes,
    });
    const tasks = syms.map((sym) => async () => {
      const bars = barsMap.get(sym) || [];
      const technical = generateTechnicalSignal(bars, sym);
      let news = { score: 0, reasoning: "news skipped", details: {} };
      if (includeNews) {
        news = await generateNewsSignal(this.alpaca, sym);
      }
      const combined = combineSignals({ technical, news, config: this.config, thresholdOverride: threshold });
      const last = bars.length ? Number(bars[bars.length - 1]?.ClosePrice ?? bars[bars.length - 1]?.c ?? 0) : null;
      return {
        symbol: sym,
        action: combined.action,
        actionDetailed: combined.actionDetailed,
        score: combined.score,
        confidence: combined.confidence,
        threshold: combined.threshold,
        strongThreshold: combined.strongThreshold,
        price: last,
        barsConsidered: bars.length,
        technical,
        news: includeNews ? news : undefined,
      };
    });

    const results = [];
    let cursor = 0;
    async function worker() {
      while (cursor < tasks.length) {
        const idx = cursor++;
        try {
          const r = await tasks[idx]();
          if (!minScore || Math.abs(r.score) >= minScore) results.push(r);
        } catch {
          /* skip individual failures */
        }
      }
    }
    const workers = new Array(Math.max(1, Math.min(concurrency, 32)))
      .fill(0)
      .map(() => worker());
    await Promise.all(workers);
    results.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
    return results;
  }

  async getRiskStatus() {
    if (!this.alpaca) {
      return { configured: false, message: "Alpaca not configured" };
    }
    try {
      const account = await this.alpaca.getAccount();
      const pv = Number(account?.portfolio_value ?? account?.equity ?? 0);
      const ug = Number(account?.unrealized_pl ?? account?.unrealized_gain ?? 0);
      const status = this.portfolioMonitor.getStatus({ portfolioValue: pv, unrealizedGain: ug });
      return { configured: true, ...status };
    } catch (err) {
      return {
        configured: true,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async sizeAndPlace({ signal, dryRun = false }) {
    if (!this.alpaca) throw new Error("Alpaca not configured");
    const action = String(signal?.action || "HOLD").toUpperCase();
    if (action !== "BUY" && action !== "SELL") {
      return { skipped: true, reason: `action=${action}` };
    }
    const symbol = normalizeSymbol(signal.symbol);
    const price = Number(signal.price || 0);
    if (!symbol || !(price > 0)) {
      return { skipped: true, reason: "invalid symbol/price" };
    }
    const account = await this.alpaca.getAccount();
    const portfolioValue = Number(account?.portfolio_value ?? account?.equity ?? 0);
    const cash = Number(account?.cash ?? 0);
    const qty = calculatePositionShares({
      config: this.config,
      symbol,
      action,
      currentPrice: price,
      portfolioValue,
      cashAvailable: cash,
      volatility: signal?.technical?.details?.annual_volatility,
    });
    if (qty <= 0) {
      return { skipped: true, reason: "qty=0 after sizing", portfolioValue, cash };
    }
    const plan = this.executor.determineOrderType({
      side: action,
      qty,
      currentPrice: price,
    });
    if (dryRun) {
      return { dryRun: true, symbol, action, qty, price, plan };
    }
    const order = await this.executor.placeOrder({
      symbol,
      qty,
      side: action,
      orderType: plan.orderType,
      limitPrice: plan.limitPrice,
      timeInForce: plan.timeInForce || "day",
    });
    this.portfolioMonitor.recordTrade();
    return { placed: true, symbol, action, qty, plan, order };
  }
}

export { fetchDailyBarsFor };
