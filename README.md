# Stock Recommender Agent

Generate stock and ETF recommendations from daily prices and Yahoo Finance headlines. The CLI never submits orders. Each installation uses its own credentials and recipients.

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
