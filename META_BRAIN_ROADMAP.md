# Effectory Meta Brain — staged completion roadmap

This roadmap prioritizes completing the universal Meta Brain before implementing domain products such as Wall Street. Financial-market code currently present is isolated scaffolding and is not the active development priority.

## Definition of done

The Meta Brain is considered ready for its first dependable release only when it can:
- Turn a user request into a structured, versioned task brief.
- Discover every registered agent/tool and accurately describe actual capabilities, availability, cost, quota, policy and transport.
- Select all relevant eligible participants and log every inclusion/exclusion reason.
- Run independent generation concurrently, then peer review, then cross-improvement.
- Preserve immutable artifacts, provenance, disagreements and task history.
- Make an evidence-aware decision against explicit acceptance criteria; choose NO DECISION when evidence is insufficient.
- Run deterministic validation and expose its results.
- Enforce zero-cost/no-paid-fallback policy, least privilege and human approval for sensitive actions.
- Explain exactly which agents/tools really participated and which did not.

## Stages

### Stage 1 — Canonical task contract (complete; CI passed)
- Versioned task ID and timestamp.
- Objective and verbatim user request.
- Explicit context, constraints, deliverables and acceptance criteria.
- Risk classification, zero-cost policy, BOTH output mode and META decision mode.
- Identical canonical brief delivered to each agent during independent generation.
- Tests for deterministic construction, risk classification, preservation and input limits.

**Exit gate:** passed on commit 61797e3d300ae55987d7defe4e5e3a602f765ecc. CI typecheck, build and test steps all succeeded.

### Stage 2 — Evidence-aware Meta decision (first implementation complete; CI passed; hardening remains)
- Replace keyword-only quality ranking with structured candidate assessments.
- Evaluate candidates against the canonical task acceptance criteria.
- Separate request relevance, references, assumptions, risks, validation and unsupported-claim signals.
- Treat URLs as unverified references, never as proof of correctness.
- Preserve dissent and alternatives; no majority voting.
- Apply minimum quality gates and return explicit NO_DECISION if no candidate qualifies.
- Keep confidence capped and clearly heuristic; this is not a truth detector.
- Peer-review responses use a bounded, target-ID-checked JSON contract; invalid or invented artifact IDs are ignored.
- Initial peer-review findings and independent post-improvement verification feed the Meta assessment as unverified signals, not majority votes.
- Orchestrator prompts require Evidence, Assumptions, Risks and Validation sections.
- Adversarial tests reject polished unsupported prose and verify valid candidates, alternatives and empty candidate sets.

**Current limitation:** the evaluator uses deterministic structural and lexical signals. It does not independently verify sources, prove factual truth, or replace semantic/human review.

**Exit gate for full Stage 2:** add independent source verification where supported, semantic acceptance-criterion evaluation, adversarial multilingual tests and calibration against false positives/negatives.

### Stage 3 — Universal agent and tool registry (model-agent selection integrated; CI passed)
- Provider-neutral registry contracts distinguish model agents, tool providers and human-facing resources.
- Descriptors include capabilities, operations, transport, configuration, availability, cost evidence, data region, retention and policy notes.
- Dynamic adapter registration is supported without editing the orchestrator's provider switch.
- Model-agent participant selection now reads capabilities, operations, configuration, cost evidence and availability from the universal registry.
- Tool requirement discovery recognizes image, 3D, video, audio, web-research and code-execution needs.
- Relevant tool providers are scheduled in parallel with independent model generation, after capability/operation/cost checks and runtime preflight.
- Successful tool outputs become shared context for peer review and cross-improvement; blocked or unavailable tools are reported explicitly.
- Unsupported operations, unknown availability, paid/unknown cost, quota exhaustion and human-only resources have explicit states.
- Existing model adapters are represented in the registry; Muse remains non-executable until a real adapter exists.
- Added /api/registry for transparent inspection; chat accepts dynamically registered model profiles.

**CI evidence:** typecheck, build and all 28 tests passed on commit b810784747ebd6284fe9c987ff965e6b95a095a3.\n\n**Current limitation:** tool/resource adapters can be catalogued, tool adapters still need real provider implementations and startup registration; no image/video/3D provider is enabled by default. Availability is unknown until an adapter preflight runs; an operator allowlist is an attestation, not provider-verified free pricing.

- Normalize model agents, tool providers and human-facing resources as distinct types.
- Provider adapters declare capabilities, supported operations, transport, availability, quotas, cost, policy, data region and retention.
- Preflight every candidate before invocation.
- Never treat a UI label, API key, or website as proof of executable capability.
- Support registry growth without hard-coded provider-specific orchestration.

**Exit gate:** contract tests for configured, unavailable, quota-exhausted, unsupported, policy-blocked and zero-cost-ineligible providers.

### Stage 4 — Durable shared workspace and task history (append-only event-store slice complete; CI passed; full workspace remains)
- Persist task briefs, agent participation, outputs, reviews, revisions and decisions through an append-only event trail.
- In-memory default plus opt-in JSONL file persistence on a private volume.
- SHA-256 hash chaining, replay verification, 1 MB event cap, secret-like field redaction and owner-only file permissions.
- Orchestrator records task creation, participant/tool selection, generation, initial and post-improvement reviews, improvements, validation and Meta decision.
- Immutable artifacts with hashes, parent lineage, timestamps and provenance.
- Safe retention controls and local/private-by-default storage.
- Resume interrupted tasks without duplicating paid or quota-consuming calls.

**CI evidence:** typecheck, build and all 43 tests passed on commit 4b2f75a2da86d8a7c4ed290ff4b3c028e21541d0.\n\n**Current limitations:** no authenticated history API, encryption-at-rest, retention/expiry policy, multi-process writer lock or external artifact/blob store. File mode is single-process and opt-in; default history is memory-only.\n\n**Exit gate:** restart/recovery, integrity, access-control, retention and concurrent-writer tests pass.

### Stage 5 — Validation and risk control (first tool approval gates implemented; CI passed)
- Provider adapters declare side-effect class: read-only, creative generation, reversible write, irreversible write, financial or unknown.
- Financial, irreversible, reversible-write and unknown-side-effect tools require explicit approval; high/critical tasks also gate non-read-only tools.
- No approval workflow exists yet, so gated actions remain blocked by default. Read-only model analysis remains available.
- Deterministic artifact validation verifies SHA-256 content hashes, artifact identity, unique IDs, non-empty content and improvement parent lineage before Meta selection.
- Invalid artifacts are excluded from recommendation; validation failures are recorded in task history and shown in the result.
- Tests verify financial/write actions are not invoked without approval, high-risk creative operations are blocked and tampered artifacts cannot be selected.

**Current limitation:** risk classification and side-effect declarations are conservative heuristics/operator declarations, not a full security policy engine. Human approval UX, sandbox enforcement and deterministic validators remain future work.

- Deterministic validation adapters for tests, builds, schemas, sources and policy.
- Risk classification and approval gates for irreversible, financial, privacy-sensitive or external actions.
- Least privilege, isolated execution, bounded timeouts and payload limits.
- Full audit trail, kill switch and explicit failure states.

**Exit gate:** unsafe or unvalidated actions are blocked by tests, not merely discouraged in prompts.

### Stage 6 — Multi-modal and specialist tool hub
- Add image, video, audio, web research, coding, data and domain-specific tools through the same provider-neutral contract.
- Verify tool access and supported operations at runtime.
- Keep provider-specific SDKs behind adapters; do not make the Meta Brain dependent on one vendor.

**Exit gate:** tool adapters pass the same contract, provenance and safety tests as model agents.

### Stage 7 — Operational readiness
- Observability, metrics, tracing, usage accounting and cost/quota reporting.
- Load tests with 10, 20, 50+ agents.
- Failure injection, retry budgets and concurrency limits.
- Documentation, setup validation and reproducible deployment.
- Human review before any production deployment.

**Exit gate:** full CI, security review, quota/cost checks and documented operational runbook.

## Current development boundary

- Work only on feature/universal-collaboration-architecture.
- No merge to main, production deployment, or changes to Streetize without separate explicit approval.
- No paid APIs or hidden fallback.
- Do not implement the Wall Street product until the Meta Brain core has passed its relevant exit gates.
- Existing financial files are isolated design/paper-ledger scaffolding; they do not enable real trading.
