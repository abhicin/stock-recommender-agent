import { riskPlan } from "./insights.js";

export function alignment(stance, sentiment) {
  if (stance === "WAIT") return "Monitor";
  if (!sentiment) return "Technical only";
  if (["neutral","mixed"].includes(sentiment)) return "Partially aligned";
  return (stance === "GO LONG") === (sentiment === "bullish") ? "Aligned" : "Conflicting";
}

export function policyForReport(env) {
  const minimum = Number(env.WATCHLIST_MIN_RISK_REWARD);
  return {
    minimum: Number.isFinite(minimum) && minimum > 0 ? minimum : 0,
    review: env.AI_CONFLICT_POLICY === "review"
  };
}

export function assessment(row, watchlist, policy = {}) {
  const label = alignment(row.stance, row.ai?.sentiment);
  const plan = riskPlan(row);
  const warnings = [];
  if (label === "Conflicting" && policy.review) warnings.push("AI opposes chart");
  if (watchlist && policy.minimum && row.stance !== "WAIT") {
    if (!plan) warnings.push("no valid risk plan");
    else if (plan.reward < policy.minimum) warnings.push("R:R below 1:" + policy.minimum);
  }
  return {label, plan, warnings};
}
