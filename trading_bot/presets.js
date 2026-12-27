/** Preset watchlists, mirrored from the Python PresetWatchlists class. */
export const PRESETS = {
  TECH_MEGA_CAP: ["AAPL", "MSFT", "NVDA", "TSLA", "META", "AMZN", "GOOGL", "GOOG"],
  SEMICONDUCTORS: ["NVDA", "AMD", "INTC", "QCOM", "MU", "ASML", "AVGO", "MRVL", "LRCX"],
  AI_STOCKS: ["NVDA", "TSLA", "UPST", "MSTR", "PLTR", "DDOG", "SNOW", "DBX"],
  CLOUD: ["MSFT", "CRM", "ADBE", "DDOG", "SNOW", "OKTA", "TWLO", "CRWD", "NET"],
  ECOMMERCE: ["AMZN", "EBAY", "SHOP", "WMT", "COST", "TJX", "DKNG"],
  FINANCE: ["JPM", "BAC", "GS", "MS", "C", "WFC", "SCHW", "COIN"],
  HEALTHCARE: ["JNJ", "UNH", "PFE", "ABBV", "TMO", "AMGN", "ELV", "VRTX"],
  ENERGY: ["XOM", "CVX", "COP", "EOG", "MPC", "VLO", "FANG", "OXY"],
  CONSUMER: ["TSLA", "MCD", "NKE", "LULU", "DECK", "BIRD", "DKNG", "PENN"],
};

// Popular 100 is the union of the other buckets, mirroring Python behavior.
PRESETS.POPULAR_100 = Array.from(
  new Set([
    ...PRESETS.TECH_MEGA_CAP,
    ...PRESETS.SEMICONDUCTORS,
    ...PRESETS.CLOUD,
    ...PRESETS.ECOMMERCE,
    ...PRESETS.FINANCE,
  ])
);

export function listPresets() {
  return Object.keys(PRESETS);
}

export function getPreset(name) {
  const key = String(name || "").toUpperCase();
  return PRESETS[key] ? [...PRESETS[key]] : null;
}
