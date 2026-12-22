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
- The router completes its fallback sequence before the Gateway appends the individual attempt events. Thus these are durable audit records, not a per-attempt pre-call checkpoint. A later iteration should add router lifecycle callbacks to persist before and after each provider call.
- Default TaskStore remains in-memory unless `EFFECTORY_TASK_STORE_PATH` points to persistent storage. JSONL persistence is single-process; do not run multiple replicas against one file.
- Provider availability and quota reset times remain unknown unless an adapter supplies reliable runtime evidence.
- No actual external provider call is implied by adapter registration alone. Configuration, operation grants, cost policy, and runtime availability remain separate gates.

## API usage
Construct `new AgentGateway(universalRegistry, taskStore)`, then call `execute({ taskId, prompt, capabilities, operation })`. Optional budget, context, risk, approval, signal and excluded-provider fields are supported. The default budget is zero-cost only.
