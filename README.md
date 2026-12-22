# Effectory / AI Factory

A modular multi-agent backend. The Meta Brain dispatches a user task to configured providers in parallel, collects their answers, and synthesizes a final response.

## Current providers

- OpenAI / ChatGPT
- Anthropic / Claude
- Google / Gemini
- xAI / Grok
- Muse: reserved adapter slot; provider/API still needs to be identified

A provider is active only when its API key is configured. Labels in the UI do not create live connections.

## Requirements

- Node.js 22+
- API keys for the providers you want to activate

## Run locally

```bash
npm install
cp .env.example .env
# Add provider API keys to .env
npm run dev
```

The server exposes:
- `GET /health`
- `GET /api/agents`
- `GET /api/registry`
- `POST /api/chat` with JSON body: `{ "message": "your task" }`

## Safety and architecture

- API keys stay in server environment variables. Never put them in browser code or commit them.
- Missing provider keys are reported as inactive; they are not silently simulated.
- Agent calls run concurrently with a timeout.
- The Meta Brain synthesizes the collected responses when OpenAI is configured; otherwise it returns a structured comparison of agent outputs.
- This is an initial backend foundation, not yet a complete production deployment or general-purpose persistent-memory system.
- Model and specialist-tool adapters are described in the universal registry; unsupported operations and unverified availability are explicit.

## Planned integrations

- affectui: agent activity, handoffs, traces and approvals UI
- Motion: interface transitions and interactions
- Motion Canvas: programmatic video/visual explainers

These are separate presentation tools; they do not themselves connect LLM accounts.

## Task history

See [TASK_STORE.md](TASK_STORE.md) for opt-in append-only task history, hash-chain integrity, redaction and privacy limits. By default, history is memory-only. Set `EFFECTORY_TASK_STORE_PATH` only when a private persistent volume is configured.

## Meta Brain roadmap

See [META_BRAIN_ROADMAP.md](META_BRAIN_ROADMAP.md) for the staged completion plan. Universal orchestration is the priority; domain modules such as Wall Street follow only after the core passes its exit gates.

## Financial markets module

See [FINANCIAL_MARKETS_INTEGRATION.md](FINANCIAL_MARKETS_INTEGRATION.md) for the Effectory Wall Street architecture and assessment of the 20 proposed repositories.

The financial module is planned as an isolated research/backtesting/paper-portfolio service. Meta Brain remains the sole portfolio decision-maker. Broker write access, wallet signing, live orders and real-money execution are disabled by design in the initial phases. Third-party repositories are not installed wholesale; each adapter must pass license, dependency, data-source, security and deterministic validation checks.

## Zero-cost autonomous development (free tiers only)

The scheduled development worker uses:

- Google Gemini Developer API on the no-cost tier as the implementation agent.
- Cloudflare Workers AI on its Workers Free allocation as an independent peer reviewer.
- GitHub Actions on GitHub Free as a bounded cloud runner (four runs per day, 10-minute maximum per run).

It pushes validated changes only to `feature/neural-core-v1-synced`; it never merges to `main` or deploys production. It stops if either model is unconfigured or its free quota is unavailable. It does not fall back to paid APIs.

Read [COST_POLICY.md](COST_POLICY.md) before enabling it. Configure repository secrets `GEMINI_API_KEY` and `CLOUDFLARE_API_TOKEN`, repository variable `CLOUDFLARE_ACCOUNT_ID`, and set `EFFECTORY_AUTONOMY_ENABLED=true`. Optional model variables: `GEMINI_MODEL` and `CLOUDFLARE_REVIEW_MODEL`.

**Privacy note:** Cloudflare Workers AI documents zero retention for standard inference and no training on customer content. Gemini API terms apply paid-service data protections to users in the EEA, including free quota, but Gemini is restricted to paid services when offering an API client to EEA users. Keep this worker for private development unless the deployment terms are re-evaluated.
