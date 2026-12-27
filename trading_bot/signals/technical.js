/**
 * Technical signal generator — JS port of signals/technical.py.
 *
 * Accepts an array of bar objects { c, h, l, o, v, t } (Alpaca v2 shape) and
 * returns a signal dict with score in [-1, 1] plus reasoning. Mirrors the
 * Python behaviour: RSI + MACD + mean reversion vs 50-period SMA, with a
 * volatility confidence multiplier.
 */

const MOMENTUM_PERIOD = 20;
const MEAN_REVERSION_PERIOD = 50;
const VOLATILITY_PERIOD = 30;

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x));
}

function closes(bars) {
  return bars.map((b) => Number(b.c ?? b.ClosePrice ?? b.close ?? 0));
}

function sma(arr, period) {
  const out = new Array(arr.length).fill(null);
  if (arr.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += arr[i];
  out[period - 1] = sum / period;
  for (let i = period; i < arr.length; i++) {
    sum += arr[i] - arr[i - period];
    out[i] = sum / period;
  }
  return out;
}

function ema(arr, span) {
  const out = new Array(arr.length).fill(null);
  if (!arr.length) return out;
  const alpha = 2 / (span + 1);
  out[0] = arr[0];
  for (let i = 1; i < arr.length; i++) {
    out[i] = arr[i] * alpha + out[i - 1] * (1 - alpha);
  }
  return out;
}

function rollingStd(arr, period) {
  const out = new Array(arr.length).fill(null);
  if (arr.length < period) return out;
  for (let i = period - 1; i < arr.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += arr[j];
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (arr[j] - mean) ** 2;
    out[i] = Math.sqrt(sq / period);
  }
  return out;
}

function rsi(close, period = 14) {
  const out = new Array(close.length).fill(null);
  if (close.length < period + 1) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = close[i] - close[i - 1];
    if (d >= 0) gains += d;
    else losses -= d;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  out[period] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < close.length; i++) {
    const d = close[i] - close[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function macd(close) {
  const ema12 = ema(close, 12);
  const ema26 = ema(close, 26);
  const macdLine = close.map((_, i) => ema12[i] - ema26[i]);
  const signalLine = ema(macdLine, 9);
  const histogram = macdLine.map((v, i) => v - signalLine[i]);
  return { macd: macdLine, signal: signalLine, histogram };
}

function volatility(close, period = VOLATILITY_PERIOD) {
  const returns = close.map((c, i) => (i === 0 ? 0 : (c - close[i - 1]) / close[i - 1]));
  const std = rollingStd(returns, period);
  return std.map((s) => (s == null ? null : s * Math.sqrt(252)));
}

function momentumSignal(close) {
  const r = rsi(close, 14);
  const last = r[r.length - 1];
  if (last == null) return 0;
  if (last > 70) return -0.5;
  if (last < 30) return 0.5;
  return (last - 50) / 50;
}

function meanReversionSignal(close) {
  const s = sma(close, MEAN_REVERSION_PERIOD);
  const lastSma = s[s.length - 1];
  const lastClose = close[close.length - 1];
  if (lastSma == null || lastClose == null) return 0;
  const deviation = (lastClose - lastSma) / lastSma;
  if (deviation > 0.05) return -0.6;
  if (deviation < -0.05) return 0.6;
  return deviation;
}

function trendSignal(close) {
  const { macd: m, signal: s, histogram: h } = macd(close);
  const lm = m[m.length - 1];
  const ls = s[s.length - 1];
  const lh = h[h.length - 1];
  if (lm == null || ls == null || lh == null) return 0;
  if (lh > 0 && lm > ls) return 0.6;
  if (lh < 0 && lm < ls) return -0.6;
  return 0;
}

function percentile(arr, p) {
  const clean = arr.filter((x) => Number.isFinite(x));
  if (!clean.length) return null;
  const sorted = [...clean].sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor(sorted.length * p)));
  return sorted[idx];
}

function volatilityAdjustment(vol) {
  const last = vol[vol.length - 1];
  if (last == null) return 1;
  const base = percentile(vol, 0.2);
  if (base == null || base === 0) return 1;
  if (last > base * 1.5) return 0.5;
  if (last < base * 0.5) return 1.5;
  return 1;
}

export function generateTechnicalSignal(bars, symbol = "") {
  try {
    const bar = Array.isArray(bars) ? bars : [];
    const close = closes(bar);
    if (close.length < 50) {
      return {
        score: 0,
        details: {},
        reasoning: `${symbol || "?"}: insufficient bars for technical analysis`,
      };
    }

    const oscillator = macd(close);
    const momentum = momentumSignal(close);
    const meanRev = meanReversionSignal(close);
    const trend = trendSignal(close);
    const annualVol = volatility(close);
    const volAdj = volatilityAdjustment(annualVol);

    const raw = momentum * 0.35 + meanRev * 0.35 + trend * 0.3;
    const score = clamp(raw * volAdj, -1, 1);

    const bits = [];
    if (momentum > 0.3) bits.push("Momentum: Bullish");
    else if (momentum < -0.3) bits.push("Momentum: Bearish");
    if (meanRev > 0.3) bits.push("Mean Reversion: Bullish (oversold)");
    else if (meanRev < -0.3) bits.push("Mean Reversion: Bearish (overbought)");
    if (trend > 0.3) bits.push("Trend: Uptrend");
    else if (trend < -0.3) bits.push("Trend: Downtrend");
    const reasoning = bits.length ? bits.join(" | ") : "Mixed signals";

    return {
      score,
      details: {
        rsi14: rsi(close).at(-1),
        macd: oscillator.macd.at(-1),
        signal: oscillator.signal.at(-1),
        sma20: sma(close, 20).at(-1),
        sma50: sma(close, 50).at(-1),
        momentum,
        mean_reversion: meanRev,
        trend,
        volatility_adjustment: volAdj,
        annual_volatility: annualVol.at(-1),
        bars_considered: close.length,
      },
      reasoning,
    };
  } catch (err) {
    return {
      score: 0,
      details: {},
      reasoning: `Error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
