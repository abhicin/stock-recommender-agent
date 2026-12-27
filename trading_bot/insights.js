export const legend = [
  "GO LONG — Bullish. Buy at entry and sell near the target.",
  "WAIT — No clear setup. Monitor the levels without opening a position.",
  "GO SHORT — Bearish. Sell short at entry and buy back near the target. Losses can be unlimited.",
  "Strength measures chart direction on a 0–100 scale. It does not predict the probability of profit.",
  "USD estimates only. Stops use 1.5× ATR(14) and cannot guarantee an exit price.",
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
