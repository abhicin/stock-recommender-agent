/**
 * Turn a daily OHLC chart into a buy price and a sell price.
 * Support and resistance are the low and high of the last 20 sessions.
 * ATR keeps the two prices from sitting on top of each other.
 */

function atr(bars, period = 14) {
  if (!bars || bars.length < period + 1) return null;
  const trs = [];
  for (let i = 1; i < bars.length; i++) {
    const h = bars[i].h;
    const l = bars[i].l;
    const pc = bars[i - 1].c;
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

function roundPx(n, ref) {
  const d = ref >= 1 ? 2 : 4;
  return Number(Number(n).toFixed(d));
}

export function chartLevels(bars) {
  const list = Array.isArray(bars) ? bars : [];
  if (!list.length) return null;
  const price = list[list.length - 1].c;
  const window = list.slice(-20);
  const support = Math.min(...window.map((b) => b.l));
  const resistance = Math.max(...window.map((b) => b.h));
  const range = atr(list) || price * 0.02;
  return { price, support, resistance, atr: range };
}

/**
 * GO LONG: buy a pullback, sell into resistance.
 * GO SHORT: sell (short) into resistance, buy (cover) near support.
 * WAIT uses the same long-style levels so every line still has both prices.
 */
export function entryTargets({ stance, price, support, resistance, atr: range }) {
  const a = range > 0 ? range : price * 0.02;
  let buyAt;
  let sellAt;

  if (stance === "GO SHORT") {
    sellAt = resistance > price ? Math.min(resistance, price + a) : price;
    buyAt = support < price ? Math.max(support, price - 2 * a) : price - 2 * a;
    if (!(buyAt < sellAt)) buyAt = sellAt - a;
  } else {
    const pullback = price - 0.5 * a;
    const roomToSupport = price > 0 ? (price - support) / price : 1;
    if (support < price && roomToSupport < 0.06) buyAt = Math.max(support, pullback);
    else buyAt = Math.min(price, pullback);
    sellAt = resistance > price * 1.003 ? resistance : price + 2 * a;
    if (!(sellAt > buyAt)) sellAt = buyAt + a;
  }

  return { buyAt: roundPx(buyAt, price), sellAt: roundPx(sellAt, price) };
}
