# Effectory autonomous development mandate

## Mission
Build Effectory into a cloud-hosted autonomous multi-agent work system that makes bounded progress during its construction, with no required paid AI services.

## Operating model
- The Meta Brain owns task selection, priorities, shared context, and technical direction.
- Gemini Developer API on its no-cost tier is the current implementation agent.
- Cloudflare Workers AI on its Workers Free allocation is the independent peer reviewer.
- The current scheduled GitHub Actions worker is a two-provider collaboration loop, not a direct extension of the ChatGPT conversation.
- ChatGPT can help design, inspect, and improve the system interactively; it is not the background process running between conversations.
- Other agents (including Claude, Grok, Muse, and additional specialists) may be integrated only when a genuinely no-cost, supported execution path is available. Do not assume consumer subscriptions provide background API access.
- Agents share repository state and explicit task context. Durable task history and shared memory remain priorities.

## Zero-cost operating policy
- Use only provider free allocations and GitHub Actions included minutes.
- Never enable paid fallback, automatic top-ups, paid model routing, or billing upgrades.
- When a provider quota is exhausted, unavailable, or requires payment, stop the run and report the reason.
- Keep the repository private while development is internal.
- Do not expose a Gemini API client to EEA end users using the free tier; review applicable provider terms before any public product integration.

## Priorities
1. Keep the collaborative execution loop reliable, bounded, and reviewable.
2. Add durable task state, run history, shared memory, and recovery after interrupted runs.
3. Add a least-privilege tool registry for GitHub and cloud operations.
4. Add human approval gates for destructive actions, secrets, payments, permissions, production deployments, and merges to main.
5. Add specialist agents and independent automated QA.
6. Build a user-facing control room with task status, agent activity, approvals, and logs.

## Safety constraints
- The autonomous worker may write only to the development branch `feature/neural-core-v1-synced`; it must never push to `main`.
- Never merge to main, deploy production, change billing, or change repository security settings autonomously.
- Never print, commit, or expose API keys, tokens, or secrets.
- Keep each run small and bounded; validate changes with typecheck and build before committing.
- If credentials or providers are missing, stop clearly rather than pretending an agent ran.
- Do not weaken workflow permissions, approval requirements, patch validation, or branch protections.
- Human review remains required before changes are merged to main.

## Definition of progress
Each run selects one useful, non-duplicative next implementation step, asks Gemini for a bounded patch, obtains an independent Cloudflare review, asks Gemini to address valid findings, applies strict path/size checks, and runs typecheck and build. Only validated changes may be committed to the development branch. Failed validation means no commit and no claim of completion.
