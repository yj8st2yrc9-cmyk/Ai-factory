# Effectory Wall Street — Financial Markets Integration Plan

Status: architecture and repository assessment only. This document does not enable broker access, install third-party code, create wallets, or place trades.

## Product rule

All market specialists may research and submit proposals. **Only Meta Brain makes the portfolio-level decision**, after independent parallel analysis, peer review, cross-improvement, deterministic checks, and risk aggregation. Specialist agents never submit orders directly.

The initial operating mode is simulation only:
- Ten virtual sleeves can study different markets or strategies.
- One Meta portfolio combines the strongest compatible ideas under a single risk budget.
- Every proposal includes instrument, venue, timestamp, data provenance, thesis, catalyst, horizon, entry/exit conditions, invalidation, expected return range, downside, liquidity, fees, and confidence.
- Meta may decide HOLD / NO TRADE. No forced daily activity.
- No live broker credentials, wallet keys, private keys, or exchange write permissions in the first phases.

## Architecture boundary

The existing Effectory backend is TypeScript/Node. The finance ecosystem is largely Python and Rust. Do not import every framework into the current Node service. Use a separate, isolated Python research worker (and Rust CLI only behind a narrow adapter where justified), connected through a versioned internal contract. The TypeScript Meta Brain remains the authority and owns the final decision.

Proposed services:
1. **Market Data Gateway** — timestamped, licensed data snapshots; stale/missing data blocks a decision.
2. **Research Adapters** — fundamental, news/sentiment, technical, quantitative, macro and forecasting tools.
3. **Backtest Lab** — reproducible simulations with fees, spread, slippage, liquidity, corporate actions and out-of-sample periods.
4. **Paper Portfolio Ledger** — separate virtual sleeves, cash, positions, orders, fills, fees, P&L, drawdown and full event history.
5. **Risk Engine** — portfolio-wide exposure, concentration, correlation, volatility, max drawdown, liquidity and loss limits.
6. **Meta Decision Engine** — chooses a single portfolio action from all relevant proposals, preserves dissent and alternatives.
7. **Execution Boundary** — initially paper-only. Live execution is a separately disabled future capability requiring explicit user approval, broker permissions, legal review and additional controls.

## Repository assessment and intended use

The following is a first-pass technical triage, not a security audit. Re-check each upstream repository's current release, dependency tree, license and data-provider terms before adopting code.

| # | Repository | Best fit in Effectory | Initial decision |
|---|---|---|---|
| 1 | [openai-agents-python](https://github.com/openai/openai-agents-python) | Optional Python agent orchestration patterns, tools, handoffs and guardrails | Study patterns; do not make it the core orchestrator. It does not provide free model inference or market data. |
| 2 | [anthropics/financial-services](https://github.com/anthropics/financial-services) | Equity research, earnings review, comps, DCF/LBO and valuation workflow templates | Reuse workflow ideas selectively. Upstream explicitly stages analyst work for human review and does not make investment recommendations or execute transactions. Claude Managed Agents/API access is not assumed free. |
| 3 | [HKUDS/Vibe-Trading](https://github.com/HKUDS/Vibe-Trading) | Natural-language research, backtesting and practice-portfolio workflow reference | Evaluate in an isolated sandbox. MIT metadata, but dependencies/data sources/model endpoints and deployment requirements need review; do not install wholesale. |
| 4 | [AI4Finance-Foundation/FinRobot](https://github.com/AI4Finance-Foundation/FinRobot) | Financial agent workflow and tool architecture; equity research and risk | High-priority reference for the finance research layer. Prototype selected components only after dependency and provider review. |
| 5 | [AI4Finance-Foundation/FinGPT](https://github.com/AI4Finance-Foundation/FinGPT) | Finance-domain sentiment and financial text classification experiments | Optional offline research model. Code license/disclaimer and each model checkpoint's separate license must be checked; not a price oracle. |
| 6 | [google-research/timesfm](https://github.com/google-research/timesfm) | Statistical time-series forecasting as one input among many | Optional research adapter. Source code and checkpoints have different terms: TimesFM 3.0 self-hosted weights are non-commercial/non-production; earlier weights differ. Do not use 3.0 self-hosted weights commercially. |
| 7 | [AI4Finance-Foundation/FinRL](https://github.com/AI4Finance-Foundation/FinRL) | Reinforcement-learning experiments and historical benchmark environments | Research-only candidate. Upstream points production-oriented users to FinRL-X / FinRL-Trading; no live deployment in initial phases. |
| 8 | [tensortrade-org/tensortrade](https://github.com/tensortrade-org/tensortrade) | Modular RL trading environments and strategy experiments | Optional research sandbox; compare maintenance, dependencies and data assumptions before selection. |
| 9 | [alpacahq/alpaca-mcp-server](https://github.com/alpacahq/alpaca-mcp-server) | Market data and broker paper-trading adapter | Candidate for a later paper adapter. It exposes trading operations and requires account/API configuration; isolate and allowlist read-only or paper tools only. |
| 10 | [krakenfx/kraken-cli](https://github.com/krakenfx/kraken-cli) | Crypto/FX/tokenized-instrument market queries and paper trading on live prices | Candidate for paper-market data tests. The CLI also supports live orders; disable authentication and all live-order tools. Its upstream guidance requires human approval before each live order. |
| 11 | [coinbase/agentkit](https://github.com/coinbase/agentkit) | Agent wallet and blockchain action integration | Exclude from initial build. Wallet signing and on-chain transactions add irreversible key and loss risks; not needed for market research or paper portfolios. |
| 12 | [hummingbot/hummingbot](https://github.com/hummingbot/hummingbot) | Exchange connectors and automated crypto strategy execution | Later-stage paper/sandbox research only. It is an execution framework, not an investment brain; live trading stays disabled. |
| 13 | [jesse-ai/jesse](https://github.com/jesse-ai/jesse) | Crypto strategy research, backtesting and execution framework | Candidate for isolated crypto backtests; no live exchange keys. |
| 14 | [vnpy/vnpy](https://github.com/vnpy/vnpy) | Broad Python quantitative trading framework and gateway ecosystem | Evaluate only if multi-asset market connectivity is actually needed; substantial integration surface. |
| 15 | [mementum/backtrader](https://github.com/mementum/backtrader) | Event-driven historical backtesting | Candidate for a minimal backtest adapter; check current maintenance and license obligations before adoption. |
| 16 | [TA-Lib/ta-lib-python](https://github.com/TA-Lib/ta-lib-python) | Deterministic technical indicators and candlestick features | High-priority utility; BSD-2-Clause wrapper. Indicators are features, not standalone buy/sell proof. |
| 17 | [JerBouma/FinanceToolkit](https://github.com/JerBouma/FinanceToolkit) | Financial statement ratios, valuation and fundamental analysis | High-priority utility; MIT repository license. Verify data source terms and calculation assumptions. |
| 18 | [lballabio/QuantLib](https://github.com/lballabio/QuantLib) | Pricing, derivatives analytics and risk calculations | Add only for products that require it; BSD-3-Clause. Not necessary for a first equities-only paper prototype. |
| 19 | [goldmansachs/gs-quant](https://github.com/goldmansachs/gs-quant) | Quant research, analytics and risk | Optional advanced adapter. Apache-2.0 code, but some data/services/features require Goldman Sachs client access. |
| 20 | [man-group/ArcticDB](https://github.com/man-group/ArcticDB) | Historical market-data storage | Do not adopt for production under current BSL terms without a commercial license. Its BSL grant restricts database-service use and production terms need careful review. |

## Recommended adoption order

### Phase 1 — safe research foundation
- Define a finance-specific proposal schema and auditable virtual portfolio ledger.
- Add timestamped market-data source adapters without broker write access.
- Add FinanceToolkit and TA-Lib only behind deterministic, tested interfaces.
- Build a basic backtest harness and paper ledger before connecting any trading-capable MCP server.
- Run the same task brief across every eligible model agent; do not assign one model permanent authority.

### Phase 2 — financial research and forecasting
- Evaluate selected FinRobot workflows and Vibe-Trading in isolated environments.
- Test FinGPT sentiment only against labelled, time-correct datasets.
- Evaluate TimesFM versions and license constraints before any deployment.
- Add FinRL/TensorTrade/Jesse experiments only as separate strategy candidates, never as the final decision-maker.

### Phase 3 — paper-market adapters
- Evaluate Alpaca paper mode and Kraken CLI paper mode with explicit tool allowlists.
- Verify whether market data is delayed, real-time, exchange-specific or subject to a separate fee.
- Keep all broker write/live-order endpoints unavailable to Meta and all agents.
- Reconcile every simulated fill against a documented execution model.

### Phase 4 — production-readiness review (not automatic activation)
- Independent security review, licensing review, jurisdictional/legal review and broker permission review.
- Formal risk limits, kill switch, audit log, reconciliation and human approval.
- Live trading remains disabled until separately and explicitly authorized.

## Minimum acceptance tests

- Every price and fundamental datum has source, instrument identifier, currency, exchange, timestamp and freshness status.
- Backtests prevent look-ahead bias, survivorship bias and leakage; use chronological train/validation/test splits and out-of-sample evaluation.
- Simulations include commissions, bid/ask spread, slippage, market impact assumptions, FX conversion and liquidity constraints.
- Paper portfolios have independent ledgers but share a Meta-level total-risk budget.
- No agent can write to broker accounts, create wallets, sign transactions or submit live orders.
- Meta cannot recommend a trade if data freshness, source provenance, risk checks or validation fail.
- Results are benchmarked against buy-and-hold and suitable market/sector benchmarks.
- Every decision stores proposals, peer reviews, dissent, chosen action, rejected alternatives and later outcome.
- The system can choose NO TRADE and explain why.

## Market tape, replay and Radar

The research floor now accepts a recorded tape (`mehy.tape.v1`) with UTC timestamps, trades and multi-level order-book depth. JSON and CSV loaders reject missing timestamps, crossed books and out-of-order events. A deterministic synthetic tape is used for tests.

Specialists assess a tape window through `mehy.assessment.v1` and experiment `signal.momentum.v4`. SIGNAL reads only trades at or before the as-of timestamp. RISK vetoes missing depth, stale quotes, wide spreads and the meme universe. SNIPER still abstains. No assessment creates an order.

`replayTape` walks the tape chronologically, journals every assessment, and reports hit rate, max drawdown and average slippage from walking the book. Simulated paper fills stay inside the harness.

The Radar surface is `readRadarTab()` / `GET /api/finance/radar` / `npm run finance:radar`. Trading 212 remains unavailable. No API key is read.

`npm run finance:radar -- --live` records a public Kraken tape from the Depth and Trades endpoints. Trade rows keep exchange timestamps. Depth snapshots are stamped with the local observation time because the public book has no snapshot clock. The default Radar API stays on the synthetic tape so tests remain deterministic.

## Important limits

Open-source software does not provide free, comprehensive, real-time market data by itself. A public repository's license does not grant rights to every model weight, API, market feed or hosted service it uses. Free model quotas are separate from data-provider quotas. More agents increase coverage and scrutiny only when their inputs are independent and correct; correlated models can repeat the same error.
