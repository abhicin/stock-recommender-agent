/**
 * Ticker universe manager — JS port of ticker_universe.py, adapted for the
 * stock-recommender-agent dashboard. Resolves the set of symbols the bot should consider
 * for a given run. Modes:
 *
 *   - `watchlist` : current contents of data/stock_watchlist.json
 *   - `positions`: symbols the Alpaca account currently holds
 *   - `active`   : union of watchlist + open positions ("active ones")
 *   - `preset`   : a named PRESETS bucket (e.g. TECH_MEGA_CAP)
 *   - `all`      : every tradable US-equity asset on Alpaca (thousands)
 *   - `scan`     : `all` trimmed to the top N most active, ranked by
 *                  recent dollar volume from Alpaca daily bars
 *
 * The `active` mode is what the dashboard uses by default; `all` is provided
 * so the bot can scan the whole market when the operator asks for it.
 */

import { getPreset } from "./presets.js";

export const UNIVERSE_MODES = ["watchlist", "positions", "active", "preset", "all", "scan"];

function normalizeSymbol(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
}

async function fetchAllTradableEquities(alpaca) {
  const assets = await alpaca.getAssets({ status: "active" });
  const list = Array.isArray(assets) ? assets : [];
  const seen = new Set();
  const out = [];
  for (const a of list) {
    if (!a) continue;
    if (a.class && a.class !== "us_equity") continue;
    if (a.tradable === false) continue;
    const sym = normalizeSymbol(a.symbol);
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
  }
  return out;
}

async function fetchPositionSymbols(alpaca) {
  try {
    const positions = await alpaca.getPositions();
    return (positions || [])
      .map((p) => normalizeSymbol(p.symbol))
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function rankByDollarVolume(alpaca, symbols, topN, { feed = "iex", endDelayMinutes = 16 } = {}) {
  // Use previous day's bar to rank roughly by $ volume (close * volume).
  // For stability we fetch in small batches and fall back to the input order
  // whenever the data call fails.
  const uniq = Array.from(new Set(symbols.map(normalizeSymbol).filter(Boolean)));
  if (!uniq.length) return [];
  const batchSize = 200;
  const end = new Date(Date.now() - Math.max(0, endDelayMinutes) * 60 * 1000);
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  const scores = new Map();
  for (let i = 0; i < uniq.length; i += batchSize) {
    const batch = uniq.slice(i, i + batchSize);
    try {
      const bars = await alpaca.getMultiBarsV2(batch, {
        timeframe: "1Day",
        start: start.toISOString(),
        end: end.toISOString(),
        limit: 5,
        adjustment: "raw",
        feed,
      });
      // getMultiBarsV2 returns Map<string, AlpacaBar[]>
      if (bars && typeof bars.forEach === "function") {
        bars.forEach((list, sym) => {
          if (!Array.isArray(list) || !list.length) return;
          const latest = list[list.length - 1];
          const close = Number(latest?.ClosePrice ?? latest?.c ?? 0);
          const vol = Number(latest?.Volume ?? latest?.v ?? 0);
          if (close > 0 && vol > 0) {
            scores.set(normalizeSymbol(sym), close * vol);
          }
        });
      }
    } catch {
      /* best-effort ranking; skip batch errors */
    }
  }
  if (!scores.size) return uniq.slice(0, topN);
  return Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map((entry) => entry[0]);
}

/**
 * Resolve the universe for a given mode.
 *
 * @param {object} ctx - execution context
 * @param {object} ctx.alpaca - Alpaca SDK client (may be null if unconfigured)
 * @param {Function} ctx.readWatchlist - async () => watchlist items
 * @param {string} mode - one of UNIVERSE_MODES
 * @param {object} [opts]
 * @param {string} [opts.preset] - preset name when mode === 'preset'
 * @param {number} [opts.topN=100] - size cap for `scan` mode
 * @param {number} [opts.maxSymbols] - hard cap (safety for `all`)
 */
export async function resolveUniverse({ alpaca, readWatchlist }, mode, opts = {}) {
  const topN = Math.min(1000, Math.max(1, Number(opts.topN) || 100));
  const maxSymbols = Math.min(10_000, Math.max(1, Number(opts.maxSymbols) || 1000));
  const m = String(mode || "active").toLowerCase();

  if (m === "watchlist") {
    const items = (await readWatchlist?.()) || [];
    const symbols = items.map((i) => normalizeSymbol(i.symbol)).filter(Boolean);
    return { mode: m, symbols, source: "data/stock_watchlist.json" };
  }

  if (m === "positions") {
    if (!alpaca) return { mode: m, symbols: [], source: "alpaca:positions", configured: false };
    const symbols = await fetchPositionSymbols(alpaca);
    return { mode: m, symbols, source: "alpaca:positions", configured: true };
  }

  if (m === "active") {
    const items = (await readWatchlist?.()) || [];
    const fromWatch = items.map((i) => normalizeSymbol(i.symbol)).filter(Boolean);
    const fromPositions = alpaca ? await fetchPositionSymbols(alpaca) : [];
    const symbols = Array.from(new Set([...fromWatch, ...fromPositions]));
    return {
      mode: m,
      symbols,
      source: "watchlist ∪ positions",
      configured: Boolean(alpaca),
      breakdown: { watchlist: fromWatch.length, positions: fromPositions.length },
    };
  }

  if (m === "preset") {
    const presetName = String(opts.preset || "").toUpperCase();
    const symbols = getPreset(presetName) || [];
    return { mode: m, preset: presetName, symbols, source: "preset" };
  }

  if (m === "all" || m === "scan") {
    if (!alpaca) {
      return {
        mode: m,
        symbols: [],
        source: "alpaca:assets",
        configured: false,
        message: "Alpaca not configured — cannot list all tradable equities.",
      };
    }
    const all = await fetchAllTradableEquities(alpaca);
    if (m === "all") {
      return {
        mode: "all",
        symbols: all.slice(0, maxSymbols),
        totalAvailable: all.length,
        capped: all.length > maxSymbols,
        source: "alpaca:assets",
        configured: true,
      };
    }
    const ranked = await rankByDollarVolume(alpaca, all, topN, {
      feed: opts.feed || "iex",
      endDelayMinutes: opts.endDelayMinutes ?? 16,
    });
    return {
      mode: "scan",
      symbols: ranked,
      totalAvailable: all.length,
      topN,
      source: "alpaca:assets ranked by recent $ volume",
      configured: true,
    };
  }

  return { mode: m, symbols: [], source: "unknown", error: `Unknown mode "${mode}"` };
}

export { normalizeSymbol, fetchAllTradableEquities, fetchPositionSymbols };
