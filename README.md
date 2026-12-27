# Stock Recommender Agent

Generate stock and ETF recommendations from daily prices and Yahoo Finance headlines. The CLI never submits orders. Each installation uses its own credentials and recipients.

## Daily reports

The original repository targets **8:30 a.m. and 4:30 p.m. America/New_York** each weekday, including early-close days. GitHub Actions may start late. The agent checks the Alpaca trading calendar, skips holidays and excludes symbols missing that session’s daily bar. Calendar failures or no usable prices stop delivery. The schedule requires Alpaca keys, a private watchlist and both delivery channels. Forks must opt in with the Actions variable `ENABLE_DAILY_REPORT=true`. Use **calendar-test** to check calendar access without sending anything.

## Market discovery

Morning reports use the previous trading session’s completed bars and refresh news at run time. These prices are not premarket quotes. Afternoon reports require the current session’s bar. Your watchlist uses IEX and Yahoo headlines. Scheduled and manual live reports with Alpaca credentials also scan for new ideas outside the watchlist, even when some watchlist symbols have no prices.

- The scanner requests active, tradable US exchange listings in batches. OTC, warrants, rights, units and preferred listings are filtered using exchange and name fields. ETF classification uses name matching and may miss some funds.
- Discovery uses delayed consolidated SIP bars where available. An access denial falls back to IEX, whose volume covers only one exchange. Each report identifies the feed, date, coverage, liquidity count and number of matches.
- Set the Actions variable `MIN_STOCK_PRICE` to change the default strict cutoff of $1. The latest close must exceed it. Require at least 50 daily bars, prior 20-session average volume over 1 million shares, latest volume over 1.5 times that average and closing price times volume of at least $5 million.
- Long candidates require RSI above 50 through 70, MACD above its signal and close above SMA20. Shorts require RSI from 30 to below 50, MACD below its signal and close below SMA20. Both require estimated reward of at least twice the risk. Alpaca headlines from the last 48 hours are checked for conflicting sentiment. Missing headlines are marked unavailable.
- Each symbol appears once. ETFs take priority, then stocks at or below $5, then bullish breakout candidates within 2% of or above the prior 20-session high, then other bullish and bearish stocks. Up to five per group are ranked by technical strength with relative volume breaking ties. Empty groups are omitted. A short signal does not verify borrow availability.
- **Strong Opportunities** lists selected tickers under their strategy groups. **Emerging Opportunities** lists technically aligned liquidity passers with risk/reward of at least 1:1.5 but below 1:2. **Stocks to Watch** includes the remaining unselected liquidity passers, including ETFs. The latter two lists are for monitoring only, with up to 50 tickers each by relative volume grouped by the first exclusion reason. News may not have been checked for these tickers.
- Select **scan-test** for aggregate coverage without reading the watchlist or sending notifications. This check includes every eligible symbol. Actual reports exclude your watchlist. A scanner outage produces a watchlist-only report with a warning.

## Reading the signals

- **GO LONG** means the technical score reached +0.15. Entry is the estimated buy level.
- **GO SHORT** means the score reached −0.15 or lower. Entry is the estimated short sale and the target is the cover price. Short losses can be unlimited.
- **WAIT** means the score is between thresholds or opposing headline sentiment reached 0.30 in magnitude. Monitor the 20-session price range. A breakout alone does not trigger a trade.

Strength is the absolute technical score times 100, rounded. The model weights RSI momentum at 35%, deviation from the 50-day average at 35% and MACD trend at 30%, then adjusts for volatility. SMA20 provides context. Keyword sentiment can veto a signal. Missing news leaves the chart in control.

The illustrative stop sits 1.5 times the 14-session average true range from entry, below longs or above shorts. Risk/reward compares the estimated loss to the estimated gain, before fees, gaps and slippage. No orders are placed. These estimates are uncalibrated and do not guarantee returns.

## Manual GitHub Actions test

Manual runs use the main branch and are independent of the daily schedule. To use your own account, fork this repository, enable Actions in your fork and add your own secrets there. A downloaded ZIP can run the local commands below.

1. Open **Actions → Stock Recommendations Agent → Run workflow**. Select **main** and **preview**. The public log shows fictional examples only. You can also run `node manual.js preview` locally after installation.
2. In **Settings → Secrets and variables → Actions → New repository secret**, create each of the five secrets below separately. Enter raw values without quotes. Never put credentials or tickers into workflow inputs.
3. Select **sample** and run once. This sends a fictional HTML email and short Telegram message. Check both destinations and spam. If either service fails, check its settings before retrying. To retry just the fictional email, select **email-test**. This skips Telegram and market data. For SMTP 535, check that SMTP_USER is the full Gmail address and SMTP_PASS is a Google app password for that account.
4. When ready, configure the private watchlist and choose **live** to send one real market report. No orders are submitted.

| Secret | Value |
| --- | --- |
| SMTP_USER | Your Gmail address |
| SMTP_PASS | Google app password for this app, created after enabling two-step verification |
| NOTIFY_EMAIL_TO | Your receiving address |
| TELEGRAM_BOT_TOKEN | Create your own bot with /newbot in [BotFather](https://t.me/BotFather) |
| TELEGRAM_CHAT_ID | Numeric ID of your private chat with the bot |

Open your new Telegram bot, press Start and send a message. To find your chat ID, run this in a private Bash terminal with curl and Python 3. The prompt hides the token. Match the username to your account. This assumes a new bot without a webhook.

```bash
read -rsp 'Bot token: ' TOKEN
printf 'url = "https://api.telegram.org/bot%s/getUpdates"\n' "$TOKEN" | curl -fsS --config - | python3 -c 'import json,sys
for item in json.load(sys.stdin)["result"]:
    chat = item.get("message", {}).get("chat", {})
    if chat.get("type") == "private": print(chat.get("username"), chat["id"])'
unset TOKEN
```

For other mail providers set **SMTP_HOST** and **SMTP_PORT** as secrets. Defaults are smtp.gmail.com and 587. Use port 465 for implicit TLS.

**Live only** — Add **STOCK_WATCHLIST** as one JSON secret such as `[{"symbol":"SPY","kind":"etf"},{"symbol":"AAPL","kind":"stock"}]`. Add **APCA_API_KEY_ID** and **APCA_API_SECRET_KEY** for Alpaca, or leave both unset to use Yahoo. The report step logs delivery status only and uploads no artifacts. Your symbols are sent to the market data and news providers and the report goes to the configured recipients. Only give repository write access to people you trust with workflow secrets.

The local equivalent after setup is `node --env-file=.env manual.js sample` or `node --env-file=.env manual.js live`. Set SMTP_HOST explicitly locally. These commands require both channels. The original `npm run recommend` uses the local watchlist and supports email and SMS separately.

## 1. Install

Each user supplies their own credentials. The public repository contains a blank [.env.example](.env.example) template. No shared API keys are provided.

Install [Node.js](https://nodejs.org/) 22 or 24. Download and extract the GitHub ZIP, or clone the project with Git.

```sh
git clone https://github.com/abhicin/stock-recommender-agent.git
cd stock-recommender-agent
```

From the project folder run

```sh
npm ci
npm run setup
```

Setup creates `.env` beside `package.json` and a local `data/stock_watchlist.json`. Running setup again preserves existing files. Edit the watchlist using the [sample format](data/watchlist.example.json). Use `stock` or `etf` for each symbol’s kind.

## 2. Connect your Alpaca account

1. Sign in to the [Alpaca dashboard](https://app.alpaca.markets/), select your paper trading account and generate a key pair in the API Keys section. Save the secret when it appears.
2. Open **.env** in a local text editor. Fill in the two lines below after the equals signs. Keep `.env.example` blank.

```dotenv
APCA_API_KEY_ID=
APCA_API_SECRET_KEY=
```

3. Save the file and run `npm run preview`. This fetches prices and writes `data/latest_recommendations.txt` without sending messages or placing trades. Restart any running agent after editing settings.

Alpaca supplies split-adjusted IEX daily bars. IEX prices can differ from consolidated quotes. Leaving both fields blank selects Yahoo Finance. Supplying only one field stops the run. Missing headlines leave technical signals in control.

**Protect your credentials.** Git ignores `.env`, local watchlists and generated reports. A manually zipped working folder can still include them. Share the GitHub link or GitHub source ZIP. Keep secrets out of source files, issues, screenshots and logs. If a key leaks, revoke it at the provider and replace it locally. Environment variables already set in your shell take precedence over `.env`.

## 3. Configure optional delivery

Edit the same local `.env` for email, SMS or both. Leave unused fields at their defaults. With neither channel configured, output stays local.

**Email** — Set NOTIFY_EMAIL_TO, SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS. For Gmail use smtp.gmail.com, port 587, SMTP_SECURE=false (STARTTLS), your Gmail address and a Google app password. For implicit TLS use port 465 and SMTP_SECURE=true.

**SMS** — Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN from Twilio. Set TWILIO_FROM_NUMBER to an SMS-enabled Twilio number and NOTIFY_PHONE_TO to your recipient. Include + and country code on both. Trial accounts may require verified recipients. SMS is shortened to 1,500 characters and may incur multiple segment charges. Use email for complete reports.

## 4. Run the agent

| Command | Result |
| --- | --- |
| `npm run preview` | Generate a local report without delivery |
| `npm run recommend` | Generate once and send to configured recipients |
| `npm run recommend -- --every 30` | Send immediately and every 30 minutes while awake. Stop with Ctrl+C |

Run `npm test` for offline checks. HTTP 401 usually indicates invalid Alpaca keys. Check feed access for 403. If every symbol fails, no new report is saved or sent. Check the timestamp before relying on a saved file.

## Trading modules

TradingBot.sizeAndPlace can submit real orders with a configured broker. Pass dryRun: true for previews. Sizing caps each order at the signal price and reduces size above 20% annualized volatility. Existing positions, pending orders and slippage can increase total exposure. Test with a paper account before considering live use.

The original server.js, prompts.js, kalshiSdk.js and standalone dashboard are empty placeholders. The integration guides describe functionality absent from this snapshot.
