# Stock Recommender Agent

[![npm version](https://img.shields.io/npm/v/stock-recommender-agent)](https://www.npmjs.com/package/stock-recommender-agent)
[![Monthly downloads](https://img.shields.io/npm/dm/stock-recommender-agent)](https://www.npmjs.com/package/stock-recommender-agent)
[![MIT license](https://img.shields.io/badge/license-MIT-green)](https://github.com/abhicin/stock-recommender-agent/blob/main/LICENSE)

Review US stocks and ETFs from your terminal or get scheduled reports by email and Telegram. The agent explains each signal using trend, momentum and news sentiment. Market discovery screens for unusual activity beyond your watchlist and excludes tickers you already follow.

**For research and education only.** The npm package cannot place orders. Signals can be wrong and market data can be delayed. You can lose money, including more than your initial investment when shorting.

## What’s new in v1.3.0

The report now shows where AI agrees or conflicts with chart signals. AI stays off by default. When enabled, it reviews eligible symbols in batches of ten and reports coverage. Set `AI_MAX_TICKERS=10` to keep the previous cap and limit API costs.

Use the [GitHub Actions setup](#fork-and-try-it-for-free) for the latest scheduled reports. The v1.3.0 CLI includes ranked discovery, optional AI commentary and financial source retrieval. Scheduling and private performance tracking run through GitHub Actions.

| Report section | What to expect |
| --- | --- |
| [Market sentiment](#optional-ai-analysis-and-market-sentiment) | Optional AI commentary on SPY, QQQ and IWM |
| My watchlist | All configured ETFs and stocks, with unavailable symbols identified separately |
| [Strong Opportunities](#market-discovery) | Up to three ETFs and three stocks with entry, target, stop-loss and risk/reward |
| [Potential Opportunities](#market-discovery) | Up to three ETFs and three stocks to monitor, each with a reason |

The four [discovery limits](#repository-variables) are optional and accept 1–5 each. [AI analysis](#optional-ai-analysis-and-market-sentiment) and [news and SEC retrieval](#financial-research-and-source-links) default to off. Existing users can keep their configured settings.

**Example from a fictional notification** · 🟢 **DEMO — GO LONG**

**Chart score** +19 · **Long threshold** +15

The score clears the long threshold by four points. It measures chart direction and magnitude. [Read the methodology](https://github.com/abhicin/stock-recommender-agent/blob/main/docs/algorithm.pdf) for worked examples.

## Architecture

GitHub Actions runs the code from your fork. The local CLI and JavaScript API use the same Node.js analysis modules. The rules engine generates the signal before any AI request, so a report can still run when AI is disabled or unavailable.

![Stock Recommender Agent architecture showing the rules engine, optional AI research, report delivery and private tracking](https://raw.githubusercontent.com/abhicin/stock-recommender-agent/main/docs/architecture.png)

Dashed arrows show optional steps. After a scheduled report reaches at least one delivery channel, the tracker can record signals in a private GitHub repository and evaluate simulated outcomes against later market data.

[Full-size PNG](https://raw.githubusercontent.com/abhicin/stock-recommender-agent/main/docs/architecture.png) · [Editable SVG](https://github.com/abhicin/stock-recommender-agent/blob/main/docs/architecture.svg) · [Signal methodology](https://github.com/abhicin/stock-recommender-agent/blob/main/docs/algorithm.md)

## Try a sample report

With **Node.js 22 or newer**, run the preview without an account or API keys. After npm downloads the package, the preview runs offline and sends no messages.

```sh
npx stock-recommender-agent preview
```

Here is an excerpt with fictional prices.

```text
🟢 DEMO — GO LONG
Last $102 · News bullish
Entry  Target  Stop-loss  R:R
$100   $108    $97        1:2.67
Chart score +36 · Long threshold +15
RSI(14) 61 · MACD 1.4 vs signal 1.1 · SMA20 $101 · SMA50 $99
Uptrend near support
```

DEMO’s planned entry risks $3 per share for a potential $8 gain. The ratio uses the $100 entry, so buying at the displayed $102 price would change the calculation. Strength measures the chart signal, not the probability of a profit. [Read the signal definitions](#reading-the-signals) or [look up an indicator](#indicator-glossary).

## Install the command line tool

```sh
npm install --global stock-recommender-agent
stock-agent init
stock-agent recommend
```

Both `stock-agent` and `stock-recommender-agent` run the same commands. For automated delivery, [set up GitHub Actions](#fork-and-try-it-for-free) without installing the CLI.

| Command | What happens | What you need |
| --- | --- | --- |
| `stock-agent init` | Create your watchlist and enter optional credentials | Stock and ETF symbols, or accept the defaults |
| `stock-agent config` | Print the settings file location | No credentials |
| `stock-agent recommend AAPL MSFT` | Print a report for these symbols. Omit them to use your watchlist. | Internet access. Without Alpaca keys the agent tries Yahoo Finance. |
| `stock-agent scan` | Print market discoveries outside your saved watchlist | Alpaca key ID and secret |
| `stock-agent test-email` | Send a fictional report by email | Gmail address, app password and recipient |
| `stock-agent test-telegram` | Send a fictional report to your chat | Telegram bot token and chat ID |

### Keep your credentials private

Use your own accounts. Skip any channels you do not use during setup. See [provider setup](#required-and-optional-settings) for Gmail app passwords, Telegram chat IDs and Alpaca keys.

The CLI stores settings as plaintext in `~/.stock-agent/config.json` with owner-only permissions on Unix. On Windows, restrict access to your user account. Keep this file out of Git and shared backups. Setup preserves existing files, so edit the file directly to change your settings. Shell variables override matching JSON keys. The installed CLI ignores project `.env` files.

## JavaScript API

Install the library in your project with `npm install stock-recommender-agent`. Save this offline example as `preview.mjs` and run `node preview.mjs`.

```js
import { sampleReport, render } from "stock-recommender-agent";

console.log(render(sampleReport()).telegram);
```

For live data, set `APCA_API_KEY_ID` and `APCA_API_SECRET_KEY` in your environment before running this ES module. The library does not read the CLI settings file. Passing the same list to `scan` excludes your watchlist from discovery.

```js
import { recommend, scan, render } from "stock-recommender-agent";

const list = ["AAPL", { symbol: "SPY", kind: "etf" }];
const report = await recommend(list); // Network access
report.discovery = await scan(list); // Requires Alpaca keys
const { html, telegram } = render(report);
console.log(telegram);
```

The library also exports `generateTechnicalSignal(bars, symbol)` for chronological daily bars with numeric `c` closing prices. Use at least 50 bars.

## Fork and try it for free

1. [Fork this project](https://github.com/abhicin/stock-recommender-agent/fork) into your own GitHub account. Keep the default branch named **main**. In your fork open **Actions** and enable workflows if prompted.
2. Choose **Stock Recommendations Agent → Run workflow → main → preview**. Open the completed run and expand **Preview fictional report**. This works without accounts, keys or installation. The preview uses fixed fictional data. The **Validate repository settings** step shows your effective screening settings.
3. In **your fork**, open **Settings → Secrets and variables → Actions**. Use **Variables → New repository variable** for delivery preferences and **Secrets → New repository secret** for credentials and your watchlist. Follow [the setup table](#required-and-optional-settings) for your preferred channel.
4. Run **sample** to test delivery with fictional data. Run **live** after adding your watchlist to receive a real report.
5. To start automatic reports, add your Alpaca keys and set `ENABLE_DAILY_REPORT` to `true`. Review changes before syncing your fork because workflow code can access your secrets.

## Required and optional settings

### Mandatory, optional and feature-dependent settings

No credentials are mandatory for the offline `preview`. For live reports, use the following checklist.

| Category | Settings | When you need them |
| --- | --- | --- |
| **Mandatory for every live report** | `STOCK_WATCHLIST` and credentials for the selected delivery channel(s) | Manual `live` and scheduled reports |
| **Optional** | `ENABLE_MORNING`, `ENABLE_CLOSE`, `ENABLE_DISCOVERY` and all screening thresholds | Set these only to [override the defaults](#repository-variables). Deleting an override restores its default. |
| **Feature-dependent — automatic reports** | `ENABLE_DAILY_REPORT=true` | Required to enable scheduling in a fork. The original repository defaults to enabled. |
| **Feature-dependent — Alpaca** | `APCA_API_KEY_ID` and `APCA_API_SECRET_KEY` | Required for scheduled reports, discovery and Alpaca tests. Optional as a pair for manual watchlist-only reports. |
| **Feature-dependent — single channel** | `DELIVERY_CHANNEL` | Required to choose just `email` or `telegram`. Omit for `both`. |
| **Feature-dependent — email** | `SMTP_USER`, `SMTP_PASS`, `NOTIFY_EMAIL_TO` | Required for `email`, `both` and `email-test`. |
| **Feature-dependent — Telegram** | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Required for Telegram delivery, including the default `both` mode. |
| **Feature-dependent — custom mail server** | `SMTP_HOST` and `SMTP_PORT` | Optional for Gmail. Override each value that differs from your provider’s settings. |

### Gmail, Telegram or both

Choose one column for **scheduled reports in a fork**. Enter each setting separately. **Both is the default**. If you only want one channel, set `DELIVERY_CHANNEL` before testing. With `both` selected, missing credentials for either channel stop the report before it sends.

| Setting | Where to add it | Gmail only | Telegram only | Both (default) |
| --- | --- | --- | --- | --- |
| `DELIVERY_CHANNEL` | Variables | Set to `email` | Set to `telegram` | Optional, defaults to `both` |
| `ENABLE_DAILY_REPORT` | Variables | Set to `true` | Set to `true` | Set to `true` |
| `APCA_API_KEY_ID` | Secrets | Required | Required | Required |
| `APCA_API_SECRET_KEY` | Secrets | Required | Required | Required |
| `STOCK_WATCHLIST` | Secrets | Required | Required | Required |
| `SMTP_USER` | Secrets | Required | Unused | Required |
| `SMTP_PASS` | Secrets | Required | Unused | Required |
| `NOTIFY_EMAIL_TO` | Secrets | Required | Unused | Required |
| `TELEGRAM_BOT_TOKEN` | Secrets | Unused | Required | Required |
| `TELEGRAM_CHAT_ID` | Secrets | Unused | Required | Required |
| `SMTP_HOST` | Secrets | Optional | Unused | Optional |
| `SMTP_PORT` | Variables | Optional | Unused | Optional |
| `ENABLE_MORNING`, `ENABLE_CLOSE`, `ENABLE_DISCOVERY` and screening filters | Variables | Optional | Optional | Optional |

- **Gmail** — Set `SMTP_USER` to your full Gmail address and `NOTIFY_EMAIL_TO` to the recipient. Enable Google two-step verification and generate an [app password](https://myaccount.google.com/apppasswords) for `SMTP_PASS`. GitHub Actions defaults to `smtp.gmail.com` on port `587`.
- **Telegram** — Create a bot with [BotFather](https://t.me/BotFather), save its token and [find your private chat ID](#manual-github-actions-test).
- **Alpaca** — Generate both keys in your [Alpaca paper account](https://app.alpaca.markets/). Scheduled runs use the market calendar even when discovery is off.
- **Watchlist** — Paste the entire JSON array into one `STOCK_WATCHLIST` secret. Forks do not inherit the original owner’s secrets. Keep credentials, recipients and watchlists out of Variables, workflow inputs, committed files and issues.

```json
[{"symbol":"AAPL","kind":"stock"},{"symbol":"SPY","kind":"etf"}]
```

### What can I test before scheduling?

Manual runs work with scheduling off. Select a mode under **Actions → Stock Recommendations Agent → Run workflow**.

| Mode | Required secrets | Delivery |
| --- | --- | --- |
| `preview` | None | Fictional report in the workflow log only |
| `sample` | Only the selected channel credentials | Fictional report to the selected channels |
| `email-test` | Only the three required email secrets | Fictional email regardless of `DELIVERY_CHANNEL` |
| `calendar-test` or `scan-test` | Only the two Alpaca keys | No messages |
| `live` | Watchlist and selected channel credentials. Add both Alpaca keys for market discovery or omit both for a Yahoo watchlist report. | One report to the selected channels |

**Costs and limits.** The offline preview is free. Standard GitHub-hosted runners are free for public repositories under [GitHub’s billing rules](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Private repos have quotas. Public scheduled workflows may be disabled after 60 days of inactivity. Free provider accounts may suffice, subject to availability, market data entitlements, quotas and provider terms. No paid data plan or Twilio account is required for the preview. SMS is optional locally and may incur charges.

## Repository variables

Each variable has a default. Set only the overrides you need. Forks must opt in to scheduling, and single-channel delivery requires a channel override. Use plain numbers without commas, currency signs, percent signs or ×. Enter `2` for a 1:2 ratio. Delete an override to restore its default. Changes apply on the next run. Screening settings apply to discovery, leaving personal watchlist signals unchanged.

| Variable | Default | What it controls |
| --- | --- | --- |
| `ENABLE_DAILY_REPORT` | false for forks, true upstream | Opt into scheduled reports |
| `ENABLE_MORNING` | true | Set false to skip 8:30 a.m. Eastern |
| `ENABLE_CLOSE` | true | Set false to skip 4:30 p.m. Eastern |
| `DELIVERY_CHANNEL` | both | email, telegram or both |
| `ENABLE_DISCOVERY` | true | Set false for watchlist-only live reports |
| `MIN_STOCK_PRICE` | 1 | Latest close must exceed this USD amount |
| `MIN_AVG_VOLUME` | 1000000 | Prior 20-day average shares must exceed this |
| `MIN_RELATIVE_VOLUME` | 1.5 | Latest volume divided by that average must exceed this |
| `MIN_DOLLAR_VOLUME` | 5000000 | Minimum latest close times volume in USD |
| `MIN_RISK_REWARD` | 2 | Minimum estimated reward per dollar at risk for strong setups |
| `EMERGING_RISK_REWARD` | 1.5 | Near-confirmation minimum, at most the strong minimum. Both must be at least 0.01 |
| `RSI_LOW` / `RSI_HIGH` | 30 / 70 | Short lower bound (0–50) and long upper bound (50–100) |
| `LOW_PRICE_MAX` | 5 | Upper USD limit for low-priced stocks |
| `BREAKOUT_DISTANCE_PCT` | 2 | Maximum percent below previous 20-session high (0–100) |
| `UNUSUAL_VOLUME_MULTIPLE` | 5 | Flag volume at or above this multiple (minimum 0.01) |
| `NEWS_LOOKBACK_HOURS` | 48 | Alpaca news window, whole hours 1–168 |
| `MAX_STRONG_STOCKS` | 3 | Strong stocks, integer 1–5 |
| `MAX_STRONG_ETFS` | 3 | Strong ETFs, integer 1–5 |
| `MAX_POTENTIAL_STOCKS` | 3 | Potential stocks, integer 1–5 |
| `MAX_POTENTIAL_ETFS` | 3 | Potential ETFs, integer 1–5 |
| `MAX_PER_GROUP` | Legacy | Values 1–2 narrow both strong defaults. Explicit asset limits take priority. |
| `MAX_WATCH_PER_GROUP` | Legacy | Values 1–2 narrow both potential defaults. Explicit asset limits take priority. |
| `SMTP_PORT` | 587 | Mail port, overrides the legacy port secret. Keep SMTP_HOST in Secrets |

**Optional one-time setup** to make all 16 screening and channel defaults visible in the GitHub UI. From a local checkout with Node.js and the [GitHub CLI](https://cli.github.com/) installed, sign in with an account that can manage Actions variables. Replace OWNER/REPO with your fork.

```sh
gh auth login
node init-variables.js OWNER/REPO
```

The command only creates missing variables. It leaves secrets, schedule switches and SMTP port untouched. You can skip it entirely and add individual overrides in GitHub.

For a shorter report set `MAX_POTENTIAL_STOCKS=1` and `MAX_POTENTIAL_ETFS=1`. This keeps up to six strong opportunities and two potential ones. Exact run times live in the [workflow file](.github/workflows/stock-recommendations.yml) because GitHub cron does not accept repository variables. If changing the times, also update the matching schedule conditions and REPORT_SLOT.

## Daily reports

The original repository targets **8:30 a.m. and 4:30 p.m. America/New_York** each weekday, including early-close days. GitHub Actions may start late. The agent checks the Alpaca trading calendar, skips holidays and excludes symbols missing that session’s daily bar. Calendar failures or no usable prices stop delivery. The schedule requires Alpaca keys, a private watchlist and the selected delivery credentials. Forks must opt in with the Actions variable `ENABLE_DAILY_REPORT=true`. Use **calendar-test** to check calendar access without sending anything.

## Optional AI analysis and market sentiment

**Off by default.** The [algorithm guide](https://github.com/abhicin/stock-recommender-agent/blob/main/docs/algorithm.pdf) explains the technical scores, keyword news filter, discovery rules, simulated results and optional AI layer. The original signals and risk levels stay the same with AI on or off.

### Connect a model

1. In your fork open **Settings → Secrets and variables → Actions**. Under **Variables**, choose `AI_PROVIDER` and set `AI_MODEL` to the exact chat model ID from your provider. For example, use `openai` with `gpt-4.1-mini` if that model is available on your account. The model must support system instructions and JSON text output.
2. Under **Secrets**, save a restricted provider key as `AI_API_KEY`. Use a spending limit where available. Never commit this key. A chatbot subscription may exclude API access.
3. Set `ENABLE_AI_ANALYSIS` to `true`. This enables AI on scheduled daily and manual live reports immediately. To test before scheduling, pause daily reports first. In **Actions → Stock Recommendations Agent** run `ai-test` for one potentially billable request with fictional ticker data. No notifications, market lookups or history writes occur in this test. When disabled it skips the request. Normal previews and sample deliveries stay offline from AI.
4. For a provider change, disable AI first, replace the key and both provider settings together, then re-enable. The selected provider receives the configured key. Disable AI at any time by setting the flag to `false`.

| Actions variable | Default | Behavior when enabled |
| --- | --- | --- |
| `ENABLE_AI_ANALYSIS` | false | Master switch. No AI calls or additional market sentiment lookups while off. |
| `AI_PROVIDER` | gemini | Choose `gemini`, `openai`, `anthropic`, `groq`, `mistral`, `deepseek` or `openrouter`. Local CLI users can also choose `ollama` on 127.0.0.1 port 11434 without an API key. |
| `AI_MODEL` | unset | Required when enabled. Use the provider's model ID, including any required namespace. |
| `AI_MAX_TICKERS` | All eligible | Optional positive integer cap across actionable watchlist and strong discovery symbols, ranked by absolute chart score. Set 10 for the previous budget. |
| `AI_CONFLICT_POLICY` | flag | Optional. Use `review` to add an explicit review warning when AI opposes the chart. Both modes retain the signal and show alignment. |
| `WATCHLIST_MIN_RISK_REWARD` | 0 (off) | Optional. Set 2 to flag actionable watchlist plans below 1:2 or missing a valid stop, even with AI disabled. Discovery uses separate filters. |
| `AI_MARKET_SENTIMENT` | true | Include market context from SPY, QQQ and IWM with at least two same-date observations |
| `AI_NEWS_ANALYSIS` | true | Include available headline excerpts. Set false to omit them from AI input. The independent keyword filter still runs. |
| `AI_RISK_ANALYSIS` | true | Request one risk per reviewed ticker |

With AI enabled, email and Telegram show AI coverage as usable notes divided by all unique GO LONG and GO SHORT symbols, including any beyond the cap. WAIT is monitor only. Aligned means AI agrees with the direction, partially aligned means neutral or mixed, conflicting means the opposite direction, and technical only means no usable AI note. If risk analysis is enabled and the note lacks risk commentary, technical risk shows the percentage distance from planned entry to stop. This excludes gaps and slippage. Review warnings leave the technical plan and simulated tracking unchanged.

The report sends up to ten symbols per model request. Market context goes in the first request. A failed batch leaves other successful notes intact. Larger lists can increase cost, processing time and the number of symbols shared with the provider. Each request is limited to the selected data. This includes selected symbols (which may reveal watchlist membership), prices, indicators, optional headlines and enabled ETF return data. Check provider retention and market data terms before enabling. OpenRouter may route requests to other providers. The prompt excludes account credentials, recipients, private tracking history and watchlist configuration. Missing data, invalid settings or provider errors can reduce coverage or leave a rules-only report. AI text may be wrong. Verify it before use.

Email and Telegram display AI commentary separately. With private tracking enabled, new records can store provider, model, ticker sentiment and market sentiment. Weekly results show counts, win rates and mean returns for closed simulations by alignment, including technical-only records. These groups describe the same signals and cannot establish an AI performance benefit.

For the **v1.3.0 CLI**, set the same environment variables in your shell. Use a secret manager for the key. Run `stock-agent recommend AAPL MSFT` or `stock-agent scan`. In JavaScript, import `annotate`, `recommend` and `render` from `stock-recommender-agent` and use `render(await annotate(await recommend(["AAPL"])))`. AI analysis is disabled by default.

## Financial research and source links

Email and Telegram lead with market sentiment when available, followed by your watchlist and market discovery. Each actionable ticker shows entry, target, stop-loss and risk/reward. WAIT shows support and resistance instead. Monitor-only rows keep the volume multiple and screening reason. The short signal guide links to the full glossary. Telegram uses fixed-width levels and disables link previews.

**Retrieval-augmented generation (RAG) is off by default.** With AI already configured, set `ENABLE_RAG` to `true` in Actions variables to include recent news summaries. For SEC research also set **Actions secret** `SEC_CONTACT_EMAIL` to a monitored contact address. The agent identifies itself to SEC.gov using that email. Without it the agent skips SEC access and can still retrieve news. The local CLI uses the same environment variables.

| Actions variable | Default | Effect |
| --- | --- | --- |
| `ENABLE_RAG` | false | Requires `ENABLE_AI_ANALYSIS=true`. No separate database or embedding API. |
| `RAG_ENABLE_NEWS` | true | Include dated news for the selected ticker when `AI_NEWS_ANALYSIS` is also enabled |
| `RAG_NEWS_LOOKBACK_DAYS` | 7 | Maximum news age in days, 1–30. Discovery is also limited by the upstream news window. |
| `RAG_ENABLE_SEC_FILINGS` | true | Look up a recent 10-K, 10-Q or non-earnings 8-K for eligible stocks |
| `RAG_ENABLE_EARNINGS` | true | Look for 8-K Item 2.02 and a linked earnings exhibit when identifiable |
| `RAG_MAX_DOCUMENTS` | 5 | Maximum documents per shortlisted ticker, 1–5 |
| `RAG_INCLUDE_CITATIONS` | true | Show up to three dated links per reviewed ticker from the source IDs selected by the model |

The provider receives short passages from eligible sources along with existing model inputs. Check your data licenses and API budget. SEC lookups are sequential and time-limited. Unavailable documents are skipped. Sources document the context and cannot guarantee the accuracy of generated text. When RAG is off, a direct News link may still appear from the ordinary feed. RAG settings do not change the independent keyword filter or trading signals. Neither macroeconomic retrieval nor sharing private performance history is enabled.

Use **preview** for the offline format check. **ai-test** checks the model with fictional data and skips retrieval. **live** uses your configured sources and sends notifications.

## Simulated performance tracking

**Beta since GitHub v1.1.0.** Tracking runs through GitHub Actions. Simulation tests have passed. Validation across live market sessions is still pending.

This optional GitHub Actions feature follows scheduled reports accepted by at least one notification service. It places no orders. Manual runs, CLI reports and test messages never enter the history. Tracking starts with the next successfully delivered scheduled report after setup. There is no backfill of old recommendations.

### Set up private storage

Use a personal GitHub account that owns the reporting repository. Keep daily reports enabled and configure Alpaca and delivery first. On a Mac with [GitHub CLI](https://cli.github.com/) installed, sign in with `gh auth login`. From a current checkout of your own repository, review and run [the setup script](https://github.com/abhicin/stock-recommender-agent/blob/main/performance/setup.sh).

```sh
bash performance/setup.sh
```

The script creates or verifies a private **stock-recommender-data** repository under your GitHub login. When prompted, create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with **Only select repositories** limited to that repository and **Contents → Read and write**. Paste it at the hidden terminal prompt. Renew before expiration. Never put this token in a variable, command argument, commit or chat.

For manual setup create the private repository with an initial README, save the token as the reporting repository's Actions **secret** `PERFORMANCE_TOKEN`, then set both enable flags below to `true`. Keep storage private permanently. The workflow checks repository visibility before reading and writing. People able to modify the scheduled workflow could access its secrets. Review changes before syncing a fork.

| Actions variable | Default | Effect |
| --- | --- | --- |
| `ENABLE_PERFORMANCE_TRACKING` | false | Record and update simulated recommendations |
| `ENABLE_WEEKLY_REPORT` | false | With tracking and daily reports enabled, send a separate Friday summary at 5:30 p.m. New York time, including market holidays |
| `PERFORMANCE_REPO` | stock-recommender-data | Private repository name under the same owner |
| `ENTRY_EXPIRY_DAYS` | 3 | Eligible trading sessions to enter, 1–60 |
| `MAX_HOLDING_DAYS` | 10 | Sessions including entry through the timed close, 1–60 |
| `BENCHMARK_SYMBOL` | SPY | Long benchmark fixed at capture |
| `TRACK_WATCHLIST` | true | Capture new watchlist signals |
| `TRACK_DISCOVERY` | true | Capture new strong discoveries |

Run **Actions → Stock Recommendations Agent → Run workflow → tracking-test** to check scheduling, private storage and Alpaca five-minute benchmark data without sending messages. This initializes an empty history if missing and leaves existing records unchanged. After validation or the first scheduled delivery look for **performance.json** in the private repository. If tracking fails, check the Actions run, token expiration and Alpaca access. Daily delivery runs first. A failed storage write can lose that run's new signals. A failed market request leaves prior outcomes for a later retry. The weekly report uses the usual delivery channels. Successful channels are marked individually to reduce duplicate sends on same-day retries.

### Reading weekly results

- Track GO LONG and GO SHORT only. Keep one pending or active record per ticker and at most one new record per ticker per Eastern date. The first eligible signal wins. Existing records retain their original rules. Invalid plans are counted separately.
- After a session closes, evaluate Alpaca SIP five-minute regular-session bars beginning at or after report generation. Pre-market signals can enter that day. After-close signals start next session. The first eligible session counts toward expiry. A limit touch fills at entry or a better opening price. A gap through the stop before entry skips the signal. After entry, gaps exit at the bar open.
- If both exits are possible in one bar, or the target may have preceded an intrabar entry, mark the result ambiguous. Missing symbol sessions are unresolved. Individual bar gaps may go undetected. Raw prices can be distorted by splits. Timed exits use the final available regular-session close.
- New signals, entries and exits count events since Monday, including exits from older signals. Pending and active counts are snapshots. Win rate divides profitable closes by all priced closes, including timed exits. Returns are equal-weight gross percentages on entry price, reversed for shorts. The benchmark uses the entry bar open and exit bar close (open for gap exits) for matched records only. This approximates the holding interval.
- No commissions, slippage, dividends, borrow fees, margin constraints or liquidity limits are modeled. Results are simulations. They do not measure portfolio returns or guarantee future performance.

To export privately, run the following outside shared logs from the checkout with GitHub CLI authenticated. Replace OWNER with your login. Keep the resulting CSV private.

```sh
(umask 077 && node performance/export.js OWNER/stock-recommender-data > "$HOME/stock-performance.csv")
```

## Market discovery

The following describes the defaults. Reports include the provider’s security name, estimated instrument type, daily close and percentage change, chart direction and risk/reward when available. Fund and leverage labels are inferred from names and can be wrong. Unusual volume is flagged inline to avoid duplicate tickers. Up to ten additional unusual-volume monitoring candidates get headline checks. A nearby headline does not establish why volume changed.

Morning reports use the previous trading session’s completed bars and refresh news at run time. These prices are not premarket quotes. Afternoon reports require the current session’s bar. Your watchlist uses IEX and Yahoo headlines. Scheduled and manual live reports with Alpaca credentials also scan for new ideas outside the watchlist, even when some watchlist symbols have no prices.

- The scanner requests active, tradable US exchange listings in batches. OTC, warrants, rights, units and preferred listings are filtered using exchange and name fields. ETF classification uses name matching and may miss some funds.
- Discovery uses delayed consolidated SIP bars where available. An access denial falls back to IEX, whose volume covers only one exchange. Each report identifies the feed, date, coverage, liquidity count and number of matches.
- Set the Actions variable `MIN_STOCK_PRICE` to change the default strict cutoff of $1. The latest close must exceed it. Require at least 50 daily bars, prior 20-session average volume over 1 million shares, latest volume over 1.5 times that average and closing price times volume of at least $5 million.
- Long candidates require RSI above 50 through 70, MACD above its signal and close above SMA20. Shorts require RSI from 30 to below 50, MACD below its signal and close below SMA20. Both require estimated reward of at least twice the risk. Alpaca headlines from the last 48 hours are checked for conflicting sentiment. Missing headlines are marked unavailable.
- **My watchlist** keeps all configured symbols. Discovery excludes those symbols, including unavailable ones, and lists each security only once.
- **Strong Opportunities** shows actionable setups with trade levels. Strategy labels such as Breakout watch and Low-priced stocks share the stock limit. A short signal cannot verify borrow availability.
- **Potential Opportunities** combines the former monitoring lists. Each entry includes its screening reason. Near confirmation means the technical checks pass at the lower reward threshold. Other labels flag unusual volume, proximity to a breakout or pending confirmation. These rows do not enter simulated performance tracking.
- Both sections show up to three ETFs and three stocks each by default, for up to twelve discoveries. Empty asset subsections are omitted. The summary reports daily history coverage, liquidity passers and displayed counts. Qualifying strong candidates outside the cap are omitted.
- **Experimental ranking** applies separately within each category and asset type. It assigns 30 points times absolute chart score, up to 25 for reward/risk (full at 4:1 reward to risk), up to 20 for relative volume (full at 5×), five each for directional confirmation from RSI vs 50, MACD vs signal and price vs SMA20, and 10 for aligned news (five for missing, mixed or neutral direction and zero for conflicting news). The reward and volume components scale linearly to their caps. Missing plans earn no reward points. Ties favor higher relative volume then alphabetical ticker. AI commentary has no effect on the ranking. The weights have not been validated against trading outcomes.
- Select **scan-test** for aggregate coverage without reading the watchlist or sending notifications. This check includes every eligible symbol. Actual reports exclude your watchlist. A scanner outage produces a watchlist-only report with a warning.

## Indicator glossary

A **session** is a trading day. Two different 20-day averages appear in the report. **SMA20 measures price** in dollars. **Average volume measures activity** in shares.

| Report term | How to read it |
| --- | --- |
| RSI(14) | The Relative Strength Index compares smoothed gains and losses over 14 sessions. It ranges from 0 to 100. Above 50 means gains dominate. Above 70 is often called overbought and below 30 oversold. Either condition can persist. |
| MACD (12, 26, 9) | Moving Average Convergence Divergence subtracts the 26-session exponential moving average from the 12-session one. Exponential averages give newer prices more weight. The signal line is a 9-session exponential average of MACD. A value above the line favors bullish momentum. A crossover requires a change of sides. |
| SMA20 and SMA50 | Simple moving averages give equal weight to each of the latest 20 or 50 closes. Discovery compares the close with SMA20. The chart score uses deviation from SMA50 to assess whether price might move back toward its average. |
| Relative volume | Latest session shares divided by the mean of the preceding 20 sessions, excluding the latest one. For example, 5 million shares against a 2 million average is 2.5×. Shortened sessions can depress the ratio. |
| Dollar volume | Latest closing price times shares traded. This approximates trading activity in dollars. It does not measure the spread or guarantee a fill. |
| Daily change | Percentage change from the previous available daily close. This differs from the 20-session relative volume multiple. |
| Support, resistance and breakout | Support and resistance use the lowest low and highest high of the latest 20 sessions. Breakout watch compares the close with the prior 20-session high, excluding the latest bar. Proximity alone does not confirm a breakout. |
| ATR(14) | Average True Range averages the last 14 true ranges. Each is the largest of the high minus low, the absolute gap from the previous close to the high, and the absolute gap from the previous close to the low. |
| Entry, target, stop | Estimated opening, profit-taking and loss-limiting prices. With a $100 long entry and $2 ATR, the illustrative stop is $97. For a short at $100 it is $103. |
| Risk/reward | Divide the absolute distance from entry to target by the absolute distance from entry to stop. A $100 entry, $97 stop and $106 target give $3 risk and $6 reward, shown as 1:2. Execution costs and gaps can change the result. |
| News sentiment | The agent scores keywords in headlines and descriptions. Mixed means the average is near zero. Unavailable means coverage was missing or could not be retrieved. |
| SIP and IEX | Securities Information Processor (SIP) data consolidates US trading venues. Investors Exchange (IEX) data covers a single venue. Prices and volumes may differ. |
| Equity, ETF and ETP | An equity generally represents ownership in a company. An exchange-traded fund (ETF) is one type of exchange-traded product (ETP). Leveraged or inverse products can behave very differently over multiple days. |

**Example of a mixed signal.** RSI of 58 and MACD of 0.8 above a signal line of 0.5 support bullish momentum. If the close is $98 and SMA20 is $100, price is still below its 20-session average. The bullish trend check fails even though both momentum indicators agree.

## Reading the signals

- **GO LONG** means the technical score reached +0.15. Entry is the estimated buy level.
- **GO SHORT** means the score reached −0.15 or lower. Entry is the estimated short sale and the target is the cover price. Short losses can be unlimited.
- **WAIT** means the score is between thresholds or opposing headline sentiment reached 0.30 in magnitude. Monitor the 20-session price range. A breakout alone does not trigger a trade.

Email and Telegram show signed chart points beside the threshold. GO LONG begins at +15, GO SHORT at −15. A +19 reading clears the bullish cutoff by about four points. It does not estimate a 19% win probability. Decisions use unrounded scores. Conflicting news can still change the final signal to WAIT. Historical tracking retains the rounded absolute score (strength). The model weights RSI momentum at 35%, deviation from the 50-day average at 35% and MACD trend at 30%, then adjusts for volatility. SMA20 provides context. Keyword sentiment can veto a signal. Missing news leaves the chart in control.

The illustrative stop sits 1.5 times the 14-session average true range from entry, below longs or above shorts. Risk/reward compares the estimated loss to the estimated gain, before fees, gaps and slippage. No orders are placed. These estimates are uncalibrated and do not guarantee returns.

## Manual GitHub Actions test

Manual runs use the main branch and are independent of the daily schedule. To use your own account, fork this repository, enable Actions in your fork and add your own secrets there. A downloaded ZIP can run the local commands below.

1. Open **Actions → Stock Recommendations Agent → Run workflow**. Select **main** and **preview**. The public log shows fictional examples only. You can also run `node manual.js preview` locally after installation.
2. In **Settings → Secrets and variables → Actions → New repository secret**, create the secrets for your selected channels separately. Enter raw values without quotes. Never put credentials or tickers into workflow inputs.
3. Select **sample** and run once. This sends a fictional report to your selected channels. Check your selected destinations and the email spam folder if applicable. If either service fails, check its settings before retrying. To retry just the fictional email, select **email-test**. This skips Telegram and market data. For SMTP 535, check that SMTP_USER is the full Gmail address and SMTP_PASS is a Google app password for that account.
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

For other mail providers set **SMTP_HOST** as a secret and **SMTP_PORT** as a variable. Defaults are smtp.gmail.com and 587. Use port 465 for implicit TLS.

**Live only** — Add **STOCK_WATCHLIST** as one JSON secret such as `[{"symbol":"SPY","kind":"etf"},{"symbol":"AAPL","kind":"stock"}]`. Add **APCA_API_KEY_ID** and **APCA_API_SECRET_KEY** for Alpaca, or leave both unset to use Yahoo. The report step logs delivery status only and uploads no artifacts. Your symbols are sent to the market data and news providers and the report goes to the configured recipients. Only give repository write access to people you trust with workflow secrets.

The local equivalent after setup is `node --env-file=.env manual.js sample` or `node --env-file=.env manual.js live`. Set SMTP_HOST explicitly locally. Set DELIVERY_CHANNEL in .env to use a single channel. The original `npm run recommend` uses the local watchlist and supports email and SMS separately.

## Optional local installation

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

[Maintainer release instructions](https://github.com/abhicin/stock-recommender-agent/blob/main/RELEASING.md)
