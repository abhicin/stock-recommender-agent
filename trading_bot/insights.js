export const legend = [
  "GO LONG — Bullish. Buy at entry and sell near the target.",
  "WAIT — No clear setup. Monitor the levels without opening a position.",
  "GO SHORT — Bearish. Sell short at entry and buy back near the target. Losses can be unlimited.",
  "Chart score — Positive favors a rise, negative a fall. Strength is the size of that score × 100. It is not a probability of profit.",
  "RSI(14) · Relative Strength Index — Compares gains and losses over 14 sessions on a 0–100 scale. Above 50 favors gains, below 50 favors losses.",
  "MACD · Moving Average Convergence Divergence — Compares fast and slow price trends. Above its signal line suggests bullish momentum, below suggests bearish momentum.",
  "SMA20 / SMA50 · Simple moving averages — Mean closing prices over 20 or 50 trading sessions. The scanner compares the latest close with SMA20 to check trend.",
  "Relative volume — Shares traded in the latest session divided by the prior 20 sessions’ average. 2.5× means 2.5 times usual activity, in either direction.",
  "Support / resistance — Lowest low and highest high over the last 20 sessions. Price can move beyond either level.",
  "ATR(14) · Average True Range — Typical daily movement in dollars over 14 sessions, including gaps. It measures volatility in either direction.",
  "Entry / target / stop — Estimated opening price, profit exit and loss exit. Stops sit 1.5× ATR from entry. Actual fills can differ.",
  "Risk/reward — 1:2 means $2 of potential gain for $1 of planned risk, before costs.",
  "News sentiment — Keyword-based tone of recent coverage. Unavailable means no usable headlines.",
  "SIP combines US market feeds. IEX covers one exchange. An ETF is a fund traded on an exchange. ETP is the broader product category.",
];

export const price = n => Number.isFinite(n) ? n.toFixed(n < 1 ? 4 : 2) : "—";

export function riskPlan(row) {
  if (row.stance === "WAIT") return null;
  const long = row.stance === "GO LONG";
  const entry = long ? row.buyAt : row.sellAt;
  const target = long ? row.sellAt : row.buyAt;
  const stop = Number(price(entry + (long ? -1 : 1) * 1.5 * row.atr));
  if (![entry, target, stop].every(v => Number.isFinite(v) && v > 0)) return null;
  if (!(long ? stop < entry && entry < target : stop > entry && entry > target)) return null;
  return { entry, target, stop, reward: Math.abs(target - entry) / Math.abs(entry - stop) };
}

export function explain(r) {
  const plan = riskPlan(r);
  const strength = Math.round(100 * Math.abs(r.chartScore));
  const header = r.symbol + " · " + r.stance + " · $" + price(r.price) + " · Strength " + strength + "/100";
  const why = r.conflict ? "Headline sentiment opposes the chart signal." :
    r.stance === "WAIT" ? "The chart score is inside the neutral range." :
    "The chart score is " + (r.chartScore > 0 ? "above the bullish" : "below the bearish") + " threshold.";
  const watch = "Watch support $" + price(r.support) + " and resistance $" + price(r.resistance) +
    (r.conflict ? ". Reassess when the news conflict clears." : ". Reassess at a chart score of ±0.15.");
  const levels = r.stance === "WAIT" ? watch : !plan ? "No valid risk levels available." :
    "Entry $" + price(plan.entry) + " · Target $" + price(plan.target) + " · Stop $" + price(plan.stop) +
    " · Risk/reward 1:" + plan.reward.toFixed(2);
  return { header, why, levels };
}
