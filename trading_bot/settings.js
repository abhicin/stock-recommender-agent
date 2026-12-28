// Repository variables are strings. Accept only documented values, never log their contents.
export class SettingsError extends Error {}
export function settings(env = {}, defaults = {}) {
  function number(name, fallback, min = 0, max = Number.MAX_SAFE_INTEGER, integer = false) {
    defaults[name] = fallback;
    const raw = String(env[name] ?? "").trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!/^\d+(\.\d+)?$/.test(raw) || value < min || value > max || (integer && !Number.isInteger(value)))
      throw new SettingsError("Check " + name + " in Actions variables.");
    return value;
  }
  function choice(name, fallback, values) {
    defaults[name] = fallback;
    const value = (env[name] || fallback).trim().toLowerCase();
    if (!values.includes(value)) throw new SettingsError("Check " + name + " in Actions variables.");
    return value;
  }
  const reward = number("MIN_RISK_REWARD", 2, 0.01);
  const emerging = number("EMERGING_RISK_REWARD", 1.5, 0.01);
  if (emerging > reward) throw new SettingsError("EMERGING_RISK_REWARD must not exceed MIN_RISK_REWARD.");
  // Older settings may narrow, but never expand, the new defaults.
  const strong = Math.min(3,number("MAX_PER_GROUP", 5, 1, 20, true));
  const potential = Math.min(3,number("MAX_WATCH_PER_GROUP", 50, 1, 100, true));
  return {
    reward, emerging,
    floor: number("MIN_STOCK_PRICE", 1),
    average: number("MIN_AVG_VOLUME", 1000000),
    relative: number("MIN_RELATIVE_VOLUME", 1.5),
    turnover: number("MIN_DOLLAR_VOLUME", 5000000),
    unusual: number("UNUSUAL_VOLUME_MULTIPLE", 5, 0.01),
    lowPrice: number("LOW_PRICE_MAX", 5),
    breakout: number("BREAKOUT_DISTANCE_PCT", 2, 0, 100),
    rsiLow: number("RSI_LOW", 30, 0, 50),
    rsiHigh: number("RSI_HIGH", 70, 50, 100),
    strong: {stock:number("MAX_STRONG_STOCKS",strong,1,5,true),etf:number("MAX_STRONG_ETFS",strong,1,5,true)},
    potential: {stock:number("MAX_POTENTIAL_STOCKS",potential,1,5,true),etf:number("MAX_POTENTIAL_ETFS",potential,1,5,true)},
    days: number("NEWS_LOOKBACK_HOURS", 48, 1, 168, true) / 24,
    discovery: choice("ENABLE_DISCOVERY","true",["true","false"]) === "true",
    channel: choice("DELIVERY_CHANNEL","both",["both","email","telegram"]),
  };
}
