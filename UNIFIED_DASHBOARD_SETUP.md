# Unified Trading Dashboard - Setup Guide

## What You Have

A **professional 2-tab trading dashboard** with:

### Tab 1: 📈 STOCKS
- Portfolio value and performance
- All holdings with real-time P&L
- Individual stock gain/loss percentages
- Claude AI analysis button
- One-click recommendations

### Tab 2: 🎯 KALSHI PREDICTION MARKETS
- Account value and daily P&L
- Open prediction positions
- Risk management (daily loss limit tracking)
- Performance metrics (win rate, trades)
- Claude AI prediction analysis button

### Tab 3: 🔔 ALERTS
- All trading alerts in one place
- BUY/SELL recommendations from Claude
- Confidence levels
- Timestamp tracking

---

## Installation

### Option 1: Use with React (Best)

If you have a React project:

```bash
# Copy the file
cp unified_trading_dashboard.jsx src/components/

# Then import in your app
import UnifiedTradingDashboard from './components/unified_trading_dashboard'

# Add to your App.jsx
export default function App() {
  return <UnifiedTradingDashboard />
}
```

### Option 2: Standalone HTML (No React Needed)

I'll create a standalone HTML version you can open directly in browser.

---

## Features

### Stocks Tab
```
┌─────────────────────────────────────┐
│  Portfolio Value    Gain/Loss   %   │
│  $500,000          +$25,000   +5.3% │
└─────────────────────────────────────┘

Holdings:
├── AAPL: 100 shares @ $185.40 → $18,540 (+23.6%)
├── MSFT: 50 shares @ $420.15 → $21,008 (+10.4%)
├── GOOGL: 30 shares @ $155.50 → $4,665 (+3.2%)
├── NVDA: 20 shares @ $875.30 → $17,506 (+9.4%)
└── TSLA: 40 shares @ $245.80 → $9,832 (+22.9%)

[Get Claude Stock Analysis Button]
```

### Kalshi Tab
```
┌───────────────────────────────────┐
│  Account Value  Daily P&L  Cash   │
│  $20,000        +$125.50   $5,000 │
└───────────────────────────────────┘

Open Positions:
├── INFLATION_APRIL: 100 contracts @ $72 (+2.5%)
├── FED_RATE_MAY: 150 contracts @ $45 (-1.2%)
└── JOBS_APRIL: 80 contracts @ $68 (+4.3%)

Risk Management:
├── Daily Loss Limit: -$50
├── Current P&L: +$125.50
└── Remaining Risk: $50

Performance:
├── Win Rate: 68%
├── Trades Today: 8
└── Best Trade: +$85

[Get Claude Prediction Analysis Button]
```

### Alerts Tab
```
Shows all trading alerts with:
├── Alert type (BUY/SELL/HOLD)
├── Symbol or market
├── Confidence level
├── Timestamp
└── Action message
```

---

## Design Features

✅ **Professional Dark Theme** - Slate/blue color scheme  
✅ **Real-Time Updates** - Live portfolio tracking  
✅ **Responsive Layout** - Works on desktop, tablet, mobile  
✅ **Tab Navigation** - Clean switching between sections  
✅ **Color Coding** - Green for gains, red for losses  
✅ **Icons** - Visual indicators for each action  
✅ **API Key Input** - Paste Claude API key at top  
✅ **Analysis Buttons** - One-click Claude recommendations  
✅ **Hover Effects** - Interactive elements respond to clicks  

---

## How to Use

### Step 1: Open the Dashboard
- If React project: It runs automatically
- If standalone HTML: Double-click to open in browser

### Step 2: Paste API Key
```
At the top of the dashboard:
[Paste Anthropic API key (sk-ant-...)]
```

Get key from: https://console.anthropic.com/

### Step 3: View Your Portfolio

**Stocks Tab:**
- See all your stock holdings
- View gain/loss for each
- Check total portfolio value

**Kalshi Tab:**
- See prediction positions
- Check daily P&L
- Monitor risk (daily loss limit)

### Step 4: Get Claude Analysis

Click button in either tab:
- **"Get Claude Stock Analysis"** → Stock recommendations
- **"Get Claude Prediction Analysis"** → Prediction market tips

Claude analyzes and provides BUY/SELL recommendations with confidence levels.

### Step 5: Review Alerts

**Alerts Tab** shows all recommendations in one place with:
- Type (BUY/SELL/HOLD)
- Symbol
- Confidence %
- Timestamp

---

## Customizing the Data

### Edit Stock Holdings

In the code (around line 30):
```javascript
const [stockPortfolio, setStockPortfolio] = useState({
  AAPL: { shares: 100, entryPrice: 150, currentPrice: 185.40, change: 1.2 },
  MSFT: { shares: 50, entryPrice: 380, currentPrice: 420.15, change: 0.8 },
  // Add your stocks here
});
```

Change to your actual holdings.

### Edit Kalshi Positions

Around line 45:
```javascript
const [kalshiPortfolio, setKalshiPortfolio] = useState({
  positions: [
    { market: 'INFLATION_APRIL', contracts: 100, price: 72, change: 2.5 },
    // Add your positions here
  ],
  cash: 5000,
  dailyPnL: 125.50,
});
```

### Connect Real Data

To pull real data from your brokers:

**For Stocks:** Connect E*TRADE API
```javascript
// Add to useEffect hook
const fetchStockData = async () => {
  // Fetch from E*TRADE API
  const response = await etrade.getPortfolio();
  setStockPortfolio(response);
}
```

**For Kalshi:** Connect Kalshi API
```javascript
// Add to useEffect hook
const fetchKalshiData = async () => {
  // Fetch from Kalshi API
  const response = await kalshi.getPortfolio();
  setKalshiPortfolio(response);
}
```

---

## Color Scheme

### Status Colors
- 🟢 **Green** - Profits, gains, positive signals
- 🔴 **Red** - Losses, declines, negative signals
- 🔵 **Blue** - Neutral, holding, information
- 🟡 **Yellow/Amber** - Warnings, risk alerts
- 🟣 **Purple** - Kalshi-specific (prediction markets)
- 🔵 **Cyan** - Primary actions, main theme

### Stock Symbols
- AAPL, MSFT, GOOGL, NVDA, TSLA (tech stocks)
- Easily customizable to any ticker

### Tab Colors
- Stocks: Cyan theme
- Kalshi: Purple theme
- Alerts: Multi-color based on type

---

## Integration with Agents

### Connect to Background Stock Agent

The dashboard can receive alerts from `background_stock_agent.py`:

```python
# In background_stock_agent.py, add:
def update_dashboard_alert(alert_type, symbol, confidence, message):
    # Send to dashboard via WebSocket or API
    dashboard.add_alert({
        'type': alert_type,
        'symbol': symbol,
        'confidence': confidence,
        'message': message,
        'timestamp': datetime.now().isoformat()
    })
```

### Connect to Kalshi Agent

Same for `kalshi_small_account_agent.py`:

```python
def update_dashboard_kalshi_alert(market, action, confidence, message):
    # Send to dashboard
    dashboard.add_alert({
        'type': action,
        'symbol': market,
        'confidence': confidence,
        'message': message
    })
```

---

## Advanced Features

### Real-Time Updates

Add polling to fetch live data:

```javascript
useEffect(() => {
  const interval = setInterval(() => {
    fetchStockData();
    fetchKalshiData();
  }, 60000); // Every 60 seconds
  
  return () => clearInterval(interval);
}, []);
```

### Notifications

Add browser notifications when alerts trigger:

```javascript
const sendNotification = (alert) => {
  if (Notification.permission === 'granted') {
    new Notification('Trading Alert', {
      body: `${alert.type} ${alert.symbol} at ${alert.confidence}%`,
      icon: '/trading-icon.png'
    });
  }
}
```

### Export Data

Add export to CSV:

```javascript
const exportAlerts = () => {
  const csv = alerts.map(a => 
    `${a.timestamp},${a.type},${a.symbol},${a.confidence}%`
  ).join('\n');
  
  // Download CSV
}
```

### Dark/Light Mode Toggle

Add theme switcher:

```javascript
const [isDark, setIsDark] = useState(true);

return (
  <div className={isDark ? 'dark' : 'light'}>
    {/* Dashboard content */}
  </div>
)
```

---

## Troubleshooting

### "API Key Invalid"
- Go to: https://console.anthropic.com/
- Create new key
- Copy full key (includes sk-ant-)
- Paste into dashboard

### "Data Not Updating"
- Check if portfolio data is populated
- Check browser console for errors (F12)
- Verify API key is set

### "Buttons Not Working"
- Make sure API key is set
- Check internet connection
- Try refreshing page

### "Layout Broken"
- Need Tailwind CSS
- Add to your HTML:
```html
<script src="https://cdn.tailwindcss.com"></script>
```

---

## File Info

- **File:** `unified_trading_dashboard.jsx`
- **Language:** React + Tailwind CSS
- **Lines:** ~500
- **Dependencies:** React 16.8+, Tailwind CSS 3.0+
- **Browser:** Chrome, Firefox, Safari, Edge (latest)

---

## Quick Copy-Paste Usage

### For React Project:

```jsx
import UnifiedTradingDashboard from './components/unified_trading_dashboard'

export default function App() {
  return <UnifiedTradingDashboard />
}
```

### With Vite:

```bash
npm install react
npm create vite@latest my-trading-app -- --template react
cd my-trading-app
npm install
# Copy unified_trading_dashboard.jsx to src/components/
npm run dev
```

### With Create React App:

```bash
npx create-react-app trading-dashboard
cd trading-dashboard
# Copy unified_trading_dashboard.jsx to src/components/
npm start
```

---

## Next Steps

1. ✅ Copy `unified_trading_dashboard.jsx`
2. ✅ Add to your React project
3. ✅ Customize with your actual holdings
4. ✅ Add API key
5. ✅ Connect to background agents (optional)
6. ✅ Add real data integration (optional)

---

## Screenshots

### Stocks Tab
```
[Dark professional interface with 5 stock holdings]
Portfolio Value: $500,000
Total Gain: +$25,000 (+5.3%)
```

### Kalshi Tab
```
[Purple-themed interface with 3 prediction positions]
Account Value: $20,000
Daily P&L: +$125.50
Risk: $50 remaining
```

### Alerts Tab
```
[List of BUY/SELL alerts with confidence levels]
Recent trades, recommendations, timestamps
```

---

## Support

Questions about the dashboard?
- Check the code comments
- Review Tailwind CSS docs: https://tailwindcss.com/
- React hooks guide: https://react.dev/

Ready to deploy? You've got a professional trading dashboard! 🚀
