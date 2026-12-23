# Agent Gateway

## Purpose
The Agent Gateway is the provider-neutral execution boundary between task orchestration and registered model adapters. It routes only through `UniversalRegistry` and `executeWithProviderFallback`; it does not create credentials, change provider settings, or bypass quota limits.

## Safety gates
- Zero-cost is the default: `budgetMode=zero_cost`, `maxSpend=0`.
- A provider must already be registered, configured, enabled, have the requested operation grant and capability, pass registry policy, and be explicitly allowlisted with valid zero-cost evidence.
- Paid and unknown-cost providers are excluded by default. The Gateway does not silently authorize spend.
- Provider errors classified as quota exhaustion are recorded and the router may try the next eligible provider. Provider/account limits are respected; no key or account rotation.
- No eligible provider means a recorded blocked result, not a hidden paid fallback.

## Audit events
For each request, the Gateway writes:
1. `agent_execution_started` with task, operation, capabilities and budget policy.
2. `agent_provider_attempt` for every attempted provider.
3. `provider_quota_exhausted` when the registry reports exhausted quota.
4. `agent_output_recorded` with the successful provider and output before returning it, or `agent_execution_blocked` if no provider succeeds.

The TaskStore redacts secret-like fields and maintains its event hash chain. Output payloads are subject to the TaskStore's 1 MB event limit.

## Current limitations
- The Gateway is an explicit reusable execution API; it is not yet substituted for every direct `runOne` call in the orchestrator.
- The router exposes lifecycle callbacks. The Gateway persists a started-attempt event before each provider call and a result event immediately after it, before considering fallback. If the audit store cannot persist the pre-call checkpoint, that provider call is not started.
- Default TaskStore remains in-memory unless `EFFECTORY_TASK_STORE_PATH` points to persistent storage. JSONL persistence is single-process; do not run multiple replicas against one file.
- Provider availability and quota reset times remain unknown unless an adapter supplies reliable runtime evidence.
- No actual external provider call is implied by adapter registration alone. Configuration, operation grants, cost policy, and runtime availability remain separate gates.

## API usage
Construct `new AgentGateway(universalRegistry, taskStore)`, then call `execute({ taskId, prompt, capabilities, operation })`. Optional budget, context, risk, approval, signal and excluded-provider fields are supported. The default budget is zero-cost only.


## Meta Brain integration

The application injects an `AgentGateway` into the orchestrator. Generation, peer review, improvement and post-improvement review calls use the Gateway when it is present. Each call is hard-scoped to the selected participant ID through `allowedProviderIds: [id]`; this prevents an unrelated provider from silently impersonating a selected participant. A quota failure therefore fails that participant's phase rather than substituting a different identity. Cross-provider role substitution requires an explicit, audited role-to-provider mapping and is not enabled by this integration.

Gateway calls inherit the orchestrator timeout via an AbortSignal. Timeout aborts the provider request and returns a `timed_out` result. The application defaults to a zero-cost budget and still relies on UniversalRegistry configuration, operation grants, capability checks and zero-cost allowlisting. The Gateway integration does not itself establish that any external provider is connected or free.

## Phase-level orchestration checkpoints (23 Dec 2026)

- The orchestrator now persists a versioned checkpoint after independent generation, peer review, cross-improvement, post-improvement review, and final completion, in addition to the initial task checkpoint.
- Each checkpoint records the completed phases, remaining phases, current next action, artifact references, and structured review findings or failed improvement attempts where available.
- This narrows the recovery point if a process stops between collaboration phases. It does not yet replay or resume the orchestration automatically: provider execution still requires an explicitly configured and authorized adapter, and checkpoint durability still depends on a persistent `EFFECTORY_TASK_STORE_PATH`.
- The orchestration checkpoint test now expects six ordered revisions and verifies the phase progression.

## Recovery Manager (23 Dec 2026)

- Authenticated endpoint: `POST /api/tasks/:taskId/recover`. It reads the latest valid checkpoint and task event history, determines a handoff reason from recorded quota, availability, interruption or failure events, and asks the injected Worker Scheduler for a replacement.
- Recovery preserves the checkpoint's budget. In `zero_cost` mode, only enabled workers with verified or operator-attested zero cost are eligible. Unknown-cost and paid workers remain blocked. Providers recorded as quota-exhausted are excluded from the recovery lease.
- The scheduler lease and handoff are persisted before the checkpoint is marked resumed. The new worker/provider/model identity is written into the next checkpoint revision; completed steps and the next action are preserved.
- Response status `prepared` means the recovery handoff and checkpoint are ready, **not** that model execution has started. The endpoint returns `execution: "not_started"`. Actual phase replay is deliberately separate until a resumable phase executor is wired to the Gateway.
- The endpoint requires an injected Worker Scheduler with current worker descriptors. No default provider inventory is assumed. If no eligible worker exists, recovery returns a blocked result and does not make a provider call.
- Current phase capability mapping is conservative and deterministic. It is not a semantic planner, and worker leases remain single-process coordination rather than a distributed lock.


## Phase Replay Engine (23 Dec 2026)

- Authenticated endpoint: `POST /api/tasks/:taskId/replay-next`. It replays only the first pending phase when it matches the checkpoint's current step.
- Supported provider-backed phases: generation, peer review, cross-improvement, and post-improvement review. The deterministic Meta Decision step reconstructs original and improved artifacts from the event log, validates hashes and lineage, rebuilds structured peer-review records, and runs the existing evidence-gated decision function. The final validation step rechecks artifact integrity and writes the terminal task/checkpoint state; it refuses to finalize if the Meta decision event is absent.
- The replay prompt is reconstructed from the task event history. Historical event payloads are passed as untrusted data; they are not treated as instructions.
- Replay is scoped to the exact provider ID in the checkpoint, with zero-cost budget only. No fallback to a different provider identity, paid provider, or unknown-cost provider is permitted.
- A `phase_replay_started` event is persisted before calling the Gateway. If a process stops after the provider may have run but before a replay output is durably recorded, the same checkpoint is blocked for manual inspection rather than blindly executing twice.
- Successful output is persisted as `phase_replay_output_recorded` before advancing the checkpoint revision. The next phase is not started in the same request.
- The endpoint requires an unexpired active Worker Scheduler lease for provider-backed phases. Deterministic Meta Decision and final validation do not require a worker lease. Provider identity for model-backed phases must also be an exact UniversalRegistry ID. The engine does not yet rebuild the full in-memory artifact graph used by the original orchestrator, and Meta decision/validation finalization remains a separate next block.
