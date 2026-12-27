# Stock Agent

Generate a watchlist report using daily Yahoo Finance charts and headline sentiment. The CLI prints ETF and stock sections and saves data/latest_recommendations.txt. It does not submit orders.

## Quick start

Use Node.js 22 or 24. On first setup run

```sh
npm ci
cp data/watchlist.example.json data/stock_watchlist.json
npm test
npm run recommend
```

Edit the local watchlist to change symbols. Use `npm run recommend -- --every 30` for half-hour updates while awake. Copy .env.example to .env only to configure optional email or SMS delivery. Keep credentials and reports local.

Check the “Could not price” section for unavailable data. A provider redirect or outage can leave the report without usable prices.

## Trading modules

TradingBot.sizeAndPlace can submit real orders with a configured broker. Pass dryRun: true for previews. Sizing caps each order at the signal price and reduces size above 20% annualized volatility. Existing positions, pending orders and slippage can increase total exposure. Test with a paper account before considering live use.

The original server.js, prompts.js, kalshiSdk.js and standalone dashboard are empty placeholders. The integration guides describe functionality absent from this snapshot.
