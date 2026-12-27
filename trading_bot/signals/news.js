/**
 * News signal generator — uses Alpaca's news API via the SDK (getNews) and a
 * lightweight keyword-based sentiment scorer (no TextBlob dependency in Node).
 * Mirrors behaviour of signals/news.py without the NLTK/TextBlob stack.
 */

const BULLISH_KEYWORDS = [
  "upgrade", "beat", "surge", "rally", "jump", "gain",
  "acquisition", "partnership", "profit", "revenue",
  "outperform", "bullish", "strong", "excellent", "record",
  "soar", "rise", "raised", "boost", "buyback",
];
const BEARISH_KEYWORDS = [
  "downgrade", "miss", "plunge", "decline", "loss", "drop",
  "bankruptcy", "scandal", "lawsuit", "fine", "recall",
  "underperform", "bearish", "weak", "poor", "cut",
  "slump", "fall", "slashed", "layoff", "probe",
];

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

/**
 * Compute a basic sentiment score in [-1, 1] from raw text using keyword
 * counts. This deliberately avoids external NLP dependencies — the ranking is
 * good enough to seed a compound signal alongside the technical side.
 */
export function keywordSentiment(text) {
  const t = String(text || "").toLowerCase();
  if (!t) return 0;
  let bull = 0;
  let bear = 0;
  for (const k of BULLISH_KEYWORDS) if (t.includes(k)) bull++;
  for (const k of BEARISH_KEYWORDS) if (t.includes(k)) bear++;
  const denom = bull + bear;
  if (denom === 0) return 0;
  return clamp((bull - bear) / denom, -1, 1);
}

function avg(arr) {
  const nums = arr.filter((n) => Number.isFinite(n));
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/**
 * Fetches Alpaca news for `symbol` using the SDK, returning a sentiment-based
 * signal compatible with the bot's combined-score logic. When no news is
 * available we return a neutral score rather than blocking the pipeline.
 */
export async function generateNewsSignal(alpaca, symbol, { totalLimit = 10 } = {}) {
  if (!alpaca) {
    return { score: 0, details: {}, reasoning: "Alpaca not configured" };
  }
  const sym = String(symbol || "").toUpperCase();
  if (!sym) {
    return { score: 0, details: {}, reasoning: "No symbol provided" };
  }
  try {
    const items = await alpaca.getNews({
      symbols: [sym],
      totalLimit,
      excludeContentless: true,
    });
    const list = Array.isArray(items) ? items : [];
    if (!list.length) {
      return {
        score: 0,
        details: { headlines: [] },
        reasoning: `No recent news for ${sym}`,
      };
    }
    const top = list.slice(0, 3);
    const headlines = top.map((n) => n.Headline || n.headline || "");
    const sentiments = top.map((n) => {
      const head = n.Headline || n.headline || "";
      const summary = n.Summary || n.summary || "";
      return keywordSentiment(`${head}. ${summary}`);
    });
    const score = clamp(avg(sentiments), -1, 1);
    const first = headlines[0] || "";
    return {
      score,
      details: {
        headlines,
        sentiments,
        latest_news_time: top[0]?.CreatedAt || top[0]?.created_at || null,
      },
      reasoning: `News sentiment ${score.toFixed(2)} — ${first.slice(0, 80)}`,
    };
  } catch (err) {
    return {
      score: 0,
      details: {},
      reasoning: `News fetch failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
