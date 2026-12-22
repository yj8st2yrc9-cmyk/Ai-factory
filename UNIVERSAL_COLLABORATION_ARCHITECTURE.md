# Effectory — Universal Collaborative Intelligence Architecture

## Product decision

Effectory uses **BOTH** output mode and **META** final decision mode:
- Meta selects and explains one recommended result.
- Meta also presents the strongest valid alternatives.
- Disagreement is preserved and attributed; consensus is never fabricated.

## Core operating rule

For every task, Meta discovers all registered agents and tools, filters them by task relevance, capability, availability, policy, and cost constraints, then dispatches work concurrently to every eligible participant.

No provider has a permanent privileged role such as "implementer only" or "reviewer only". Any eligible agent may ideate, produce artifacts, critique, test, or improve another contribution, subject to its actual capabilities.

Irrelevant agents are not invoked merely to increase participant count. They may be recorded as skipped with a reason.

## Architecture layers

1. **Meta Orchestrator** — understands the task, decomposes it, sets acceptance criteria, chooses output mode, and owns the final decision.
2. **Universal Agent Registry** — stores provider identity, model, capabilities, modalities, supported operations, API/connector transport, availability, cost model, quota limits, data-region constraints, and policy restrictions.
3. **Capability & Relevance Matcher** — selects every eligible participant for each subtask; records why each participant was included or excluded.
4. **Parallel Execution Engine** — launches independent proposals concurrently with a shared task brief and acceptance criteria.
5. **Artifact Workspace** — stores immutable, versioned proposals and artifacts with provenance, checksums, timestamps, and access controls.
6. **Shared Context Service** — shares task requirements and, after the independent phase, makes eligible artifacts available for peer collaboration.
7. **Peer Review & Cross-Improvement Engine** — allows each participant to review other contributions, explain disagreements, and submit improved versions.
8. **Validation Engine** — runs deterministic tests, builds, policy checks, source checks, and modality-specific quality checks where available.
9. **Meta Consensus Engine** — scores evidence and acceptance criteria, selects the recommended result, and preserves viable alternatives and minority opinions.
10. **Quota, Cost & Policy Guard** — blocks paid fallback, enforces provider limits, data handling rules, and user-configured spending boundaries.
11. **Audit & Observability** — records actual participation, tool execution, failures, costs, quota state, decisions, and test evidence.

## Collaboration lifecycle

### A. Task understanding
Meta creates a canonical task brief containing the objective, constraints, context, deliverable types, acceptance criteria, risk level, and budget policy.

### B. Dynamic participant selection
The matcher selects all registered agents relevant to each task or subtask. Selection is based on verified capabilities and actual executable access, not marketing claims or display names.

### C. Independent parallel generation
All selected agents receive the same canonical brief concurrently. During this phase, they cannot see one another's proposals. Each returns a proposal, artifacts, assumptions, confidence, resource usage, and known limitations.

### D. Shared review
After independent submissions are sealed, eligible agents receive the other proposals and can review them. Reviews must identify concrete strengths, weaknesses, risks, and evidence.

### E. Cross-improvement
Agents may submit revised proposals or patches informed by peer feedback. Original versions remain preserved. A provider is not credited with work it did not actually perform.

### F. Validation
Artifacts are validated with deterministic checks whenever possible. For code, this includes scoped patch validation, tests, typecheck, build, and security checks. For external media generation, the system records the exact generator execution and resulting artifact.

### G. Meta decision — BOTH
Meta produces:
- one recommended result with reasons and validation status;
- the best viable alternatives with trade-offs;
- unresolved disagreements and minority views;
- a clear distinction between verified facts, agent opinions, and untested claims.

Meta may reject all proposals and request another round if none meets acceptance criteria.

## Provider and tool integration

The registry distinguishes:
- **Model agents**: callable through an authorized API or supported connector.
- **Tool providers**: image, video, audio, search, code execution, or other specialized operations.
- **Human-facing services**: websites or consumer apps without a supported automation/API path. These are catalogued as discoverable resources, not falsely marked as executable agents.

A model subscription in a consumer chat product is not assumed to grant API access. Each integration must use an explicitly supported and authorized transport. Credentials are stored only in approved secret stores and never in prompts, repository files, or logs.

## Suggested agent contract

Each provider adapter should expose a normalized contract:

- `describeCapabilities()`
- `checkAvailability()`
- `estimateUsage(task)`
- `generate(taskBrief, context)`
- `review(artifact, reviewBrief)`
- `improve(artifact, feedback)`
- `reportUsage()`

Unsupported operations must return an explicit unsupported result, not a fabricated success.

## Suggested normalized records

### Agent profile
- id, provider, model, enabled
- capabilities and modalities
- supported operations and transport
- quota and cost policy
- data residency / retention metadata
- availability and last verified time

### Task participant
- task id, agent id, eligibility decision and reason
- execution status: queued, running, succeeded, failed, quota_exhausted, unavailable, skipped
- actual operations performed
- usage and timestamps

### Artifact
- artifact id, task id, agent id, version
- type, immutable location, checksum
- parent artifact / revision lineage
- validation results and provenance

### Meta decision
- recommended artifact
- alternatives
- scoring dimensions and evidence
- dissenting opinions
- validation status
- reason for inclusion/exclusion of participants

## Decision policy

Meta evaluates each candidate against task-specific criteria. Default dimensions are correctness, task fit, quality, safety, feasibility, efficiency, and verifiability. Weights must be adapted to the task type rather than treated as universal truth.

Agent votes are evidence, not authority. Meta must not select by majority vote alone, verbosity, provider reputation, or self-reported confidence. Deterministic validation and source evidence take precedence where available.

## Cost, quota, and failure policy

- Zero additional cost is the default policy for the current autonomous worker.
- No paid fallback and no hidden spend.
- Before dispatch, estimate and check availability where provider APIs permit.
- If a provider becomes unavailable or exhausts quota, mark it accurately; continue with remaining eligible participants only if the task can still produce a clearly labelled partial result.
- Never claim that an unavailable provider participated.
- Preserve completed work so interrupted tasks can resume without discarding valid artifacts.
- Do not use multiple accounts or other quota-evasion methods.

## Security and autonomy boundaries

- Isolate provider outputs and treat them as untrusted input.
- Apply least-privilege access to tools, repository scopes, and secrets.
- Use sandboxed workspaces for generated code and files.
- Require deterministic validation before accepting code artifacts.
- Autonomous workers may write only to designated development branches.
- No automatic merge to the default branch, production deployment, or irreversible external action without the required explicit authorization.
- Keep secrets out of repository content, task prompts, artifacts, and logs.

## Implementation roadmap

1. Replace the fixed Gemini/Cloudflare role assumptions with a provider-neutral registry and adapter contract.
2. Implement relevance-based participant selection and parallel independent generation.
3. Add immutable artifact storage and participant/provenance records.
4. Implement reciprocal review and cross-improvement rounds.
5. Add task-specific validation and Meta's BOTH decision output.
6. Add additional providers only through verified, authorized adapters.
7. Add specialized image/video/audio/search tools as tool capabilities, not as pretend language-model agents.
8. Expand observability, quota enforcement, recovery, and controlled self-improvement.

## Acceptance criteria for the first implementation

- At least two eligible providers can generate independently in parallel.
- The system can add more providers without changing orchestration logic.
- All eligible configured agents are considered for each task.
- Inclusion and exclusion decisions are recorded with reasons.
- Each artifact has accurate provider provenance.
- Peer review and cross-improvement are distinct phases.
- Meta outputs a recommended result plus alternatives.
- Quota exhaustion and unavailable providers are visible and never fabricated.
- Paid fallback is impossible under the configured zero-cost policy.
- Existing development-branch-only and no-auto-merge protections remain intact.
