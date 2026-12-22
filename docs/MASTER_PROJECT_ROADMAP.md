# Effectory / MAHI — Master Project Roadmap

Last updated: 2026-12-22
Owner operating model: owner supplies ideas, references and decisions; AI assistant architects, implements, integrates and verifies within explicitly authorized repository/provider scopes. Effectory gradually automates repeatable work only after permissions, tests and observability exist.

## Product vision

Effectory/MAHI is the coordinating platform and "meta brain" for a family of specialized workspaces. It should turn an idea into a scoped plan, select approved skills/tools/agents, delegate bounded tasks, collect artifacts, run checks, request human approval at risk boundaries and report verified outcomes. It is not merely a chatbot directory.

## Workstreams

### 0. Core platform and Meta Brain — P0
- Task intake, decomposition, planning, delegation, dependency tracking and durable task state.
- Agent/skill/provider registry with capability metadata, provenance, versions, health and lifecycle status.
- Permission broker: least privilege, per-operation grants, cost policy, approval gates, audit trail and revocation.
- Execution adapters for local/remote workers; bounded retries, timeouts, concurrency and cancellation.
- Artifact handoff, code review, automated tests, quality gates and human acceptance.
- Clear separation of discovered, catalogued, implemented, configured, authorized, tested and runtime-available states.

### 1. Infrastructure and DevOps — P0
- Select and validate persistent compute; evaluate free-for-dev providers without assuming free tiers are durable or cost-free.
- Container packaging, reproducible Node.js 22 build, secrets handling, persistent database/volume, object storage, backups, monitoring and restore tests.
- No production deploy, public exposure, paid provisioning or account creation without explicit authorization.
- GitHub development remains on the explicitly authorized feature branch until a separate main-merge/deploy approval.

### 2. OSINT & Research Intelligence — P1
- Passive, lawful public-source discovery with scope/case controls and authorized-domain allowlists.
- Source capture, timestamps, hashes, citations, normalization, deduplication, source-independence analysis, corroboration and uncertainty.
- Firecrawl adapter is the existing narrow connector scaffold; Exa, Tavily and other research providers require separate reviewed adapters and grants.
- Analyst review, evidence graph, timeline and report export. No identity attribution from a matching handle/domain/image/wallet alone; no unauthorized access, illicit markets or indiscriminate personal-data collection.

### 3. Wall Street / AI Stock Manager / Business Intelligence — P1
- Dedicated financial intelligence workspace: market/news research, watchlists, catalyst and risk analysis, portfolio tracking, scenario modelling, performance attribution and daily reports.
- Preserve the owner's existing direction: Trading 212 context; intended contribution €200/month when employed; estimated salary €1,000–1,500/month; expenses €300–500/month; no emergency fund currently; very high risk tolerance; target €100,000+ realized and withdrawable profit.
- Initial operating plan must prioritize an emergency reserve and paper/simulated trading; do not infer broker API access or automate live orders.
- Any future live trading, transfers, paid data, broker connection or order placement requires explicit separate authorization, clear limits, auditability and human confirmation. Report risk and uncertainty; never promise returns.
- Wall Street is a business/intelligence unit as well as a personal investing workspace: opportunity research, unit economics, growth experiments and financial dashboards may be added with distinct data boundaries.

### 4. AI Developer Studio — P1
- Turn natural-language ideas into requirements, architecture, code, UI, tests, documentation and release artifacts.
- Multi-agent roles: product planner, architect, frontend, backend, database, test/QA, security reviewer, documentation and release manager.
- Connect GitHub repositories only after owner authorizes exact repository, branch and allowed operations.
- Integrate Google's Nano Banana image-generation workflow and Gemini models as optional, explicitly configured creative/development providers; track model version, prompt provenance, output rights, cost and quality.
- Build reproducible project templates and skill packs; generated assets and code must pass validation before acceptance.

### 5. Antigravity / Google AI Engineering Environment — P1
- Treat Google Antigravity as a candidate development environment/workflow to research and integrate, not an already-installed runtime.
- Evaluate how Antigravity, Gemini and the AI Developer Studio can exchange tasks, code changes, test results and artifacts.
- Build a controlled adapter/bridge only after current official capabilities, APIs, licensing, authentication and automation permissions are verified.
- Keep local/IDE execution, cloud agents and Effectory orchestration separated by explicit trust boundaries.

### 6. 3D, Game Studio and Streetize World — P2
- Creative pipeline for concept art, UI, 3D assets, environments, animations and interactive prototypes.
- Explore Three.js and browser-based 3D; use Nano Banana/Gemini for concept and asset workflows where suitable.
- Long-term Streetize World concept: real fashion purchases linked to virtual representations, social/life simulation and optional game modes. Keep this separate from Effectory's core platform and stage it after infrastructure and developer workflows are reliable.
- Asset provenance, licensing, performance budgets and mobile/tablet compatibility are required.

### 7. Data Intelligence & Analytics — P2
- Use the owner's 100-tool catalogue for selection, not indiscriminate installation.
- Choose fit-for-purpose tools for ingestion, warehouse/database, transformation, BI, visualization, ML and data quality.
- Keep analytics data separate by project and apply purpose limitation, access controls, retention and cost checks.

### 8. Automation, Memory and Operations — P1
- Durable project memory, decision log, task history, reminders/schedules and status reports.
- Automations may run only with explicit schedule, data-source and action permissions.
- Every automation must have an owner, purpose, trigger, scope, failure policy, audit trail, stop switch and cost ceiling.

## Delivery sequence

1. Stabilize and verify current branch: typecheck, build, tests, dependency and security review.
2. Implement core task persistence and Meta Brain lifecycle/permission model.
3. Build infrastructure packaging and a reproducible self-hosted installation path; choose a provider only after owner supplies/creates access.
4. Complete OSINT evidence persistence and one narrowly scoped, reviewed passive-source adapter.
5. Build Developer Studio task-to-code pipeline and QA gate; add Antigravity/Gemini/Nano Banana integrations as separately verified adapters.
6. Build Wall Street read-only research, paper portfolio and reporting workflow; live broker actions remain off.
7. Add analytics and 3D/Game Studio as independent modules.
8. Enable autonomy gradually: read-only -> draft artifacts -> sandboxed execution -> approved external actions. Never skip approval boundaries.

## Operating contract

- Owner: ideas, priorities, source links/repositories, provider account creation and explicit approvals at external-risk boundaries.
- Assistant: research, architecture, code, integration, tests, documentation, debugging and honest status reporting.
- Ask the owner only for information or access that cannot be obtained safely from public docs or the authorized repository.
- Never ask for passwords, private SSH keys, API secrets or recovery codes in chat or commit them to GitHub. Use provider secret managers or secure connection flows.
- Never claim an installation, integration, test, upload, provisioning or deployment succeeded without observable evidence.
- No silent spend, no unapproved live financial trades, no public deployment, no main-branch change without explicit approval.
