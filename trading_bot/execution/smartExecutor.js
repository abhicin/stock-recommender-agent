/**
 * Smart order executor — JS port of execution/smart_executor.py.
 *
 * Chooses between market and limit orders based on market hours and order
 * size, splits large orders into volume-aware chunks, and records execution
 * history in memory for the dashboard to surface.
 */

function marketHoursStatus(now = new Date()) {
  // Very rough local-time heuristic; callers on a non-ET host should set
  // process.env.BOT_TZ_OFFSET_HOURS to align, or rely on Alpaca's clock API
  // via the orchestrator.
  const offset = Number(process.env.BOT_TZ_OFFSET_HOURS || 0);
  const t = new Date(now.getTime() + offset * 3600 * 1000);
  const hour = t.getHours();
  const minute = t.getMinutes();
  const mins = hour * 60 + minute;
  return {
    preMarket: mins >= 4 * 60 && mins < 9 * 60 + 30,
    regularHours: mins >= 9 * 60 + 30 && mins < 16 * 60,
    afterHours: mins >= 16 * 60 && mins < 20 * 60,
    closed: mins < 4 * 60 || mins >= 20 * 60,
    currentTime: t.toISOString(),
  };
}

export class SmartExecutor {
  constructor(alpaca, config) {
    this.alpaca = alpaca;
    this.config = config;
    this.history = [];
    this.totalOrders = 0;
  }

  determineOrderType({ side, qty, currentPrice }) {
    const hours = marketHoursStatus();
    const est = qty * currentPrice;
    const large = this.config.largePositionUsd;

    if (hours.regularHours && est < large) {
      return { orderType: "market", reasoning: "Regular hours, small position" };
    }
    if (hours.regularHours && est >= large) {
      const offset = this.config.limitOrderOffsetPct;
      const limit = side.toUpperCase() === "BUY"
        ? currentPrice * (1 - offset)
        : currentPrice * (1 + offset);
      return {
        orderType: "limit",
        limitPrice: Number(limit.toFixed(2)),
        reasoning: "Large position during regular hours",
      };
    }
    const offset = this.config.limitOrderOffsetPct * 2;
    const limit = side.toUpperCase() === "BUY"
      ? currentPrice * (1 - offset)
      : currentPrice * (1 + offset);
    return {
      orderType: "limit",
      limitPrice: Number(limit.toFixed(2)),
      timeInForce: "opg",
      reasoning: "Outside regular hours — limit order",
    };
  }

  splitOrder({ qty, dailyVolume }) {
    const maxPerOrder = Math.max(100, Math.floor((dailyVolume || 0) * 0.05));
    if (!maxPerOrder || qty <= maxPerOrder) return [qty];
    const chunks = [];
    let remaining = qty;
    while (remaining > 0) {
      const chunk = Math.min(remaining, maxPerOrder);
      chunks.push(chunk);
      remaining -= chunk;
    }
    return chunks;
  }

  async placeOrder({
    symbol,
    qty,
    side,
    orderType = "market",
    limitPrice,
    timeInForce = "day",
  }) {
    if (!this.alpaca) throw new Error("Alpaca not configured");
    const q = Math.floor(Number(qty));
    if (!Number.isFinite(q) || q <= 0) {
      throw new Error(`Invalid order qty: ${qty}`);
    }
    const sd = String(side || "").toLowerCase() === "buy" ? "buy" : "sell";
    const payload = {
      symbol: String(symbol).toUpperCase(),
      qty: q,
      side: sd,
      type: orderType,
      time_in_force: timeInForce,
    };
    if (orderType === "limit") {
      if (!Number.isFinite(Number(limitPrice))) {
        throw new Error("limit order requires limitPrice");
      }
      payload.limit_price = Number(limitPrice);
    }
    const order = await this.alpaca.createOrder(payload);
    const record = {
      orderId: order?.id || null,
      clientOrderId: order?.client_order_id || null,
      symbol: payload.symbol,
      qty: q,
      side: sd,
      orderType,
      limitPrice: payload.limit_price || null,
      timeInForce,
      submittedAt: new Date().toISOString(),
      status: order?.status || "submitted",
    };
    this.history.push(record);
    if (this.history.length > 1000) this.history.splice(0, this.history.length - 1000);
    this.totalOrders += 1;
    return record;
  }

  async cancelOrder(orderId) {
    if (!this.alpaca) throw new Error("Alpaca not configured");
    return this.alpaca.cancelOrder(orderId);
  }

  getStats() {
    return {
      totalOrders: this.totalOrders,
      recentHistory: this.history.slice(-50),
    };
  }
}

export { marketHoursStatus };
