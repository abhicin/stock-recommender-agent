# Stock Recommender Agent

Generate stock and ETF recommendations from daily prices and Yahoo Finance headlines. The CLI never submits orders. Each installation uses its own credentials and recipients.

## First run

Install Node.js 22 or 24, open a terminal in the extracted folder and run

```sh
npm ci
npm run setup
```

Setup creates a private local `.env` and `data/stock_watchlist.json`. Running it again preserves existing files. Replace the sample symbols with your own and specify kind as stock or etf.

1. Generate an Alpaca paper account key pair in your Alpaca dashboard. Put the key ID in `APCA_API_KEY_ID` and secret in `APCA_API_SECRET_KEY` inside `.env`. Keep both local. Never share the configured folder or commit credentials.
2. Run `npm run preview` to fetch data and save `data/latest_recommendations.txt` without sending messages. Alpaca supplies split-adjusted IEX daily bars. IEX prices can differ from consolidated quotes. Both keys blank selects Yahoo Finance instead. Missing headlines leave technical signals in control.
3. Configure either or both channels below in `.env`. Leave unused fields at their defaults.
4. Run `npm run recommend` to generate and send once. For repeated delivery use `npm run recommend -- --every 30` while the computer stays awake. Stop with Ctrl+C. Without channels, results stay local.

## Delivery

**Email** — Set NOTIFY_EMAIL_TO, SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS. For Gmail use smtp.gmail.com, port 587, SMTP_SECURE=false (STARTTLS), your Gmail address and a Google app password. For implicit TLS use port 465 and SMTP_SECURE=true.

**SMS** — Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN from Twilio. Set TWILIO_FROM_NUMBER to an SMS-enabled Twilio number and NOTIFY_PHONE_TO to your recipient. Include + and country code on both. Trial accounts may require verified recipients. SMS is shortened to 1,500 characters and may incur multiple segment charges. Use email for complete reports.

Run `npm test` for offline checks. HTTP 401 usually indicates invalid Alpaca keys. Check feed access for 403. If every symbol fails, no new report is saved or sent. Check the timestamp before relying on a saved file.

## Trading modules

TradingBot.sizeAndPlace can submit real orders with a configured broker. Pass dryRun: true for previews. Sizing caps each order at the signal price and reduces size above 20% annualized volatility. Existing positions, pending orders and slippage can increase total exposure. Test with a paper account before considering live use.

The original server.js, prompts.js, kalshiSdk.js and standalone dashboard are empty placeholders. The integration guides describe functionality absent from this snapshot.
