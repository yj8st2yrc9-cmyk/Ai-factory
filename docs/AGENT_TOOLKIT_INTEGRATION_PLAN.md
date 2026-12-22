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
