# Universal Tool Compatibility & Symbiosis Matrix

Last reviewed: 2026-12-22
Status: architecture specification and compatibility assessment; not an installation record.

## 1. Executive architecture

Effectory/MAHI is the control plane. Tools do not coordinate with one another directly by sharing credentials or unrestricted access. They collaborate through a common task contract, capability registry, artifact store, event stream, policy broker and validation gates.

The intended system supports **concurrent work where tasks are independent**, followed by **structured peer review and cross-improvement**. It does not keep every integration running at all times. That would create unnecessary cost, contention, security exposure and duplicate work.

### Shared collaboration fabric

1. **Meta Brain / Task Planner** — canonical task brief, subtasks, dependencies, acceptance criteria, risk class and budget.
2. **Universal Registry** — tool identity, class, capabilities, transport, configuration, operator grants, cost, quota, data handling and runtime health.
3. **Policy Broker** — least-privilege grants per task; read-only by default; approval for writes, external actions, finance and deployment.
4. **Scheduler** — dependency-aware DAG; parallelize independent nodes; serialize conflicting writes and rate-limited provider calls.
5. **Agent Gateway** — normalized model/tool contracts; adapters translate to each vendor's native interface.
6. **Artifact & Memory Store** — immutable outputs, versions, checksums, citations, provenance and durable task events.
7. **Message/Event Bus** — task events and artifact references, not raw credentials or uncontrolled prompt broadcasts.
8. **Peer Review & Improvement** — independent proposals first, then reciprocal review, then bounded revision rounds.
9. **Validation & Security** — tests, typecheck, build, source verification, skill/MCP scanning, sandboxing and policy checks.
10. **Meta Decision & Audit** — recommended output plus alternatives, dissent, evidence, actual participation and spend.

### Collaboration protocol

`PLAN → PREFLIGHT → PARALLEL_GENERATE → SEAL_ARTIFACTS → PEER_REVIEW → CROSS_IMPROVE → VALIDATE → META_DECIDE → REMEMBER → SHIP_GATE`

- Parallel generation is only for independent subtasks. A shared mutable file, database migration, browser profile or external account must have one writer or a lock.
- Agents first work independently to reduce anchoring. Once their artifacts are sealed, peers receive references and review briefs.
- Cross-improvement creates a new artifact version; it never overwrites the original.
- Meta selects based on task-specific evidence and acceptance criteria, not majority vote or provider brand.
- An unavailable or unconfigured integration is marked unavailable/skipped; never represented as a participant.
- The scheduler may launch every *eligible* participant for a task when budget, rate limits and risk allow. It must not launch irrelevant catalog entries.

## 2. Compatibility status vocabulary

| Status | Meaning |
|---|---|
| Native-fit | Fits the current Node.js/TypeScript control plane or can be called through a supported API/MCP contract with modest adapter work. |
| Adapter-needed | Useful but requires a reviewed provider adapter, normalized schema, auth handling and contract tests. |
| Sidecar | Runs as a separate process/service/container; communicate over a narrow authenticated API or job queue. |
| Desktop-only | Human-operated desktop workflow; not a headless server worker. |
| Conditional | Hardware, account, license, quota, network, OS or provider-specific conditions must be satisfied. |
| Overlap | Duplicates another selected capability; choose one primary implementation initially. |
| Catalog-only | Discovered reference; not executable in Effectory. |
| Not-core | Tutorial, publishing add-on or specialist utility; only enable when a concrete workflow needs it. |

No status above implies installation, API entitlement, provider identity verification or current runtime availability.

## 3. Repository/tool compatibility matrix

| # | Component | Class / role | Fit | Recommended relationship | Concurrency and guardrails |
|---:|---|---|---|---|---|
| 1 | CC Switch | Desktop CLI/model configuration manager | Desktop-only | Developer workstation convenience; not Meta control plane | Never mutate production secrets/config; no server orchestration role. |
| 2 | PAL MCP | Cross-model consultation/delegation | Adapter-needed | Optional model gateway behind Agent Gateway; compare against native provider adapters | One task-scoped context; redact secrets; enforce provider allowlist and cost ceiling. |
| 3 | Claude Squad | Parallel coding sessions/worktrees | Sidecar / overlap | Use only if existing Effectory worktree scheduler lacks required lifecycle features | One worktree per worker; no concurrent writes to same branch/path; merge only after review. |
| 4 | Screenpipe | Local screen/audio memory | Conditional / privacy-sensitive | Excluded from default stack; opt-in local source only | Consent, local encryption, retention, redaction and pause/stop control; never capture secrets by default. |
| 5 | Chrome MCP | Browser MCP control | Adapter-needed / overlap | Alternative browser adapter; choose only if it passes browser-use POC better | Dedicated profile, domain allowlist, read-only default; human approval for submit/purchase/post/delete. |
| 6 | UI-TARS Desktop | Visual computer-use agent | Sidecar / conditional | Specialist computer-use worker, not a general browser research default | Isolated desktop session, visible action log, screenshot privacy, confirmation for consequential actions. |
| 7 | Nanobrowser | Browser extension agent | Overlap | Alternative to browser-use/Chrome MCP; do not activate all | Extension permissions minimized; disposable profile; no account writes without approval. |
| 8 | drawDB | Visual schema designer | Desktop/web utility | Human design input; schema exported into reviewed migrations | One migration author; DB reviewer validates generated SQL; never apply to production directly. |
| 9 | Puck | React visual page editor | Adapter-needed | Optional UI editing surface; outputs reviewed React component/config artifacts | Preview branch, component allowlist, schema validation; no arbitrary code execution from editor content. |
| 10 | tweakcn | Theme/token editor | Not-core | UI design helper; export tokens to version-controlled theme files | Token-only diff; visual regression checks before merge. |
| 11 | VHS | Terminal demo recorder | Not-core | Documentation/release artifact generator after CI | Use synthetic terminal data; scrub paths, usernames, tokens and logs. |
| 12 | SadTalker | Talking-head video generation | Sidecar / conditional | Creative worker behind media job queue | Consent and likeness rights; GPU capacity; isolate uploaded assets and outputs. |
| 13 | Video Subtitle Remover | Video inpainting/post-production | Sidecar / conditional | Optional post-processing worker after video generation | GPU/disk quotas; preserve source; produce versioned output; rights checks. |
| 14 | NarratoAI | Script/voice/subtitle/video pipeline | Sidecar / conditional | Candidate media orchestrator; compare to existing Remotion/Motion Canvas pipeline | Avoid duplicate orchestration; track each model/API and asset license. |
| 15 | Stable Diffusion WebUI | Image generation UI/runtime | Sidecar / overlap | Alternative to InvokeAI; not installed beside it initially | Dedicated GPU worker; model/license provenance; network isolation and resource quotas. |
| 16 | InvokeAI | Image generation/editing canvas | Sidecar / conditional | Preferred first self-hosted image workflow candidate | GPU/VRAM/storage check; separate media worker; pin models and licenses. |
| 17 | Krita AI Diffusion | Artist desktop plugin | Desktop-only | Human creative workstation; exchange assets through approved artifact store | No headless server assumption; user-controlled project files and model endpoints. |
| 18 | Dub | Branded short links/analytics | Adapter-needed / not-core | Optional outbound publishing service | Domain ownership, analytics privacy, explicit approval before public link creation. |
| 19 | React Email | Email template authoring | Native-fit / not-core | Build-time template library for notifications | Preview/render tests; sending is a separate side effect requiring approval. |
| 20 | Satori | JSX/CSS to SVG/Open Graph images | Native-fit / not-core | Build-time graphics renderer for publishing pipeline | Deterministic render, asset license and output-size checks. |
| 21 | Claude Code | Coding agent and plugin/example ecosystem | Adapter-needed | Specialist coding worker through Agent Gateway or controlled CI runner | Repo allowlist, patch-only output, sandbox, no secrets in prompt, review before merge. |
| 22 | Claude Agent SDK Python | Anthropic agent runtime (Python) | Sidecar / overlap | Optional Python specialist worker; not default while core is Node.js | Separate environment, bounded tool permissions, task/artifact contract; avoid duplicate main orchestrator. |
| 23 | Claude Agent SDK TypeScript | Anthropic agent runtime (TypeScript) | Native-fit / adapter-needed | First SDK candidate to evaluate for a Claude worker in Node.js core | Keep behind provider adapter; exact supported operations/model IDs verified against official docs. |
| 24 | Claude Code Action | GitHub PR/issue automation | Adapter-needed / side-effecting | Optional GitHub-native coding workflow; not always-on Meta Brain | Disabled until minimal token permissions, branch protection, comment trigger scope and review policy validated. |
| 25 | Claude Code Security Review | PR security review action | Adapter-needed | Independent security reviewer in CI, supplementary to local tests/scanners | Non-blocking pilot then tuned gate; never treat one model review as complete security assurance. |
| 26 | Claude Cookbooks | Agent/tool/RAG/eval notebooks | Catalog-only / reference | Research and prototype recipes; selectively port tested patterns | Do not run notebooks with secrets or untrusted code; pin dependencies and review licenses. |
| 27 | MCP Servers | Reference MCP server implementations | Adapter-needed / catalog-only until audited | Reuse selected server implementations behind MCP Gateway | Per-server allowlist, path/repo scope, read-only defaults, tool-level approval, prompt-injection isolation. |

## 4. Recommended integrated topology

### Core control plane

- Effectory Meta Brain owns planning, task IDs, policy, routing, memory and final decisions.
- Universal Registry is the single source of truth for provider/tool state.
- Agent Gateway normalizes Claude, OpenAI, Gemini, Grok, DeepSeek and other model adapters. A model name or consumer subscription is not proof of API access.
- PAL MCP is optional cross-model bridge, not a second scheduler. If it overlaps with the native gateway or cannot enforce task-scoped credentials, keep it out.
- Claude Agent SDK TypeScript is the first Anthropic-specific runtime candidate. Python SDK is a specialist sidecar only if a Python-only dependency justifies it.
- Claude Code/Claude Squad are coding execution options; use Effectory's own task/worktree lifecycle as source of truth to avoid competing schedulers.
- MCP Gateway hosts only individually audited MCP servers; no bulk enabling of the reference server collection.

### Research and browser lane

- Search/crawl providers (for example Firecrawl, Exa, Tavily, Consensus) produce sourced evidence artifacts.
- One browser automation adapter (browser-use preferred candidate, Chrome MCP or Nanobrowser alternatives) handles interactive public-site workflows.
- UI-TARS is reserved for tasks that genuinely require visual desktop interaction.
- All findings flow to a shared evidence schema: source URL, retrieval time, source type, quote/excerpt, claim, confidence, corroboration and limitations.
- Research agents can ask coding/data agents to structure or verify results; analysts can challenge provenance. No source gets to silently overwrite another.

### Build and QA lane

- Claude Code/other coding agents receive the same task brief and separate worktrees.
- Claude Code Security Review, local static checks and independent reviewer agents examine proposed patches.
- E2B or an equivalent isolated sandbox executes untrusted builds/tests where needed; it is a sandbox service, not a persistent VPS.
- drawDB may supply schema diagrams; database migrations are generated and validated by the code lane.
- Puck/tweakcn produce UI artifacts; visual QA checks the resulting implementation.
- VHS records sanitized demos after the build passes.

### Creative/media lane

- InvokeAI is the initial candidate for self-hosted image tasks; Stable Diffusion WebUI is an alternative.
- Krita AI Diffusion remains a desktop creative tool.
- NarratoAI can be evaluated as an end-to-end video pipeline; SadTalker and Video Subtitle Remover are specialized downstream workers, not always-on services.
- Remotion/Motion Canvas/Effectory's existing motion workspace should be compared before adopting NarratoAI; choose one orchestrator per media job.
- React Email, Satori and Dub belong at the final publish/distribution boundary, not inside the model reasoning loop.
- Media assets use job IDs, immutable inputs/outputs, license/consent metadata and GPU/storage budgets.

### Memory and observability lane

- Letta is a candidate long-term memory service; compare with Effectory task store and avoid storing duplicate raw histories.
- Langfuse is the preferred observability candidate for traces, model calls, latency, failures and spend, subject to privacy/redaction and retention review.
- Screenpipe is not the memory default; its continuous screen/audio capture risk is disproportionate without explicit opt-in.
- Task memory stores decisions, summaries, artifact references and source metadata—not credentials, cookies, full screen recordings or unrelated personal data.

## 5. Concurrency matrix

| Work type | Parallel? | Required coordination |
|---|---|---|
| Independent research questions | Yes | Shared brief; separate evidence records; deduplicate after collection. |
| Independent model proposals | Yes | Same sealed task brief; no access to peer proposals until generation closes. |
| Peer review of sealed proposals | Yes | Reviewer assignment matrix; avoid self-review; preserve dissent. |
| Independent code modules | Yes, with isolation | Separate branches/worktrees; shared API contracts; integration gate. |
| Same file / same branch edits | No by default | Single writer or explicit lock; serialize patches. |
| Database schema changes | Design can parallelize; migrations serialize | One migration sequence; compatibility check and rollback plan. |
| Browser sessions | Yes only with separate profiles | Per-task browser context; domain allowlists; rate limits; avoid shared logged-in state. |
| Same external account mutations | No by default | Serialize and require approval for consequential writes. |
| GPU image/video jobs | Bounded parallel | Queue by VRAM estimate, disk quota and provider rate limit. |
| CI tests and static scans | Yes | Immutable commit SHA; collect all reports before merge decision. |
| Release/deploy | No | One release controller; explicit environment, rollback and health check. |

## 6. Normalized interfaces and shared artifacts

Every adapter must implement a common descriptor and only the methods it truly supports:

- `describeCapabilities()`
- `checkAvailability()`
- `estimateUsage(task)`
- `generate(taskBrief, context)`
- `review(artifact, reviewBrief)`
- `improve(artifact, feedback)`
- `invokeTool(input)`
- `reportUsage()`

Each operation returns explicit status, output, provenance, usage estimate/report, errors and policy decisions. Unsupported operations return `unsupported`; they must never fabricate success.

Shared artifact envelope:
- task ID, subtask ID, artifact ID, version and parent version;
- producer adapter ID and exact model/tool version when available;
- artifact type, immutable storage reference, checksum and creation time;
- source citations and retrieval timestamps;
- validation suite, result and evidence references;
- cost/quota usage and data classification;
- reviewer IDs, feedback and revision lineage.

## 7. Selection, quality and decision rules

1. Match the subtask's required capabilities and risk class.
2. Exclude catalog-only, unconfigured, disabled, unavailable, unsupported, unauthorized or cost-blocked integrations.
3. Prefer diverse providers for independent proposals only when this improves evidence or reduces correlated failure.
4. For a tool workflow, route to the one primary tool per capability unless an independent cross-check is justified.
5. Run deterministic validators before model voting or preference scoring.
6. Require a second independent review for high-impact code, security, financial, identity or public-publishing decisions.
7. Meta returns a recommended artifact, alternatives, evidence, unresolved disagreement and exact validation status.
8. Never turn self-reported capability, a README, a successful import or a catalog record into verified runtime status.

## 8. Security, privacy and spending controls

- Zero-cost remains the default. Unknown pricing or quota is blocked until verified; no paid fallback and no quota evasion.
- Credentials remain in a secret manager and are injected only into the adapter that needs them.
- Use short-lived, task-scoped credentials where supported.
- Treat webpages, repositories, skill files, notebooks, MCP responses and agent outputs as untrusted input.
- Scan skills and MCP server packages before installation; pin commits/releases and record licenses.
- Sandbox code execution and browser sessions; block local-network and metadata endpoints unless a reviewed use case requires them.
- Screen/audio capture is disabled by default.
- Finance integrations are read-only/paper-trading until separately authorized; live orders and money movement remain approval-gated.
- Public posting, email sending, purchases, account changes, GitHub merges and production deploys pass through the Policy Broker.
- Record every dispatch, skip reason, permission grant, artifact, validation, cost and Meta decision.

## 9. Adoption sequence

### Stage 0 — foundation (current work)
- Publish this matrix and machine-readable catalog.
- Keep catalog and executable registry states separate.
- Validate task graph, artifact envelope, scheduler locks, peer review and audit trail in local tests.

### Stage 1 — minimal live multi-model pilot
- Use already authorized model adapters only; do not infer availability from labels.
- Evaluate Claude Agent SDK TypeScript versus direct Anthropic adapter; add PAL MCP only if cross-provider consultation is proven necessary.
- Run two independent proposals, peer review, one cross-improvement round and deterministic validation.
- Enforce zero-cost and no-external-write defaults.

### Stage 2 — tools and sandbox
- Select one browser adapter after comparative proof of concept.
- Add E2B or equivalent only after account, pricing and data region are approved.
- Add Langfuse and/or Letta only after retention and redaction design.

### Stage 3 — product studios
- Add Puck/drawDB/tweakcn when UI/database workflows need them.
- Add one image backend and one video pipeline after compute, storage and license checks.
- Add distribution tools only when a real outbound workflow exists.

### Stage 4 — production readiness
- Durable database/queue, secrets manager, health checks, observability, backups, rate limits, disaster recovery and deployment rollback.
- CI gates and protected main branch.
- Canary/staging deployment before production.
- Verify every integration end-to-end before marking it operational.

## 10. Current state and non-claims

- This matrix is an architecture and compatibility assessment, not an installation manifest.
- The existing Effectory code already has a universal registry, provider-neutral adapter contract, task orchestration, independent generation/review/improvement phases, capability attestation boundaries, cost policy and task event persistence. The matrix maps external candidates onto those boundaries.
- Existing code/CI must be re-run against the exact merge candidate before any production release.
- No VPS, GPU worker, E2B account, browser profile, Letta instance or Langfuse instance is provisioned by this document.
- No Anthropic, Google, OpenAI, xAI or DeepSeek credentials are added by this document.
- The 100 Data Intelligence catalogue and OSINT resources remain catalog-only unless a dedicated reviewed adapter exists.
- Deployment is a separate environment operation; merging documentation does not deploy a running service.
