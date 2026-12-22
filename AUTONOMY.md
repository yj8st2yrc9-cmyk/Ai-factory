# Effectory autonomous development mandate

## Mission
Build Effectory into a cloud-hosted, provider-neutral collaborative intelligence system. The Meta Brain is the coordinating authority; specialist model agents and tool providers contribute only through real, configured adapters.

## Operating model
- The Meta Brain defines the task brief, acceptance criteria, risk and budget before execution.
- Every configured, available, relevant and zero-cost-authorized model agent receives the same independent brief concurrently.
- Independent proposals are sealed before agents can see one another's work.
- After generation, agents review one another, cross-improve their own proposals, and independently verify improved work.
- Meta evaluates evidence, tests, risk and acceptance criteria. It may return NO_DECISION; majority vote and provider popularity are not decision rules.
- Tool providers are separate from model agents. Human-facing websites and repositories are resources, not executable agents.
- Only providers with real supported adapters may be reported as participants. Unsupported or unavailable integrations must remain explicit.
- ChatGPT is interactive support in this conversation, not a background process running between conversations.

## Zero-cost operating policy
- Use only provider allocations whose zero-cost status has been explicitly authorized for the current environment.
- An operator allowlist is an attestation, not proof of provider pricing; disclose that limitation.
- Never enable paid fallback, automatic top-ups, paid model routing or billing upgrades.
- When a provider quota is exhausted, mark it as quota_exhausted and continue only with other eligible agents. Never claim the exhausted agent participated.
- Do not assume consumer subscriptions provide background API access.
- Keep the repository private while development is internal.
- Review provider terms, data region and retention before exposing any provider to end users, especially in the EEA.

## Priorities
1. Complete and harden the universal Meta Brain, validation and collaborative execution loop.
2. Implement real provider adapters and verify their availability, pricing, quota and data handling.
3. Add durable shared workspace, task history, recovery, tracing and usage accounting.
4. Add least-privilege tool integrations and human approval gates for side effects.
5. Load-test with 10, 20 and 50+ agents and add failure-injection coverage.
6. Build a user-facing control room with task status, agent activity, approvals and logs.

## Legacy worker status
- The existing Gemini/Cloudflare script is a sequential two-provider prototype, not the universal parallel collaboration engine.
- Its workflow is manual-dispatch only and disabled unless the separate repository variable EFFECTORY_LEGACY_WORKER_ENABLED is explicitly set to true.
- Do not treat this prototype as proof that all registered agents participate.
- The legacy worker may write only to feature/universal-collaboration-architecture.

## Safety constraints
- Work only on feature/universal-collaboration-architecture.
- Never push to main, merge pull requests, deploy production, change billing or change repository security settings autonomously.
- Never print, commit or expose API keys, tokens or secrets.
- Keep every autonomous run small and bounded; validate changes before committing.
- If credentials or providers are missing, stop clearly rather than pretending an agent ran.
- Do not weaken workflow permissions, approval requirements, patch validation or branch protections.
- Financial code remains parked paper-ledger scaffolding. No broker connection or real-money execution.
- Do not modify Streetize.

## Definition of progress
A valid collaborative run records the canonical brief, actual participants, excluded providers and reasons, independent outputs, peer reviews, cross-improvements, deterministic validation, Meta's recommendation or NO_DECISION, and provider usage/quota status. No stage may be reported as completed unless its underlying operation actually ran.


## Bounded autonomous development runner
- `npm run autonomous` runs the universal orchestrator in bounded development iterations using the real provider adapters already registered in the application.
- Every iteration requires at least two configured, relevant model adapters explicitly listed in `EFFECTORY_ZERO_COST_AGENT_IDS`; all selected agents must complete generation, peer review, cross-improvement and post-improvement review before a patch is eligible.
- Meta must recommend a validated artifact. A NO_DECISION, incomplete collaboration, quota failure or missing provider stops the run without applying a patch.
- The runner accepts only small patches to approved source, test and documentation paths; it runs tests, typecheck and build before committing.
- Commits are pushed only to `feature/universal-collaboration-architecture`; there is no merge, deployment, paid fallback or change to Streetize.
- The GitHub Actions workflow is manual-dispatch only and has a 70-minute hard timeout with a configurable run budget up to 60 minutes. It may stop earlier when the backlog is empty, providers are unavailable, free quota is exhausted, validation fails or Meta returns NO_DECISION. It does not promise a minimum runtime.
- GitHub Actions workflow dispatch requires the workflow to be available from the repository's default branch. This feature-branch implementation must be reviewed and explicitly merged before it can be launched through the Actions UI. Do not merge it automatically.
