# Trading Bot Integration

The `trading_bot/` module is a JS port of the [`alpaca-trading-bot-complete`](../alpaca-trading-bot-complete) Python bot, wired directly into this Express server. All functionality runs in-process — no separate Python service is required.

## Modules

```
trading_bot/
├── index.js                  # Public exports
├── bot.js                    # TradingBot orchestrator
├── config.js                 # defaultBotConfig() — overridable via env vars
├── presets.js                # PRESETS, listPresets(), getPreset()
├── universe.js               # resolveUniverse({alpaca,readWatchlist}, mode, opts)
├── signals/
│   ├── technical.js          # RSI, MACD, mean-reversion, vol adjustment → score
│   └── news.js               # Alpaca news + keyword sentiment
├── risk/
│   ├── positionSizer.js      # Volatility-aware + Kelly helpers
│   └── portfolioMonitor.js   # Daily P&L, drawdown, headroom
└── execution/
    └── smartExecutor.js      # Market/limit routing, order splitting, history
```

## Universe modes — "all stocks and active ones"

`GET /api/bot/universe?mode=<mode>` resolves the ticker set for a run:

| Mode        | What it returns                                                                 |
| ----------- | ------------------------------------------------------------------------------- |
| `active`    | Union of `data/stock_watchlist.json` and current Alpaca positions (default)     |
| `watchlist` | Just the stock_watchlist.json symbols                                           |
| `positions` | Just the symbols currently held in the Alpaca account                           |
| `preset`    | A named bucket from `presets.js` (add `&preset=TECH_MEGA_CAP`)                  |
| `all`       | Every tradable US-equity Alpaca asset (thousands). Capped by `&maxSymbols=...`  |
| `scan`      | `all`, ranked by recent daily-bar dollar volume, trimmed to `topN`              |

## Endpoints

All live under the same Node server that already runs the dashboard:

- `GET /api/bot/config` — active config + available modes + preset names
- `GET /api/bot/presets` — preset names with their symbol lists
- `GET /api/bot/universe?mode=...&preset=...&topN=...&maxSymbols=...`
- `GET /api/bot/risk` — portfolio value, daily P&L, drawdown, trading-allowed flag
- `GET /api/bot/signal/:symbol?news=true|false` — full tech + news signal for one symbol
- `GET /api/bot/scan?mode=active&minScore=0.3&limit=50&news=false&concurrency=8`
  Scans the resolved universe. `mode=all` scans every tradable US equity (news disabled is recommended).
- `POST /api/bot/order` — place an order. Two body shapes:
  - Explicit: `{ symbol, qty, side, orderType, limitPrice?, timeInForce? }`
  - Signal-driven: `{ signal: <scan-result-item>, dryRun?: true }` — uses the position sizer + smart executor
- `GET /api/bot/orders/history` — last 50 orders placed by the bot

## Config (env vars)

All optional; sensible defaults match the Python BotConfig:

```
BOT_DAILY_LOSS_LIMIT=50        # $ hard stop on daily loss
BOT_MAX_DRAWDOWN=0.10          # 10% portfolio drawdown circuit breaker
BOT_MAX_POSITION_SIZE=0.05     # 5% of portfolio per position
BOT_WEIGHT_TECH=0.6
BOT_WEIGHT_NEWS=0.4
BOT_SIGNAL_THRESHOLD=0.5       # |score| > 0.5 triggers BUY/SELL
BOT_USE_LIMIT_ORDERS=true
BOT_LIMIT_OFFSET_PCT=0.01
BOT_LARGE_POSITION_USD=10000
BOT_LOOKBACK_DAYS=252
BOT_MIN_PRICE=5
BOT_MIN_VOLUME=1000000
BOT_TZ_OFFSET_HOURS=0          # shift local->ET for market-hours heuristic
```

Alpaca creds are the same ones the dashboard already uses:

```
ALPACA_API_KEY_ID=...
ALPACA_API_SECRET_KEY=...
ALPACA_PAPER=true              # set to "false" for live trading
```

## Dashboard panel

A **🤖 Trading Bot** card now lives in the Stocks tab. It lets you pick a universe (active / watchlist / positions / preset / scan / all), set top-N and minimum score, toggle news sentiment, and run a scan. Results are rendered as a ranked table with technical/news reasoning, and the risk tile shows portfolio value, daily P&L, drawdown, and trading-allowed state pulled from `/api/bot/risk`.

## Example usage

```bash
# Scan everything the user considers "active" (watchlist ∪ positions):
curl "http://localhost:3000/api/bot/scan?mode=active&minScore=0.3"

# Scan the top 100 most active equities on Alpaca:
curl "http://localhost:3000/api/bot/scan?mode=scan&topN=100"

# Scan *every* tradable US equity (news off — this is many requests):
curl "http://localhost:3000/api/bot/scan?mode=all&maxSymbols=2000&limit=50"

# Evaluate a single symbol:
curl "http://localhost:3000/api/bot/signal/AAPL"

# Place a dry-run order sized by the bot from a scan result:
curl -X POST -H 'Content-Type: application/json' \
  -d '{"dryRun": true, "signal": { "symbol":"AAPL","action":"BUY","price":180.0 }}' \
  http://localhost:3000/api/bot/order
```
