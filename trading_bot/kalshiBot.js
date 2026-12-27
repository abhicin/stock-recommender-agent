// Prediction-market (Kalshi) trading-signal generator.
//
// Produces the same 5-tier action taxonomy as the stock bot (STRONG_BUY, BUY,
// HOLD, SELL, STRONG_SELL) so operators have one mental model across assets.
// For a binary YES/NO market:
//   STRONG_BUY / BUY  → buy YES  (market will settle true / price rises)
//   SELL / STRONG_SELL → buy NO  (market will settle false / price falls)
//   HOLD              → no conviction; skip.

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, Number.isFinite(value) ? value : 0));
}

function num(v) {
  return v === null || v === undefined || v === "" ? null : Number(v);
}

function hoursUntil(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return (t - Date.now()) / 3_600_000;
}

/**
 * MVE ("Multi-Variable-Equation") wrappers are synthetic Kalshi markets — the
 * SDK can only synthesize a *guess* URL for them, which kalshi.com 404s on
 * because no standalone market page exists. Detect them so callers can route
 * to the underlying event hub or search instead of the dead direct link.
 */
export function isMveMarket(m) {
  if (!m) return false;
  const t = String(m.ticker || "").toUpperCase();
  if (t.startsWith("KXMVE")) return true;
  if (m.mve_collection_ticker) return true;
  return false;
}

/**
 * Pick the best Kalshi URL for a market. For MVE wrappers we *avoid* the
 * direct guess URL (404-prone) and prefer the underlying event hub or a
 * search-by-ticker link that always resolves.
 */
export function preferredMarketUrl(m) {
  if (!m) return "https://kalshi.com";
  const search = m.kalshi_search_url ||
    (m.ticker
      ? `https://kalshi.com/search?query=${encodeURIComponent(m.ticker)}`
      : "https://kalshi.com");
  if (isMveMarket(m)) {
    // For exotic combos: route to the underlying primary leg's event URL when
    // we trust it, then to the event hub; never the synthesized direct URL.
    return (
      m.mve_primary_underlying_event_url ||
      m.kalshi_event_url ||
      search
    );
  }
  return (
    m.kalshi_guess_url ||
    m.kalshi_alt_url ||
    m.kalshi_event_url ||
    search
  );
}

/**
 * Always-resolves search URL — pass as a backup link the user can click if the
 * primary URL 404s.
 */
export function searchMarketUrl(m) {
  if (!m) return "https://kalshi.com";
  return (
    m.kalshi_search_url ||
    (m.ticker
      ? `https://kalshi.com/search?query=${encodeURIComponent(m.ticker)}`
      : "https://kalshi.com")
  );
}

/**
 * Parse a Kalshi market/event URL into series + ticker components.
 *
 * Supported shapes (all return uppercase tickers):
 *   https://kalshi.com/markets/<series>/<ticker>             (2-segment, ticker = event)
 *   https://kalshi.com/markets/<series>/<midSlug>/<ticker>   (3-segment, ticker = event or market)
 *   https://kalshi.com/events/<eventTicker>                  (legacy)
 *   <eventTicker>  or  <marketTicker>                        (raw — passed through)
 *
 * Returns null when nothing usable can be extracted.
 */
export function parseKalshiMarketUrl(input) {
  if (!input || typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw) return null;

  // Plain ticker (no slashes, no dots) — pass through.
  if (!raw.includes("/") && !raw.includes(".")) {
    return { seriesTicker: null, ticker: raw.toUpperCase(), source: "raw" };
  }

  // Try the structured /markets/... shape first.
  let m = raw.match(/kalshi\.com\/markets\/([^/?#]+)\/([^/?#]+)\/([^/?#]+)/i);
  if (m) {
    return {
      seriesTicker: m[1].toUpperCase(),
      midSlug: m[2].toLowerCase(),
      ticker: m[3].toUpperCase(),
      source: "url-3seg",
    };
  }
  m = raw.match(/kalshi\.com\/markets\/([^/?#]+)\/([^/?#]+)/i);
  if (m) {
    return {
      seriesTicker: m[1].toUpperCase(),
      ticker: m[2].toUpperCase(),
      source: "url-2seg",
    };
  }
  m = raw.match(/kalshi\.com\/events\/([^/?#]+)/i);
  if (m) {
    return { seriesTicker: null, ticker: m[1].toUpperCase(), source: "url-events" };
  }

  // Fallback: pull out the rightmost path segment that looks like a ticker.
  const seg = raw.split(/[?#]/)[0].split("/").filter(Boolean).pop();
  if (seg && /^[A-Za-z0-9_-]{3,}$/.test(seg)) {
    return { seriesTicker: null, ticker: seg.toUpperCase(), source: "url-fallback" };
  }
  return null;
}

/**
 * Score a single Kalshi market in [-1, +1]. Positive → BUY YES leaning,
 * negative → BUY NO leaning. Components are weighted so that a clean momentum
 * move dominates, while spread/liquidity penalties prevent acting on stale
 * quotes and time-to-close reduces conviction close to settlement.
 */
export function scoreKalshiMarket(m, opts = {}) {
  const last = num(m?.last_price_dollars);
  const prev = num(m?.previous_price_dollars);
  const bid = num(m?.yes_bid_dollars);
  const ask = num(m?.yes_ask_dollars);
  const delta = num(m?.price_change_dollars);

  const mid =
    bid != null && ask != null ? (bid + ask) / 2 : last != null ? last : 0.5;

  // Momentum: a 5¢ daily move saturates the signal. Direct price_change wins,
  // otherwise we fall back to last-vs-previous or last-vs-mid-neutral.
  let momentum = 0;
  if (delta != null) momentum = clamp(delta / 0.05, -1, 1);
  else if (last != null && prev != null)
    momentum = clamp((last - prev) / 0.05, -1, 1);

  // Value: asymmetric convexity.
  //   Deep-OTM YES (cheap) — tiny downside, big upside on mean reversion.
  //   Deep-ITM YES (expensive) — tiny upside, big downside.
  let value = 0;
  if (mid <= 0.15) value = +0.6;
  else if (mid <= 0.25) value = +0.35;
  else if (mid >= 0.85) value = -0.6;
  else if (mid >= 0.75) value = -0.35;

  // Liquidity penalty — wide spreads erode edge and signal low conviction.
  const spread = bid != null && ask != null ? Math.max(0, ask - bid) : null;
  let liquidity = 0;
  if (spread != null) {
    if (spread >= 0.2) liquidity = -0.6;
    else if (spread >= 0.1) liquidity = -0.3;
    else if (spread >= 0.05) liquidity = -0.1;
  } else {
    liquidity = -0.1; // missing quotes == untradable, haircut the signal.
  }

  const wMomentum = opts.momentumWeight ?? 0.6;
  const wValue = opts.valueWeight ?? 0.25;
  const wLiquidity = opts.liquidityWeight ?? 0.15;

  // Apply liquidity penalty in the same direction as the other components so
  // it never flips a sign (can only shrink conviction, never invert it).
  const directional = momentum * wMomentum + value * wValue;
  const sign = directional === 0 ? 0 : directional > 0 ? 1 : -1;
  const liquidityTerm = liquidity * wLiquidity * sign; // always reduces |score|

  let score = clamp(directional + liquidityTerm, -1, 1);

  // Time-to-close multiplier. Very close to settlement the quotes are
  // dominated by nuisance volatility; haircut the score so we don't chase.
  const hrs = hoursUntil(m?.close_time);
  let timeMult = 1;
  if (hrs != null) {
    if (hrs <= 1) timeMult = 0.25;
    else if (hrs <= 6) timeMult = 0.55;
    else if (hrs <= 24) timeMult = 0.75;
    else timeMult = 1;
  }
  score = clamp(score * timeMult, -1, 1);

  const reasons = [];
  if (delta != null && Math.abs(delta) > 0.005) {
    reasons.push(`${delta >= 0 ? "+" : ""}$${delta.toFixed(2)} today`);
  }
  if (value > 0) reasons.push(`cheap YES @ $${mid.toFixed(2)}`);
  else if (value < 0) reasons.push(`expensive YES @ $${mid.toFixed(2)}`);
  if (spread != null && spread >= 0.1) reasons.push(`wide spread $${spread.toFixed(2)}`);
  if (hrs != null && hrs <= 24)
    reasons.push(hrs <= 1 ? "closes <1h" : `closes in ${Math.round(hrs)}h`);
  if (!reasons.length) reasons.push("no strong edge");

  return {
    score,
    details: {
      momentum,
      value,
      liquidity,
      mid,
      spread,
      hoursUntilClose: hrs,
      timeMultiplier: timeMult,
    },
    reasoning: reasons.join(" · "),
  };
}

/**
 * Apply the 5-tier action taxonomy to a score, using the same dynamic
 * strong-threshold rule as the stock bot so conviction labels feel consistent
 * across the two bots.
 */
export function kalshiActionFromScore(score, thresholdOverride = null, defaultThreshold = 0.15) {
  const threshold = Number.isFinite(thresholdOverride)
    ? Math.max(0, Math.min(1, Number(thresholdOverride)))
    : defaultThreshold;
  const strongThreshold = Math.min(1, Math.max(threshold * 2, threshold + 0.15));

  let action = "HOLD";
  let actionDetailed = "HOLD";
  if (score >= strongThreshold) { action = "BUY"; actionDetailed = "STRONG_BUY"; }
  else if (score > threshold)   { action = "BUY"; actionDetailed = "BUY"; }
  else if (score <= -strongThreshold) { action = "SELL"; actionDetailed = "STRONG_SELL"; }
  else if (score < -threshold)        { action = "SELL"; actionDetailed = "SELL"; }

  const confidence = clamp(Math.abs(score) / Math.max(strongThreshold, 1e-6), 0, 1);

  // Prediction-market semantics: positive = buy YES, negative = buy NO.
  // Surface this as a distinct field so the UI can label trades correctly
  // without reinterpreting the generic action string.
  let side = null;
  if (action === "BUY") side = "YES";
  else if (action === "SELL") side = "NO";

  return { action, actionDetailed, side, confidence, threshold, strongThreshold };
}

/**
 * Returns true when the market has at least one tradable side (any non-zero
 * bid, ask, or last price). MVE wrappers and brand-new markets often have
 * 0-bid / 0-ask / 0-last, which are untradable noise.
 */
export function hasMarketLiquidity(m) {
  const bid = num(m?.yes_bid_dollars);
  const ask = num(m?.yes_ask_dollars);
  const last = num(m?.last_price_dollars);
  return (bid != null && bid > 0) || (ask != null && ask > 0) || (last != null && last > 0);
}

/**
 * Evaluate and rank a list of slim Kalshi markets (as produced by
 * `fetchKalshiCatalogWithCache`). Returns one row per market, sorted by
 * |score| descending so the most actionable names surface first.
 *
 * @param {Object[]} markets
 * @param {Object} [opts]
 * @param {number|null} [opts.threshold]   - BUY/SELL cutoff override
 * @param {number}      [opts.minScore=0]  - drop rows whose |score| < this
 * @param {number}      [opts.limit=100]   - max rows to return
 * @param {boolean}     [opts.excludeMve=true] - drop KXMVE / combo markets
 * @param {boolean}     [opts.requireLiquidity=true] - drop 0-bid/0-ask rows
 */
export function evaluateKalshiMarkets(markets, opts = {}) {
  const {
    threshold = null,
    minScore = 0,
    limit = 100,
    excludeMve = true,
    requireLiquidity = true,
  } = opts;
  const list = Array.isArray(markets) ? markets : [];
  const rows = list
    .filter((m) => (excludeMve ? !isMveMarket(m) : true))
    .filter((m) => (requireLiquidity ? hasMarketLiquidity(m) : true))
    .map((m) => {
      const scored = scoreKalshiMarket(m, opts);
      const action = kalshiActionFromScore(scored.score, threshold);
      const mve = isMveMarket(m);
      return {
        ticker: m?.ticker || "",
        eventTicker: m?.event_ticker || "",
        title: m?.display_title || m?.event_title || m?.ticker || "",
        eventTitle: m?.event_title || "",
        eventCategory: m?.event_category || "",
        seriesTitle: m?.series_title || "",
        url: preferredMarketUrl(m),
        altUrl: m?.kalshi_alt_url || null,
        eventUrl: m?.kalshi_event_url || null,
        searchUrl: searchMarketUrl(m),
        isMve: mve,
        hasLiquidity: hasMarketLiquidity(m),
        yesBid: num(m?.yes_bid_dollars),
        yesAsk: num(m?.yes_ask_dollars),
        last: num(m?.last_price_dollars),
        previous: num(m?.previous_price_dollars),
        priceChange: num(m?.price_change_dollars),
        closeTime: m?.close_time || null,
        status: m?.status || null,
        yesPaysIf: m?.yes_pays_if || null,
        noPaysIf: m?.no_pays_if || null,
        score: scored.score,
        action: action.action,
        actionDetailed: action.actionDetailed,
        side: action.side,
        confidence: action.confidence,
        threshold: action.threshold,
        strongThreshold: action.strongThreshold,
        reasoning: scored.reasoning,
        details: scored.details,
      };
    })
    .filter((r) => !minScore || Math.abs(r.score) >= minScore);

  rows.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  return rows.slice(0, Math.max(1, Math.min(1000, limit)));
}

export default {
  scoreKalshiMarket,
  kalshiActionFromScore,
  evaluateKalshiMarkets,
  preferredMarketUrl,
  searchMarketUrl,
  isMveMarket,
  hasMarketLiquidity,
  parseKalshiMarketUrl,
};
