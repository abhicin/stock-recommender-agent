/**
 * Default configuration for the trading bot, mirroring BotConfig from the
 * Python alpaca-trading-bot. All values can be overridden via environment
 * variables so we don't bake assumptions into the dashboard server.
 */

function numEnv(name, fallback) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) ? v : fallback;
}

function boolEnv(name, fallback) {
  const v = process.env[name];
  if (v == null) return fallback;
  return ["1", "true", "yes", "on"].includes(String(v).toLowerCase());
}

export function defaultBotConfig() {
  return {
    // Risk
    dailyLossLimit: numEnv("BOT_DAILY_LOSS_LIMIT", 50),
    maxPortfolioDrawdown: numEnv("BOT_MAX_DRAWDOWN", 0.1),
    maxPositionSize: numEnv("BOT_MAX_POSITION_SIZE", 0.05),

    // Market filters
    minStockPrice: numEnv("BOT_MIN_PRICE", 5),
    minStockVolume: numEnv("BOT_MIN_VOLUME", 1_000_000),

    // Signal weights & thresholds
    technicalSignalWeight: numEnv("BOT_WEIGHT_TECH", 0.6),
    newsSignalWeight: numEnv("BOT_WEIGHT_NEWS", 0.4),
    signalThreshold: numEnv("BOT_SIGNAL_THRESHOLD", 0.5),

    // Execution
    useLimitOrders: boolEnv("BOT_USE_LIMIT_ORDERS", true),
    limitOrderOffsetPct: numEnv("BOT_LIMIT_OFFSET_PCT", 0.01),
    largePositionUsd: numEnv("BOT_LARGE_POSITION_USD", 10_000),

    // Data
    lookbackDays: numEnv("BOT_LOOKBACK_DAYS", 252),
    // Alpaca free-tier IEX feed is the safe default; set BOT_DATA_FEED=sip
    // when on a paid plan with full SIP access.
    dataFeed: process.env.BOT_DATA_FEED || "iex",
    // Free-tier IEX requires `end` to be at least 15 minutes in the past;
    // we add a tiny buffer to avoid edge cases.
    dataEndDelayMinutes: numEnv("BOT_DATA_END_DELAY_MIN", 16),

    // Paper vs live mirrors the existing ALPACA_PAPER flag
    paperTrading: process.env.ALPACA_PAPER !== "false",
  };
}
