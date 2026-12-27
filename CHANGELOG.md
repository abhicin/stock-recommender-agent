# Changelog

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
