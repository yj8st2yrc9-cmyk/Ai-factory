# Effectory Meta Brain — staged completion roadmap

The Meta Brain is the priority. Domain products such as Wall Street and Streetize World remain paused until the core passes its exit gates.

## Definition of done

The first dependable Meta Brain release must:
- Convert requests into versioned canonical task briefs with explicit constraints and acceptance criteria.
- Discover agents, tools and human-facing resources without confusing their capabilities.
- Select every relevant, configured, zero-cost-authorized model agent and log inclusion/exclusion reasons.
- Run independent generation, peer review, cross-improvement and post-improvement verification.
- Preserve immutable artifacts, provenance, disagreements and task history.
- Make evidence-aware decisions; choose NO_DECISION when no candidate passes.
- Validate artifact integrity and expose deterministic validation results.
- Enforce zero-cost/no-paid-fallback, least privilege and explicit approval for side effects.
- Report exactly which agents and tools participated, failed, were blocked or were unavailable.

## Stage 1 — Canonical task contract
**Status: complete; CI passed.**
- Versioned task ID and timestamp, objective and verbatim user request.
- Explicit context, constraints, deliverables and acceptance criteria.
- Conservative risk classification, zero-cost policy, BOTH output mode and META decision mode.
- Identical canonical brief delivered to every eligible agent during independent generation.
- Tests cover deterministic construction, risk classification, request preservation and input limits.

## Stage 2 — Evidence-aware Meta decision
- A bounded evidence-reference extractor now normalizes and deduplicates public HTTP(S) URLs, rejects unsafe URL forms and caps references per artifact.
- Extracted references are attached to artifact IDs and recorded in the append-only task event history.
- A provider-neutral verifier contract supports claim-level outcomes (`supports_claim`, `contradicts_claim`, `inconclusive`, `unavailable`); malformed or cross-host responses are downgraded to unverified.
- No verifier adapter is enabled by default: extraction is not source verification, and all extracted references remain explicitly unverified until a real trusted adapter is configured.

**Status: first implementation complete; strict fail-closed criterion gates added; semantic/source-verification hardening remains.**
- Candidate assessments evaluate relevance, structure, actionability, evidence transparency, risks and validation.
- Acceptance criteria are passed into the decision engine.
- References are treated as unverified; URLs are not proof.
- Unsupported factual-claim signals are surfaced.
- Minimum quality gates prevent polished unsupported prose from automatically winning.
- Every acceptance criterion must now be explicitly assessable and marked met; partial, not-met or not-assessable criteria block recommendation.
- Explicit claims that tests, builds, deployments or external actions were already performed are flagged unless the statement clearly says they were not performed.
- This remains a deterministic text check, not independent proof of truth or execution; real source verification still requires a trusted verifier adapter.
- Meta returns NO_DECISION if no candidate qualifies.
- Structured peer-review JSON is bounded and target-ID checked; invalid or invented artifact IDs are ignored.
- Independent initial and post-improvement peer reviews feed assessments as unverified signals, not majority votes.
- Dissent, alternatives and confidence limitations remain visible in the Meta result, including structured peer-review findings.

**Known limitation:** the evaluator uses deterministic structural and lexical signals. It does not independently verify sources or establish factual truth.

**Exit gate:** independent source verification where supported, stronger semantic criterion evaluation, adversarial multilingual tests and calibration against false positives/negatives.

## Stage 3 — Universal agent and tool registry
**Status: model-agent selection and tool scheduling integrated; provider integrations remain.**
- Provider-neutral registry separates model agents, tool providers and human-facing resources.
- Descriptors include capabilities, operations, transport, configuration, availability, cost evidence, data region, retention, side-effect class and policy notes.
- Dynamic model adapters can join orchestration without changing the orchestrator's provider switch.
- Model-agent selection reads capabilities, operations, configuration, cost evidence and availability from the registry.
- Tool discovery recognizes image, 3D, video, audio, web-research and code-execution needs.
- Relevant tool providers are scheduled in parallel with independent model generation, after capability, operation and zero-cost checks plus runtime preflight.
- Successful tool outputs become shared context for peer review and cross-improvement.
- Blocked, unavailable, unsupported and quota-exhausted tools are reported explicitly.
- Human-facing resources are catalogued but cannot expose executable methods.
- Muse remains non-executable until a real adapter exists.
- GET /api/registry exposes the registry; chat accepts dynamically registered model IDs.

**Known limitation:** no image/video/3D provider is enabled by default. Real adapters must be implemented and registered. Availability remains unknown until preflight. Operator allowlisting is an attestation, not provider-verified free pricing.

## Stage 4 — Shared workspace and task history
**Status: append-only event-store slice complete; full workspace remains.**
- Orchestrator records task creation, participant/tool selection, independent generation, initial and post-improvement reviews, improvements, validation and Meta decision.
- In-memory default plus opt-in JSONL file persistence on a private volume.
- SHA-256 hash chain detects accidental/partial tampering.
- Secret-like fields are redacted; event size is capped at 1 MB; file permissions are owner-only.
- Authenticated `GET /api/tasks` and bounded `GET /api/tasks/:taskId/events` expose task history; both require the server bearer token and set `Cache-Control: no-store`.

**Known limitations:** no encryption-at-rest, retention/expiry policy, multi-process writer lock, authenticated history API or external blob store. File mode is single-process and opt-in; default history is memory-only.

## Stage 5 — Validation and risk control
**Status: first deterministic validation and tool approval gates implemented.**
- Tool adapters declare side-effect class: read-only, creative generation, reversible write, irreversible write, financial or unknown.
- Financial, irreversible, reversible-write and unknown-side-effect tools require explicit approval; high/critical tasks also gate non-read-only tools.
- No approval workflow exists yet, so gated actions remain blocked by default. Read-only model analysis remains available.
- Deterministic artifact validation verifies SHA-256 content hashes, artifact identity, unique IDs, non-empty content and improvement parent lineage before Meta selection.
- Invalid artifacts cannot be recommended; validation results are stored and shown.
- Tests verify financial/write actions are not invoked without approval, high-risk creative operations are blocked and tampered artifacts cannot be selected.

**Known limitation:** risk classification and side-effect declarations are conservative heuristics/operator declarations, not a full security policy engine. Human approval UX, sandbox enforcement and broader deterministic validators remain future work.

## Stage 6 — Multimodal and specialist tool hub
- Implement actual provider adapters for image, video, audio, 3D, web research, coding and data tools.
- Verify API access, pricing, quota, availability, supported operations and data handling before execution.
- Keep provider-specific SDKs behind adapters; do not make the Meta Brain dependent on one vendor.
- Catalog human-facing websites/repositories as resources, never as executable agents.

## Stage 7 — Operational readiness
- Observability, metrics, tracing, usage accounting and cost/quota reporting.
- Load tests with 10, 20 and 50+ agents.
- Failure injection, retry budgets and concurrency limits.
- Retention, recovery, security review, documentation and reproducible deployment.
- Human review before production deployment.

## Parked visual feature — 3D cartoon Cashflow animation

After the Meta Brain core exit gates are passed, add a visual experience to the future Wall Street module:
- A polished 3D cartoon animation that makes cash flow visibly appear and move through a simple financial world.
- Animate money entering and leaving: income streams, expenses, assets, liabilities and the resulting net cash flow.
- Use clear animated objects, arrows, labels and transitions so the user can understand positive and negative cash flow at a glance.
- Keep it educational and interactive; do not imply that the animation predicts returns or executes financial operations.
- This is a parked design requirement, not current implementation scope. Meta Brain completion remains the priority.

## Current development boundary

- Work only on feature/universal-collaboration-architecture.
- No merge to main, production deployment, or changes to Streetize without separate explicit approval.
- No paid APIs or hidden fallback.
- Do not implement Wall Street until the Meta Brain core has passed its relevant exit gates.
- Existing financial files are isolated design/paper-ledger scaffolding; they do not enable real trading.

## Latest verification

Commit `3a92aa1fab576638eeecbb326b7bd82605c8b8c4` passed TypeScript typecheck, build and all 52 CI tests (0 failures). The evidence-reference extraction/verifier-contract commits are newer and do not yet have an associated CI run; they are not marked verified.
