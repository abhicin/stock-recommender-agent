import test from "node:test";
import assert from "node:assert/strict";
import { TradingBot, calculatePositionShares, generateTechnicalSignal } from "../trading_bot/index.js";

const size = overrides => calculatePositionShares({
  config: { maxPositionSize: 0.05 }, action: "BUY", currentPrice: 10,
  portfolioValue: 10000, cashAvailable: 10000, ...overrides,
});

test("low volatility cannot raise the order cap", () => {
  assert.equal(size({ volatility: 0.01 }), 50);
  assert.equal(size({ volatility: 0.4 }), 25);
  assert.equal(size({ cashAvailable: 29 }), 2);
});

test("invalid inputs prevent orders", () => {
  for (const input of [{ cashAvailable: NaN }, { currentPrice: Infinity },
    { portfolioValue: -1 }, { config: {} }, { volatility: NaN }, { action: "HOLD" }])
    assert.equal(size(input), 0);
});

test("dry run uses annualized volatility from daily bars", async () => {
  const technical = generateTechnicalSignal(Array.from({ length: 80 }, (_, i) => ({ c: i % 2 ? 104 : 100 })));
  const vol = technical.details.annual_volatility;
  assert.ok(vol > 0.5 && vol < 0.8);
  const bot = new TradingBot({ alpaca: { getAccount: async () => ({ equity: "10000", cash: "10000" }) } });
  bot.config.maxPositionSize = 0.05;
  const result = await bot.sizeAndPlace({ dryRun: true, signal: { symbol: "TEST", action: "BUY", price: 10, technical } });
  assert.equal(result.qty, Math.floor(50 * 0.2 / vol));
});
