# Changelog

## Unreleased

- Added signal alignment, optional conflict and watchlist risk/reward warnings, and weekly simulated performance by alignment.
- AI remains opt-in. Enabled reports show coverage and batch all eligible symbols by default. Set AI_MAX_TICKERS to 10 to retain the previous spending limit on ticker count.

## 1.2.0

**GitHub v1.2.0 adds optional AI research and a shorter market discovery report.** Existing forks can sync these changes without setting new variables. The v1.2.0 CLI includes optional AI and financial research. Scheduling and performance tracking remain GitHub Actions features.

### What changed

- **Market discovery** now ranks Strong and Potential Opportunities separately for stocks and ETFs. Each list defaults to three names, configurable from one to five. Your watchlist stays complete. Potential names are for monitoring only.
- **Email and Telegram** show color-coded trade levels, bold indicator labels and signed chart scores alongside the decision threshold. A score of +19 clears the +15 long threshold. It does not estimate a 19% probability of profit.
- **Optional AI commentary** adds market context from SPY, QQQ and IWM, ticker analysis and risk notes. Choose a provider and model. The model cannot change the underlying trading signals.
- **Optional retrieval** adds recent financial news, SEC filings and earnings disclosures with up to three dated source links per reviewed ticker.
- **Weekly simulated results** group reviewed closed trades by agreement with AI commentary. The new ranking weights are experimental.

### Getting started

[Review the setup guide](https://github.com/abhicin/stock-recommender-agent/blob/v1.2.0/README.md) or [read the methodology paper](https://github.com/abhicin/stock-recommender-agent/blob/v1.2.0/docs/algorithm.pdf). Run `preview` in GitHub Actions to see fictional data without sending messages. AI and retrieval default to off. Enabling them can incur provider charges and shares selected financial data with your chosen provider.

[Compare v1.1.0 and v1.2.0](https://github.com/abhicin/stock-recommender-agent/compare/v1.1.0...v1.2.0)

## 1.1.0

**Automated recommendation performance tracking is in beta.** This GitHub release adds optional tracking to scheduled reports. The npm CLI remains at v1.0.1.

- Follow GO LONG and GO SHORT recommendations from your watchlist and market discovery using five-minute Alpaca bars.
- Track entries, targets, stops and expirations. Ambiguous outcomes stay out of win rates.
- Receive a Friday summary at 5:30 p.m. New York time by email, Telegram or both. Compare simulated returns by source, direction and signal strength against a configurable benchmark such as SPY.
- Keep history in a separate private repository and export it to CSV.

[Set up tracking](https://github.com/abhicin/stock-recommender-agent/blob/v1.1.0/README.md#simulated-performance-tracking) and run `tracking-test` to verify storage and data access without sending notifications. Existing users who passed this check can keep their settings.

Tracking places no orders. Simulated returns exclude costs and slippage. Validation across live market sessions is still pending.

## 1.0.1

- Added npm installation instructions, a fictional report, credential requirements and JavaScript examples. Reporting behavior is unchanged.

## 1.0.0

- First packaged CLI and ES module API for stock and ETF reports.
- Added private local settings, offline preview, watchlist analysis, discovery and opt-in email and Telegram tests.
- Kept scheduled delivery in the GitHub repository and excluded order execution from the distribution.
