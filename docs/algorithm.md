# How a recommendation takes shape

Stock Recommender Agent   /   Methodology and worked examples

The agent asks three separate questions. Which way does the chart point? Does the setup justify its risk? What context might change a reader’s interpretation? Each has a different answer in the report.

## 01   Build the chart score

Start with at least 50 chronological daily closes. For each symbol the agent combines three signed inputs. Positive values favor a long position. Negative values favor a short position.

- Momentum, 35%. RSI measures the balance of recent gains and losses over 14 periods. From 30 through 70, use (RSI − 50) / 50. Below 30 use +0.5. Above 70 use −0.5. The sharp reversal at each boundary is intentional in the formula.
- Mean reversion, 35%. Divide the close by its 50-session simple moving average and subtract one. Keep this decimal deviation within ±5%. Beyond +5% use −0.6. Below −5% use +0.6.
- Trend, 30%. MACD subtracts the 26-period exponential moving average from the 12-period average. Compare MACD to its nine-period exponential average. Above gives +0.6, below gives −0.6 and equality gives zero.

> Raw score = 0.35 × momentum + 0.35 × reversion + 0.30 × trend

## 02   Adjust for volatility

The agent annualizes the rolling 30-period standard deviation of daily returns by multiplying it by the square root of 252. Its reference is the 20th percentile of available rolling volatility for this symbol.

Above 1.5 times that reference, halve the raw score. Below half the reference, multiply by 1.5. Otherwise leave it unchanged. A missing or zero reference also leaves the score unchanged. Limit the result to the range from −1 to +1.

## 03   Read the direction

At +0.15 or higher the chart indicates GO LONG. At −0.15 or lower it indicates GO SHORT. Between those values it indicates WAIT. Strength is the absolute adjusted score times 100, rounded to a whole number. It measures signal magnitude. It cannot tell you the probability of a gain.

---
# One chart, two possible outcomes

A fictional example   /   How a headline can change the final label

Suppose a stock closes at $102. Its 50-session average is $100, RSI is 60 and MACD sits above its signal line. Volatility is in the ordinary range. The arithmetic below uses the same weights as the engine.

## Work through the calculation

- Momentum contributes 0.35 × (60 − 50) / 50 = +0.070.
- Mean reversion contributes 0.35 × (102 / 100 − 1) = +0.007.
- Trend contributes 0.30 × 0.60 = +0.180.

> Total = +0.257. The initial signal is GO LONG with strength 26/100.

If volatility rises above the high threshold, the same inputs produce +0.1285. That falls inside WAIT. The engine makes this comparison before rounding the displayed strength.

## What happens when headlines disagree?

The watchlist looks for up to three Yahoo Finance headlines with descriptions. For each item it counts bullish and bearish keyword matches. Each listed term counts once if present as a substring. Subtract bearish matches from bullish matches and divide by the total matches. An item with no matches scores zero. Average the item scores.

A score above +0.15 is bullish. Below −0.15 it is bearish. Other scores are mixed. Missing headlines are marked unavailable. If news opposes an actionable chart signal with absolute sentiment of at least 0.30, the final signal becomes WAIT.

> With news at −0.40, the example becomes WAIT. Chart strength stays at 26/100. No short signal is created by the news.

## Why the report order can look different

With headlines, the default watchlist ranking score is 60% chart plus 40% news, bounded to ±1. The example ranks at 0.6 × 0.257 + 0.4 × (−0.40) = −0.0058. The watchlist sorts by absolute ranking score within the displayed groups. Without headlines it uses the chart score alone.

Keywords miss context. A headline about a “record loss” can trigger terms with opposite signs. The optional AI view gives a separate interpretation while the published rule stays reproducible.

---
# From a signal to a risk plan

Price levels   /   Market discovery   /   Simulated execution

## Estimate entry, target and stop

Support and resistance are the lowest low and highest high over 20 sessions. Average true range (ATR) averages the last 14 true ranges. Each range is the largest of the high minus low and the two absolute gaps from the previous close to the high or low. The fallback range is 2% of price.

Long entries favor nearby support or a pullback of half an ATR. Targets favor resistance more than 0.3% above price, otherwise two ATR above price. Short entries use resistance capped at one ATR above price, or the current price. Short targets favor nearby support or a two-ATR decline.

Stops sit 1.5 ATR below a long entry or above a short entry. Required ordering is stop below entry below target for longs, reversed for shorts. Reward divided by risk uses absolute distances from the planned entry.

> At $100 entry, $108 target and $2 ATR, a long stop is $97. The ratio is 8 / 3 = 2.67. Entering at $102 with unchanged exits reduces it to 6 / 5 = 1.20.

## Why discovery is more selective

Market discovery excludes the watchlist. By default, eligible listings need price above $1, average volume above one million shares over the prior 20 sessions, current volume above 1.5 times that average and turnover of at least $5 million.

Strong candidates need at least two units of reward per unit of risk by default. Longs require RSI above 50 through 70, MACD above its signal and price above the 20-day average. Shorts require RSI from 30 to below 50 and the opposite MACD and price comparisons. Conflicting news can disqualify a candidate. Monitoring lists do not count as recommendations.

## What the tracker measures

The private tracker uses regular-session five-minute bars starting at or after issuance. By default an entry expires after three eligible sessions. A position times out at the end of its tenth session including entry. Gaps can change simulated fills. Unclear intrabar ordering is marked ambiguous.

Win rate is the fraction of priced closures with positive returns, including timed exits. The tracker compares matched bar intervals with a long benchmark such as SPY. Missing data, splits, liquidity, trading costs and short borrow constraints can make real outcomes differ substantially.

---
# Reading the AI commentary

Optional interpretation   /   Market sentiment   /   Evaluation

## What the model sees

AI is off by default. When enabled, the agent selects up to ten actionable symbols by absolute chart score across the watchlist and strong discoveries. It sends a single batch containing prices, indicators and, if enabled, a short headline excerpt for each selected ticker. Users choose their provider and model.

AI sentiment can be bullish, bearish, mixed or neutral. Each view includes a brief reason and optionally a risk. A model cannot replace the chart score, change an entry, adjust a stop or submit an order through this integration. Unusable output leaves the original report available.

## What “market sentiment” means here

The model interprets daily and 20-session price changes across three exchange-traded funds. SPY tracks large US companies in the S&P 500. QQQ tracks the Nasdaq-100. IWM tracks small companies in the Russell 2000. When enabled, recent proxy headlines can add context.

At least two proxies must share the most recent available date. Scheduled runs require the report session. A manual run may include an incomplete day. Headlines are retrieved at run time and may refer to events after the price session.

> Example only. SPY gains 0.4%, QQQ gains 1.0% and IWM falls 0.9%. A mixed interpretation could reflect strength concentrated in large growth companies while smaller companies lag.

These funds overlap. They cannot measure all stocks, investor positioning or survey sentiment. Prices can reflect many causes. Verify a model’s explanation against the underlying data before drawing conclusions.

## How to evaluate the extra commentary

For tracked closures with ticker commentary, weekly summaries group returns by agreement. Bullish with long or bearish with short counts as aligned. The opposite pairing counts as opposed. Neutral and mixed are inconclusive. Missing opinions are excluded from these groups.

Compare sample sizes, market regimes and holding intervals. The selection favors stronger chart signals, and groups may pool different models. A higher average in one group alone cannot establish that using AI improved outcomes. The tracker does not retrain the algorithm.

## Implementation references

See trading_bot/signals/technical.js, news.js and levels.js for indicators and prices. The decision rules live in trading_bot/recommend.js, discovery.js and insights.js. See trading_bot/ai.js for commentary and performance/model.js for simulated outcomes. Research use only.

---
# How financial evidence is selected

Phase 6   /   Retrieval-augmented generation (RAG)

When AI and retrieval are both enabled, the agent looks up documents before requesting commentary. The initial chart score determines the shortlist. The model cannot promote an unselected ticker, change the calculated levels or place a trade.

## 01   Select evidence for each ticker

News comes from the ticker’s existing feed. The agent keeps dated items with HTTPS links, removes duplicate URLs and drops future or stale stories. The default maximum age is seven days. Headlines and short summaries are available to the model. Retrieval does not read full articles behind the links.

For stocks, an optional SEC lookup maps the ticker to the issuer’s Central Index Key. The agent checks recent EDGAR submissions for a 10-Q, 10-K or 8-K and separately looks for Item 2.02 earnings announcements. It follows a recognizable earnings exhibit link where possible. The age limit is 400 days for annual filings and 120 days for other filings.

## 02   Rank short passages

Within the first four megabytes of a filing, the agent strips markup and scores short passages by the variety of financial terms they contain, with a bonus for percentages. Terms include revenue, earnings, guidance, liquidity and risk. This lightweight ranking may pick a generic disclosure or miss a later table.

> The newest eligible news item takes priority. Available filings follow, then additional news up to five documents per ticker. The model receives source IDs, dates, document types and excerpts.

## 03   Check the linked evidence

The model is instructed to treat retrieved text as untrusted data. It returns source IDs alongside commentary. The report checks the IDs against that ticker’s retrieved set and builds up to three links from the original URLs. An unknown ID invalidates that ticker’s commentary. A valid ID alone does not prove that a passage supports the conclusion.

If a source is missing, the report can use remaining evidence or indicators alone. A missing citation should never be interpreted as evidence of a positive or negative development. Check the dates, filing period and surrounding context before relying on a claim.

## Privacy and scope

The SEC receives the configured contact address in the request header. The model receives selected financial excerpts. This retrieval path does not query personal performance history. See trading_bot/retrieval.js for source selection and trading_bot/ai.js for the model request.
