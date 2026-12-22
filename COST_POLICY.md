# Effectory cost and quota policy

## Default rule
Zero additional spend. Paid fallback, automatic top-ups, paid model routing and billing upgrades are prohibited.

## Provider authorization
- A provider API key being present does not authorize execution.
- A provider must have a real adapter, be configured, be relevant to the task, support the requested operation and be explicitly listed in `EFFECTORY_ZERO_COST_AGENT_IDS`.
- The allowlist is an operator attestation, not provider-verified proof of free pricing or remaining quota.
- Providers with unknown or paid cost status remain blocked.
- Quota exhaustion is recorded explicitly; other eligible providers may continue, but the exhausted provider is never reported as a participant for the failed operation.

## Current autonomous worker
- The Gemini/Cloudflare script is a legacy sequential two-provider prototype, not the universal Meta Brain.
- Its workflow has no schedule and is manual-dispatch only.
- It remains disabled unless `EFFECTORY_LEGACY_WORKER_ENABLED=true` is set as a repository variable.
- If deliberately enabled, it writes only to `feature/universal-collaboration-architecture`.
- Do not use it as evidence that all configured agents collaborate in parallel.

## API safety
- `POST /api/plan` and `POST /api/chat` require a server-only `EFFECTORY_API_TOKEN`.
- If the token is not configured, protected endpoints fail closed with HTTP 503.
- The server binds to localhost by default; remote hosting must explicitly set `HOST=0.0.0.0` and configure the token in a secret store.
- Never put API tokens or provider keys in browser code, repository files, task prompts or logs.

## Scope
- No automatic merge to `main`.
- No production deployment.
- No changes to Streetize.
- No live financial operations; the finance module remains paper-ledger scaffolding.
