/**
 * Volatility-aware position sizer — JS port of risk/position_sizer.py.
 * Caps positions at `maxPositionSize` of portfolio, optionally scales inverse
 * to volatility, and refuses trades that exceed available cash.
 */

const BASELINE_VOL = 0.2; // 20% annualized, matches Python default.

export function calculatePositionShares({
  config,
  symbol,
  action,
  currentPrice,
  portfolioValue,
  cashAvailable,
  volatility, // annualized std, optional
}) {
  const cap = config?.maxPositionSize;
  const side = String(action).toUpperCase();
  if (!["BUY", "SELL"].includes(side)) return 0;
  if (![cap, portfolioValue, currentPrice].every(n => Number.isFinite(n) && n > 0)
      || cap > 1) return 0;

  let budget = portfolioValue * cap;
  if (volatility != null) {
    if (!Number.isFinite(volatility) || volatility < 0) return 0;
    if (volatility > BASELINE_VOL) budget *= BASELINE_VOL / volatility;
  }
  if (side === "BUY") {
    if (!Number.isFinite(cashAvailable) || cashAvailable <= 0) return 0;
    budget = Math.min(budget, cashAvailable);
  }
  const shares = Math.floor(budget / currentPrice);
  return Number.isSafeInteger(shares) ? shares : 0;
}

/** Kelly-criterion fraction with a configurable fractional safety multiplier. */
export function calculateKellyFraction({ winRate, avgWin, avgLoss, kellyFraction = 0.25 }) {
  if (!avgLoss || avgLoss === 0) return 0;
  const b = Math.abs(avgWin / avgLoss);
  const p = winRate;
  const q = 1 - winRate;
  const kelly = (b * p - q) / b;
  return Math.max(0, kelly) * kellyFraction;
}

export function calculateStopLoss({ entryPrice, annualVol, stds = 2 }) {
  const dailyVol = annualVol / Math.sqrt(252);
  const stop = entryPrice * (1 - dailyVol * stds);
  return Math.max(stop, entryPrice * 0.95);
}

export function calculateTakeProfit({ entryPrice, annualVol, riskReward = 2 }) {
  const stop = calculateStopLoss({ entryPrice, annualVol });
  const risk = entryPrice - stop;
  return entryPrice + risk * riskReward;
}
