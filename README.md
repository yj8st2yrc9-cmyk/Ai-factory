# Effectory / AI Factory

A modular multi-agent backend. The Meta Brain dispatches a user task to configured providers in parallel, collects their answers, and synthesizes a final response.

## Current providers

- OpenAI / ChatGPT
- Anthropic / Claude
- Google / Gemini
- xAI / Grok
- Muse: reserved adapter slot; provider/API still needs to be identified

A provider is eligible only when a real adapter is registered, its credentials are configured, and it is explicitly authorized by the zero-cost allowlist. An API key alone never authorizes execution. Labels in the UI do not create live connections.

## Requirements

- Node.js 22+
- A server-only `EFFECTORY_API_TOKEN` for protected endpoints
- API keys for the providers you want to activate

## Run locally

```bash
npm install
cp .env.example .env
# Generate a long random EFFECTORY_API_TOKEN and add it to .env.
# Add only the provider API keys you intend to use.
npm run dev
```

The server exposes:
- `GET /health`
- `GET /radar` is the read-only Italian Radar screen. `GET /radar/data` returns the same paper payload. `GET /api/finance/radar` requires `Authorization: Bearer <EFFECTORY_API_TOKEN>`.
- Start live public feeds with `MEHY_LIVE_FEEDS=true npm run dev`. In quella modalità il Radar legge trade e book pubblici Kraken; fonte e timestamp del dato sono mostrati in italiano. Se il dato manca o è stantio compare `non disponibile`, senza nastro sintetico di riserva. Senza il flag lo schermo usa feed e prezzi sintetici.
- `GET /api/agents`
- `GET /api/brains`
- `GET /api/registry`
- `GET /api/tasks` and `GET /api/tasks/:taskId/events?limit=50` require `Authorization: Bearer <EFFECTORY_API_TOKEN>`. Both responses set `Cache-Control: no-store`.
- The task-event `limit` defaults to 50 and must be an integer from 1 to 200. Unknown task IDs return HTTP 404.
- If `EFFECTORY_API_TOKEN` is not configured, protected endpoints fail closed with HTTP 503; missing or incorrect bearer tokens return HTTP 401.
- `POST /api/plan` and `POST /api/chat` require the same bearer token.
- `POST /api/chat` accepts JSON body: `{ "message": "your task" }`.
- `POST /api/plan` accepts JSON body: `{ "message": "your task" }`.
- The server binds to `127.0.0.1` by default; set `HOST=0.0.0.0` only for intentional remote hosting.

## Safety and architecture

- API keys stay in server environment variables. Never put them in browser code or commit them.
- Missing provider keys are reported as inactive; they are not silently simulated.
- Independent model generation and relevant tool calls run concurrently with bounded timeouts; peer review and cross-improvement are later, separate phases.
- Dynamic model adapters use their actual generate/review/improve methods. Unsupported operations are not silently replaced with generation calls.
- The Meta decision engine currently uses deterministic structural/lexical checks and structured peer-review signals. It is not a truth detector or independent source verifier and can return NO_DECISION.
- This is an initial backend foundation, not yet a complete production deployment or general-purpose persistent-memory system.
- Model and specialist-tool adapters are described in the universal registry; unsupported operations and unverified availability are explicit.

## Planned integrations

- affectui: agent activity, handoffs, traces and approvals UI
- Motion: interface transitions and interactions
- Motion Canvas: programmatic video/visual explainers

These are separate presentation tools; they do not themselves connect LLM accounts.

## Task history

See [TASK_STORE.md](TASK_STORE.md) for append-only task history, hash-chain integrity, redaction and privacy limits. Authenticated endpoints expose task summaries and bounded event history. By default, history is memory-only. Set `EFFECTORY_TASK_STORE_PATH` only when a private persistent volume is configured. The JSONL store is single-process and is not a substitute for encrypted, multi-user production storage.

## Meta Brain roadmap

See [META_BRAIN_ROADMAP.md](META_BRAIN_ROADMAP.md) for the staged completion plan. Universal orchestration is the priority; domain modules such as Wall Street follow only after the core passes its exit gates.

## Financial markets module

See [FINANCIAL_MARKETS_INTEGRATION.md](FINANCIAL_MARKETS_INTEGRATION.md) for the Effectory Wall Street architecture and assessment of the 20 proposed repositories.

See [docs/mehy-brain-architecture.md](docs/mehy-brain-architecture.md) for the Mehy brain pipeline: inputs, specialists, CHIEF, SIGNAL/SNIPER/EXIT, RISK, JOURNAL and Radar.

The financial module is planned as an isolated research/backtesting/paper-portfolio service. Meta Brain remains the sole portfolio decision-maker. Broker write access, wallet signing, live orders and real-money execution are disabled by design in the initial phases. Third-party repositories are not installed wholesale; each adapter must pass license, dependency, data-source, security and deterministic validation checks.

`npm run finance:radar` prints the Radar payload from a timestamped synthetic tape with order-book depth. `npm run finance:radar -- --live` records a public Kraken depth-and-trades tape and replays it. `npm run finance:radar -- --live-feeds` loads keyless public feeds (SEC, Treasury, ECB, BLS, DefiLlama, GDELT if reachable). `npm run finance:replay` prints paper replay metrics. `npm run finance:realtime -- --strumenti=BTC-USD,ETH-USD --intervallo-ms=5000` accumula decisioni paper in `data/mehy/shadow-decisions.jsonl`. `npm run finance:scorecard -- --da=YYYY-MM-DD --a=YYYY-MM-DD` legge quel log e stampa lo scorecard italiano più il JSON. None of these commands places an order or reads a broker key.

## Zero-cost autonomous development (free tiers only)

The legacy Gemini/Cloudflare worker is a sequential two-provider prototype, not the universal Meta Brain. Its workflow is manual-dispatch only and disabled unless the separate repository variable `EFFECTORY_LEGACY_WORKER_ENABLED=true` is explicitly set. It writes only to `feature/universal-collaboration-architecture`; it never merges to `main` or deploys production. It must not be used as evidence that all registered agents participate in parallel.

The universal Meta Brain remains the priority. Do not enable the legacy worker as a substitute for the parallel multi-agent execution engine. No paid fallback is permitted.

**Privacy note:** Cloudflare Workers AI documents zero retention for standard inference and no training on customer content. Gemini API terms apply paid-service data protections to users in the EEA, including free quota, but Gemini is restricted to paid services when offering an API client to EEA users. Keep this worker for private development unless the deployment terms are re-evaluated.
