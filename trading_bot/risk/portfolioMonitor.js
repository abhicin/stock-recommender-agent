/**
 * Portfolio monitor — JS port of risk/portfolio_monitor.py.
 *
 * Unlike the Python bot which runs a long-lived process, the Node.js
 * integration is request-driven, so we persist the peak portfolio value and
 * session start across the process lifetime in memory. It is recreated per
 * server restart, which is acceptable for the dashboard use case.
 */

export class PortfolioMonitor {
  constructor(config) {
    this.config = config;
    this.peakPortfolioValue = null;
    this.sessionStart = null;
    this.dailyAnchorValue = null;
    this.dailyAnchorDate = null;
    this.tradesToday = 0;
    this.history = [];
  }

  #ensureDailyAnchor(portfolioValue) {
    const today = new Date().toISOString().slice(0, 10);
    if (this.dailyAnchorDate !== today) {
      this.dailyAnchorDate = today;
      this.dailyAnchorValue = portfolioValue;
      this.tradesToday = 0;
    }
    if (this.sessionStart == null) this.sessionStart = new Date();
  }

  recordTrade() {
    this.tradesToday += 1;
  }

  update({ portfolioValue, unrealizedGain = 0 }) {
    this.#ensureDailyAnchor(portfolioValue);
    if (this.peakPortfolioValue == null || portfolioValue > this.peakPortfolioValue) {
      this.peakPortfolioValue = portfolioValue;
    }
    const dailyPnl = portfolioValue - (this.dailyAnchorValue ?? portfolioValue);
    this.history.push({
      ts: new Date().toISOString(),
      portfolioValue,
      dailyPnl,
      unrealized: unrealizedGain,
    });
    // Bound history to avoid unbounded growth in a long-lived server.
    if (this.history.length > 5000) this.history.splice(0, this.history.length - 5000);
    return dailyPnl;
  }

  getStatus({ portfolioValue, unrealizedGain = 0 }) {
    const dailyPnl = this.update({ portfolioValue, unrealizedGain });
    const peak = this.peakPortfolioValue ?? portfolioValue;
    const drawdown = peak ? (portfolioValue - peak) / peak : 0;
    const dailyLossHeadroom = -this.config.dailyLossLimit - dailyPnl;
    const drawdownHeadroom = -this.config.maxPortfolioDrawdown - drawdown;
    const dailyLossOk = dailyPnl > -this.config.dailyLossLimit;
    const drawdownOk = drawdown > -this.config.maxPortfolioDrawdown;
    return {
      timestamp: new Date().toISOString(),
      portfolioValue,
      peakPortfolioValue: peak,
      dailyAnchorValue: this.dailyAnchorValue,
      dailyPnl,
      drawdown,
      unrealizedGain,
      dailyLossLimit: this.config.dailyLossLimit,
      dailyLossHeadroom,
      maxDrawdown: this.config.maxPortfolioDrawdown,
      drawdownHeadroom,
      tradesToday: this.tradesToday,
      tradingAllowed: dailyLossOk && drawdownOk,
      dailyLossOk,
      drawdownOk,
    };
  }
}
