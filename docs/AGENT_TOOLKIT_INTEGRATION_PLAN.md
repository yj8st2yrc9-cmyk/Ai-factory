# Agent Toolkit Integration Plan

Last reviewed: 2026-12-22
Status: architecture selection; no external tools installed or credentials configured by this document.

## Goal

Integrate the useful parts of the owner-supplied 20-repository toolkit plus the PLAN/RESEARCH/BUILD/REMEMBER/DELEGATE/CHECK stack into Effectory/MAHI. Avoid installing overlapping tools before a persistent host and secure execution boundary exist.

## Recommended core stack

| Capability | Preferred candidate | Role | Decision |
|---|---|---|---|
| Model coordination | PAL MCP | Let a coding agent consult/delegate to other model providers | Evaluate first; verify exact provider support, tool schemas, auth and current maintenance |
| Parallel coding | Claude Squad | Isolated concurrent coding sessions/worktrees | Optional; compare with existing Git worktree-based agent orchestration before adoption |
| Agent loop | Claude Agent SDK | Anthropic agent loop and tool execution | Optional provider adapter, not the universal orchestrator |
| Sandboxed execution | E2B | Ephemeral isolated Linux execution for agent code | Strong candidate for untrusted builds; cloud service/account and pricing need owner approval |
| Browser research | browser-use | Browser automation and website research | Preferred browser adapter candidate; enforce URL allowlists, isolated profiles and action approvals |
| Durable memory | Letta | Persistent agent memory service | Evaluate against existing Effectory task store; avoid duplicate memory layers |
| Tracing / evaluation | Langfuse | Trace runs, tool calls, latency, cost and failures | Strong observability candidate; configure redaction and retention |
| Computer use | UI-TARS Desktop OR approved Chrome MCP | Visual desktop/browser control | Not both initially; isolate sessions and require confirmation for consequential actions |
| Coding environment switcher | CC Switch | Local desktop management of coding CLIs | Developer convenience, not server-side agent orchestration |
| Browser extension agent | Nanobrowser | Browser-side website workflows | Alternative to browser-use/Chrome MCP; do not run all three initially |

## Design and development tools

- drawDB: optional visual database schema design and SQL export.
- Puck: preferred candidate if Effectory needs embedded React drag-and-drop page editing.
- tweakcn: design-token/theme exploration for shadcn/ui.
- VHS: repeatable terminal demo capture for documentation.
- React Email: reusable React-based transactional email templates.
- Satori: JSX/CSS-to-SVG social/Open Graph graphics.
- Dub: branded short links and redirect analytics; only if a link-management product is needed.

## Image and video tools

- InvokeAI: preferred first self-hosted visual workflow candidate, subject to GPU/VRAM, disk, model-license and deployment checks.
- Stable Diffusion WebUI: alternative image UI; do not install alongside InvokeAI initially.
- Krita AI Diffusion: desktop creative workflow for a human artist; not a headless server dependency.
- NarratoAI: evaluate as a video pipeline candidate after checking dependencies, license, model/API costs and maintenance.
- SadTalker: optional talking-head generation; evaluate consent, likeness rights and GPU requirements.
- Video Subtitle Remover: optional specialized post-production tool; validate quality, license and compute requirements before use.

These media workloads are GPU- and storage-intensive. A small free VPS is not sufficient for reliable local image/video inference. Start with hosted APIs or a separate GPU provider only after cost and data handling are approved.

## Operating pipeline

1. PLAN: intake -> scope -> acceptance criteria -> dependency graph.
2. RESEARCH: approved search/browser adapters -> source provenance -> evidence summary.
3. BUILD: isolated worktree or E2B sandbox -> coding agent -> artifact collection.
4. REMEMBER: durable project decisions and task state; do not store secrets or unnecessary screen/audio recordings.
5. DELEGATE: role-specific researcher, architect, coder and reviewer agents with bounded permissions.
6. CHECK: typecheck, lint, tests, security scan, cost/latency traces and human acceptance.
7. SHIP: prepare release notes and artifacts; require explicit owner approval for merge to main, public deployment, paid spend or external side effects.

## Security and privacy constraints

- Screenpipe captures screen/audio activity and can expose credentials, private messages and personal information. Exclude from default stack; only consider opt-in local capture with explicit consent, retention limits, redaction and encryption.
- Browser/computer agents operate with real account authority. Use isolated clean profiles, URL/domain allowlists, minimal permissions and explicit approvals for purchases, account changes, publishing or destructive actions.
- Never commit API keys, OAuth tokens, SSH keys, cookies or .env files. Use secret managers.
- Treat web pages, files, model output and tool results as untrusted input. Defend against prompt injection and cross-agent instruction contamination.
- Use separate Git worktrees/branches and mandatory tests/review before combining agent changes.
- Keep provider spend limits, sandbox lifetime limits, concurrency limits and emergency stop switches.

## Important claims and compatibility checks

- Social-post model labels such as "GPT-6.3 Astra" and "Claude Fable 5.2" are not treated as verified official API model identifiers. Verify exact model IDs and provider documentation before configuration.
- Claude Agent SDK is an Anthropic agent SDK; it does not by itself provide universal multi-provider orchestration.
- CC Switch is a desktop configuration utility, not a headless cloud control plane.
- E2B provides isolated cloud sandboxes, not a persistent VPS replacement.
- Browser-use, Chrome MCP and Nanobrowser overlap; choose one primary browser adapter after a proof of concept.
- InvokeAI, Stable Diffusion WebUI and Krita AI Diffusion overlap in image generation but serve different workflow contexts; do not install all as server services.
- Repository names and descriptions from social posts are discovery leads, not proof of maintenance, safety, compatibility or licensing. Pin reviewed commits/releases and inspect licenses before adoption.

## Phased adoption

### Phase A — architecture and repo review
- Inspect Effectory runtime, existing registry, task store and agent execution code.
- Review candidate repositories, licenses, release activity, install requirements, security posture and model/provider support.
- Define adapter interfaces and a compatibility matrix.

### Phase B — core execution
- Build durable task lifecycle, agent roles, worktree isolation, permission broker and artifact handoff.
- Prototype PAL MCP (or an alternative) with one secondary model.
- Add E2B or another approved isolated execution provider.
- Add Langfuse tracing and a minimal durable memory adapter only after privacy/retention decisions.

### Phase C — browser and developer studio
- Integrate one browser adapter in a disposable profile.
- Add Puck/tweakcn/drawDB only where product requirements justify them.
- Build the code -> test -> review -> artifact workflow.

### Phase D — creative studio and ship
- Add image/video pipeline with explicit GPU/API budget and rights controls.
- Add React Email/Satori/Dub only when a real product workflow needs them.
- Release preparation is allowed; merge to main and public deployment remain separate approval gates.

## Current status

- Candidate toolkit and integration decisions documented.
- No VPS exists yet.
- No candidate repository has been cloned, installed, or connected to Effectory as part of this documentation task.
- No API keys or provider accounts were supplied.
- No deployment or main-branch change performed.


## Additional owner-supplied Anthropic / MCP repositories — 2026-12-22

The owner supplied a second collection described as “7 free repos from the team behind Claude”. Preserve the list as a research backlog; descriptions below reflect the owner's supplied summary and are not independently verified compatibility or maintenance claims.

| Repository | Owner-supplied purpose | Integration assessment |
|---|---|---|
| `anthropics/claude-code` | Official Claude Code repository, including plugins and examples | Inspect official plugin/example structure; use only selected, reviewed components. Claude Code is a coding agent/product, not a universal model router. |
| `anthropics/claude-agent-sdk-python` | Python SDK using the Claude Code agent harness | Candidate Python agent-runtime adapter; Anthropic-specific. |
| `anthropics/claude-agent-sdk-typescript` | TypeScript/Node version of the agent SDK | Candidate native Node/TypeScript adapter; compare against current Effectory runtime and SDK support before choosing. |
| `anthropics/claude-code-action` | GitHub Action that can respond to Claude mentions in PRs/issues | Optional repository workflow; requires narrow GitHub permissions, branch protections, review gates and explicit activation. |
| `anthropics/claude-code-security-review` | GitHub Action for PR security review | Candidate supplementary PR security reviewer; not a replacement for local tests, SAST/dependency scanning or human review. |
| `anthropics/claude-cookbooks` | Runnable notebooks/examples for tool use, agents, RAG and evaluation | Reference/tutorial corpus; selectively adapt examples, inspect licenses/dependencies and avoid copying secrets or notebook outputs. |
| `modelcontextprotocol/servers` | Reference MCP servers such as files, git, fetch and memory | Candidate MCP server implementations/reference patterns; audit each server and tool permission independently. |

### Relationship to the existing toolkit

- Add these seven entries to the existing 20-tool / five-category catalog as a separate **Anthropic & MCP foundation** collection, not as seven more agents.
- The Claude Agent SDK Python and TypeScript repositories are alternative language implementations of an Anthropic agent harness; do not assume both are needed. Given Effectory's Node.js >=22 core, evaluate TypeScript first, while keeping Python workers isolated and justified by a concrete need.
- Claude Code Action and Claude Code Security Review are GitHub Actions integrations. They are not always-on Meta Brain services; keep disabled until repository permissions, billing/quota, workflow scope and branch protections are reviewed.
- MCP reference servers are building blocks, not automatically trusted services. Enable only the specific server/tool required, with read-only defaults, filesystem/repository allowlists and explicit write approvals.
- Claude Cookbooks are learning/reference material, not production dependencies.
- No repository is installed, cloned, activated, or connected by this note. Verify canonical repo URL, current maintenance, license, release/version, security advisories, API/model requirements and pricing before adoption.

### Updated adoption sequence

1. Review official Claude Code repository and its plugins/examples for reusable patterns.
2. Compare Claude Agent SDK TypeScript with the existing Effectory agent runtime; prototype one bounded adapter only if it adds value.
3. Review MCP reference servers and implement only least-privilege, allowlisted servers.
4. Evaluate Claude Code Security Review as a non-blocking PR reviewer in a test branch.
5. Consider Claude Code Action only after its write permissions and human approval model are constrained.
6. Use Cookbooks to inform tool-use, RAG and evaluation design; do not bulk-import notebooks.
7. Keep Python SDK as an alternative for specialist Python workers, not a second default runtime.



## Universal compatibility and symbiosis matrix — 2026-12-22

- Full 27-component compatibility assessment: `docs/UNIVERSAL_TOOL_COMPATIBILITY_MATRIX.md`.
- Machine-readable catalog and workflow topology: `integrations/tool-compatibility-matrix.json`.
- The matrix includes the original 20-tool set and seven Anthropic/MCP repositories, and maps each to the Effectory Meta Brain, Universal Registry, Agent Gateway, Policy Broker, Scheduler, artifact store, peer review, validation and audit layers.
- Collaboration is dependency-aware and parallel where safe: independent proposals/research/reviews/isolated modules can run concurrently; writes to the same file, branch, database migration, browser profile or external account are serialized or locked.
- Workflow: PLAN -> PREFLIGHT -> PARALLEL_GENERATE -> SEAL_ARTIFACTS -> PEER_REVIEW -> CROSS_IMPROVE -> VALIDATE -> META_DECIDE -> REMEMBER -> SHIP_GATE.
- Recommended first Anthropic runtime evaluation: Claude Agent SDK TypeScript. Python SDK is a specialist sidecar only if justified. PAL MCP remains optional and must not become a second orchestrator.
- Choose one browser automation primary after a proof of concept; browser-use, Chrome MCP and Nanobrowser overlap. UI-TARS is reserved for visual desktop tasks.
- InvokeAI is the preferred first self-hosted image candidate; Stable Diffusion WebUI is an alternative. Compare NarratoAI against existing Remotion/Motion Canvas before introducing a second video orchestrator.
- Letta and Langfuse are optional candidates outside the 27 owner-supplied repositories. Screenpipe remains disabled by default due screen/audio capture risk.
- No new third-party repositories were installed or connected by this matrix. Catalog state is not runtime state. No provider credentials, GPU worker, VPS, E2B, Letta or Langfuse service was provisioned.
