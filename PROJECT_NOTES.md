# Project notes — skills and specialist capabilities

## Proposed direction: Skill Registry + 3D & Game Studio

The following resources were identified as candidates by the project owner. They are **discovery leads**, not approved dependencies or active integrations.

### Agent skills
- antigravity-awesome-skills — broad agent-skill collection, reportedly including Three.js and game-development workflows.
- Google Skills — candidate official skills for Google products.
- Antigravity Kit — candidate rules, agents and workflows for Antigravity.
- Gemini Skills — candidate skills for Gemini API development.

### 3D and game development
- Three.js — browser-based interactive 3D.
- Three.js Game Skills — candidate gameplay, UI and QA workflows.
- Image Blaster — candidate image-to-3D environment workflow.
- Model Viewer — candidate interactive 3D model and AR viewer.

### Image and concept workflows
- Nano Banana Pro Prompts — prompt collection; verify source, license and actual availability.
- Nano Banana Skills — candidate image workflows and Three.js scene workflows.

### Suggested pipeline
1. Discover the canonical repository or official product page for each resource.
2. Review provenance, license, dependencies, maintenance, security and required permissions.
3. Register it as discovered/reviewed; do not install or execute automatically.
4. Match an approved skill to a task and a compatible, explicitly enabled provider/tool.
5. Run in a sandbox with least privilege; require approval for network, filesystem, secrets or paid operations.
6. Have a separate reviewer validate output and record evidence before Meta Brain accepts it.

### Architecture rules
- A **skill** is task guidance/instructions; a **tool** performs an operation; an **agent** is the model/worker that reasons and executes.
- A collection claiming thousands of skills does not provide thousands of agents or live model connections.
- No repository URLs were supplied with the original list. Do not guess URLs or install packages until canonical sources are verified.
- Keep the zero-cost policy: no paid fallback. Unknown pricing or quota means unavailable until verified.
- Muse remains a reserved adapter slot unless a real adapter is implemented and explicitly allowlisted.
- For Streetize, the future 3D & Game Studio may support interactive scenes and game prototypes, but this note does not authorize external integrations or spending.

## Integration status
All items above are proposals awaiting source verification. No skill or provider is considered installed, connected, enabled or operational merely because it appears in this note.


## MAHI operating annotations — 2026-12-22

### Owner-supplied x.ai/bot reference list (preserve verbatim)
These are reference identifiers supplied by the project owner. They are intentionally truncated with an ellipsis in the source; **never guess, reconstruct or silently expand the missing characters**. A listed URL is a resource pointer, not evidence that an agent is connected, authorized, available or operational.

01 → `x.ai/bot/0FyvpmpHz1…`
02 → `x.ai/bot/KaC99w7qlJ…`
03 → `x.ai/bot/KWedv5AFwi…`
04 → `x.ai/bot/3Wod4pPE0J…`
05 → `x.ai/bot/xwzDwQIkd1…`
06 → `x.ai/bot/p7Gh6HIrfv…`
07 → `x.ai/bot/9BHgJqRj-s…`
08 → `x.ai/bot/oSFyeVJpYG…`
09 → `x.ai/bot/p5r-JzMfgQ…`
10 → `x.ai/bot/TqyhVfSrAY…`
11 → `x.ai/bot/6AFGQZ1mUV…`
12 → `x.ai/bot/XVhPCRTLUK…`
13 → `x.ai/bot/oQxAmMC8N8…`
14 → `x.ai/bot/5GY-7wfKuC…`
15 → `x.ai/bot/lBt_fVZ7Zx…`
16 → `x.ai/bot/wR0ON_PmKr…`
17 → `x.ai/bot/BrjELcmSwa…`
18 → `x.ai/bot/jw-g2H0t8d…`
19 → `x.ai/bot/vAgUsbH4SH…`
20 → `x.ai/bot/VIa-xsiXV8…`
21 → `x.ai/bot/yWNpPkY-kB…`
22 → `x.ai/bot/_jOdbfkB16…`
23 → `x.ai/bot/JEpich3S4D…`
24 → `x.ai/bot/E-LnNIji18…`
25 → `x.ai/bot/DhDewLY_T5…`
26 → `x.ai/bot/rp0gErUTW6…`
27 → `x.ai/bot/ddv4iJmX4W…`
28 → `x.ai/bot/0B0w0D_DAD…`
29 → `x.ai/bot/6HY4hyODkW…`
30 → `x.ai/bot/xCbIMy1qiu…`

**Registration rule:** resolve each canonical destination only from the owner's complete original URL or a verified, owner-authorized source. Then record identity, owner/creator, purpose, capabilities, data handling, pricing/quota, permissions and verification date. Do not scrape private data, bypass access controls or infer capabilities from names. Until verified and explicitly allowlisted, keep each entry as a non-executable resource.

### MAHI OSINT Brain — operating scope
- **Surface Web:** public search engines, official sites, public registries, news, public technical documentation and other openly accessible sources.
- **Deep Web:** non-indexed but legitimately accessible sources only where the operator has lawful access and authorization (for example, their own accounts, subscriptions or internal systems).
- **Dark Web:** defensive research and threat-intelligence observation limited to lawful, publicly accessible material or explicitly authorized research environments. No purchasing, solicitation, credential use, intrusion, malware deployment, doxxing, harassment or facilitation of illegal activity.
- Keep source URL, retrieval time, source type, collection method, confidence, corroboration and uncertainty attached to findings. Separate observed facts, source claims, analysis and hypotheses.
- Never treat a URL, screenshot, search snippet or single anonymous claim as proof. Cross-check important claims with independent sources.
- Minimize personal data; do not identify private individuals or compile sensitive dossiers. Do not store credentials, access tokens or illicitly obtained datasets.
- OSINT tools and repositories are resources until individually reviewed. Require license/security review, least privilege and an explicit authorized scope before execution.

### External repository compatibility annotation
The 11 external repositories requested for review are tracked in `integrations/external-tools.json` and `docs/EXTERNAL_TOOL_INTEGRATIONS.md`. This is a **catalog-only** record: zero repositories were cloned into the application, zero vendor runtimes were installed, and no external execution is enabled. Keep Python, CUDA, GPU drivers, security scanners, trading services and penetration-testing labs outside the Node.js core unless a separately reviewed adapter/worker is approved. Vibe-Trading remains paper-trading/read-only; security testing is limited to owned or explicitly authorized targets.

### Verification checkpoint
- CI run 50971658740 for commit `3e17439a39e9df0a5d8ea001fd219a8e7763f5e3`: completed successfully.
- Work remains on `feature/universal-collaboration-architecture`; do not modify `main`, merge or deploy without separate explicit approval.
- A note or catalog entry never proves a provider/agent is connected or has executed.


### MAHI 87 — dynamic operation authorization hardening
- Dynamic adapters must not authorize themselves by placing operations in their descriptor.
- Their grants are sourced from the operator-controlled `EFFECTORY_OPERATION_GRANTS` environment policy using `agent-id:generate,review;other-id:invoke_tool` syntax. Missing entries grant no operations.
- Built-in provider grants remain explicit in source code. This is an application-level operator policy, not provider identity verification.
- Regression coverage rejects a dynamic adapter that self-declares `generate` without an operator grant.
- Keep the capability-attestation workflow (MB-12) separate: operation authorization does not prove capability quality.


### MB-12 — capability attestation boundary
- Capability declarations remain claims supplied by adapters; they are not verified capabilities.
- The attestation store accepts only source-approved local contract-test identifiers for each capability. Provider self-reports, arbitrary test IDs and unknown capabilities are rejected.
- Passing local contract tests create time-bounded system attestations. Failed tests invalidate current evidence; explicit operator revocation is recorded in an audit log.
- This verifies a bounded local adapter contract only. It does not prove provider identity, model quality, factual reliability, or external service availability.
- No external provider calls, paid APIs, credentials or quota are used by the tests.


### MB-12 hardening — trusted evidence boundary
- Removed caller-supplied pass/fail outcomes and evidence references from the attestation API.
- Attestations are created only after an allowlisted, source-controlled local contract runner executes and returns a non-empty evidence reference.
- A failed runner revokes current evidence and records a failure event. No external provider calls or paid quota are permitted in production contract runners.
- Registry listings source verified capabilities from the attestation store. The production store currently has no approved runners, so it correctly reports no verified capabilities.
- This remains local adapter-contract evidence, not proof of provider identity, model quality, or external runtime health.

## ChatGPT plugin and connector inventory for Meta Brain — 2026-12-22

### Inventory boundary
This is the set of integration namespaces exposed to the current ChatGPT session at the time of recording. It is **not proof that every item is an account-installed plugin**, nor that Effectory has connected, authenticated, enabled or tested it. ChatGPT's connected tools and Effectory runtime adapters are separate systems. Treat each entry below as `discovered_in_chatgpt` / `catalog_only` until an explicit adapter, permission policy and local contract test exist.

### External integration namespaces exposed in this session
- AI research, search and data: `Consensus`, `Data`, `Exa`, `Firecrawl`, `Tavily`, `TinyFish`.
- Model, agent and content services: `Destiny_AI_Astrology`, `Engram`, `HeyGen`, `Higgsfield`, `Magnific`, `vidIQ`.
- Developer platforms and infrastructure: `AWS_Core`, `AppDeploy`, `Base44`, `Figma`, `GitHub`, `Hatchable`, `Lovable`, `Render`, `Replit`, `Supabase`, `Vercel`.
- Business, commerce and travel: `Booking_com`, `Kleinanzeigen`, `LinkedIn`, `Shop`, `Skyscanner`, `Trip_com`, `Wikiloc`, `Zoom_Revenue_Accelerator`.
- Security and privacy: `Daybreak_Defense_Factory`, `Malwarebytes`, `PrivacyHawk`.
- Workflow automation: `Automations`.

### ChatGPT-native utility namespaces (not external provider adapters)
- `Browser`, `Plugin_Management`, `files`, `skills`, `user_settings`.

### Meta Brain integration policy
1. Import this inventory as a discovery catalog only; do not copy credentials, OAuth tokens, account IDs or private user data into the repository.
2. For each connector, record canonical name, exposed tool namespace, supported actions, read/write side effects, permission requirements, pricing/quota evidence, availability timestamp and source.
3. Keep separate states: `discovered_in_chatgpt`, `adapter_registered`, `operator_authorized`, `contract_verified`, `runtime_available`. Never collapse them into one generic connected/verified flag.
4. A namespace or ChatGPT connection does not authorize Effectory to reuse its credentials or call its APIs. Build an adapter only through a supported API/MCP route with explicit operator configuration and least privilege.
5. Default to read-only and zero-cost. Writes, external messages, purchases, deployments, financial orders, security scans and access to sensitive data require task-specific authorization and policy checks.
6. Contract tests must be local and deterministic; do not spend provider quota or contact live services. A passing contract proves only the tested adapter contract, not provider identity or service quality.
7. Unknown permission, pricing, quota, API support or account status means unavailable for autonomous execution. No silent paid fallback.
8. Keep ChatGPT-native utility namespaces separate from external provider connectors; do not create fake external adapters for files, skills, browser or settings.

### Initial routing suggestions (not enabled)
- Research/crawl: Firecrawl, Exa, Tavily, Consensus, TinyFish.
- Code/repository operations: GitHub; infrastructure-specific adapters only after explicit authorization.
- Data analysis: Data.
- Design/media: Figma, Magnific, Higgsfield, HeyGen, vidIQ.
- Sales/business workflows: LinkedIn, Zoom Revenue Accelerator.
- Travel/commerce: Booking.com, Trip.com, Skyscanner, Shop, Wikiloc, Kleinanzeigen.
- Security/privacy: Daybreak Defense Factory, Malwarebytes, PrivacyHawk; scope must be explicitly authorized.
- Automation/memory: Automations and Engram; require explicit data and schedule permissions.

**Current status:** catalog recorded; no claim that these integrations have been installed into Effectory, connected to its runtime, granted permissions, or passed contract verification.


### Firecrawl connector scaffold — 2026-12-22

- Official Firecrawl v2 docs verified through Firecrawl itself: API base `https://api.firecrawl.dev`; Bearer authentication; `/v2/search` and `/v2/scrape` support limited keyless access. See https://docs.firecrawl.dev/api-reference/v2-introduction and https://docs.firecrawl.dev/authentication.
- Added `src/connectors/firecrawl.ts` with a provider-neutral, read-only `tool_provider` adapter. It supports only Search and Scrape; no crawl, browser interaction, write, purchase or deployment actions.
- Adapter construction, registry registration and contract tests do not contact Firecrawl. A live call is possible only through `invoke_tool` after registry policy permits it.
- Configuration: `FIRECRAWL_API_KEY` for authenticated use, or `FIRECRAWL_KEYLESS_ENABLED=true` to explicitly opt into the provider's limited keyless Search/Scrape endpoints. Keyless mode omits the Authorization header entirely.
- Additional gates remain mandatory: `EFFECTORY_OPERATION_GRANTS=firecrawl:invoke_tool` and explicit cost-policy authorization. Do not add Firecrawl to the zero-cost allowlist unless the operator has independently established that the intended usage is within a genuinely no-charge allowance. No paid fallback.
- Input contract validates search query/limit and accepts only public HTTPS scrape URLs; rejects credentials, localhost, local domains and IP literals. Responses are capped at 1 MB; API keys are never included in output metadata.
- Local tests cover request normalization, URL restrictions, inert construction, auth header handling, response validation and keyless opt-in. No live provider request was made by tests.
- Status: adapter code registered in the universal registry; runtime remains unavailable unless configured, granted and cost-authorized. This is separate from the ChatGPT Firecrawl connector used by the assistant in this session.
- CI for the latest branch commits has not yet returned a run/status through the GitHub connector. Do not mark the adapter complete until typecheck, build and tests pass in CI.


### Meta Brain lifecycle projection — 2026-12-22

- Added `src/integration-lifecycle.ts` with a pure projection that keeps five dimensions separate: ChatGPT discovery/provenance, Effectory adapter registration, operator-granted operations, local contract evidence, and runtime availability.
- Added deterministic tests proving that discovery does not imply registration, runtime availability does not imply authorization, and grants/contract evidence are independent.
- Added `listMetaBrainIntegrationStates()` in `src/registry.ts` to project catalog entries against actual registry evidence. Unregistered integrations remain catalog-only; Firecrawl can appear adapter-registered while still unconfigured, unauthorized, unverified and runtime-unknown.
- This is a state/reporting boundary, not a new permission grant and not proof of provider identity or quality.


## Data Intelligence & OSINT expansion — 2026-12-22

The owner supplied the visual reference “100 Data & Analytics Tools Worth Exploring” and five design references. Source image supplied in this conversation: `IMG_0347(1).webp` (WebP, 151,754 bytes). Its 100-tool contents are transcribed in the catalog and docs. The GitHub text/catalog changes do not themselves upload the binary image; the original binary remains a separate asset-upload step.

### 100-tool landscape (catalog only)
- **data-analytics:** Google Analytics, Mixpanel, Amplitude, PostHog, Heap, Pendo, Matomo, Plausible, Fathom Analytics, Microsoft Clarity
- **business-intelligence:** Tableau, Power BI, Looker, Metabase, Apache Superset, Redash, Qlik Sense, Sigma Computing, Mode, ThoughtSpot
- **data-warehousing:** Snowflake, BigQuery, Amazon Redshift, Databricks, ClickHouse, MotherDuck, DuckDB, Firebolt, Teradata, Vertica
- **data-engineering:** Apache Airflow, Dagster, Prefect, dbt, Airbyte, Fivetran, Meltano, Estuary, Estuary Flow, Apache NiFi
- **data-processing:** Apache Spark, Apache Flink, Apache Kafka, Apache Beam, Polars, Pandas, Dask, Ray, Vaex, DuckDB
- **data-visualization:** Observable, Plotly, Grafana, Vega-Lite, Apache ECharts, D3.js, Chart.js, Datawrapper, Flourish, RAWGraphs
- **data-science-ml:** Jupyter, Google Colab, Kaggle, MLflow, Weights & Biases, Comet, H2O.ai, Dataiku, KNIME, Orange
- **web-data-research:** Oxylabs, Bright Data, Apify, Diffbot, Firecrawl, Exa, Tavily, SerpApi, ScrapingBee, DataForSEO
- **databases:** PostgreSQL, MySQL, MongoDB, Redis, Elasticsearch, OpenSearch, MariaDB, CockroachDB, Supabase, Neon
- **data-quality-governance:** Great Expectations, Soda, Monte Carlo, Elementary, OpenMetadata, DataHub, Atlan, Collibra, Informatica, Bigeye

### Design and interface research
- https://sceneai.art — AI prompt library
- https://land-book.com — landing-page inspiration
- https://60fps.design — UI animation references
- https://recent.design — web design gallery
- https://landdding.com — landing-page inspiration

### Integration rules
- These are discovery references, not 100 active connectors. The TypeScript registry exposes them as human-facing, read-only catalog descriptors only.
- Firecrawl remains the first existing web-data adapter in this repository; Exa and Tavily are research candidates, not connected services by virtue of this catalog.
- Prioritize a small number of adapters based on a concrete use case, source quality, legal access, pricing, quotas, maintenance, licensing, data handling and test coverage.
- No credentials, paid services, background crawlers, installs, API calls or external scans were enabled by this documentation/catalog update.
- Preserve source provenance, retrieval timestamps, hashes, uncertainty, source independence checks and human review. A matching username, correlated domain, wallet cluster or data point is not identity proof.

### Source image asset — Data Intelligence reference — 2026-12-22

- Owner supplied `IMG_0347(1).webp` (WebP, 151,754 bytes) showing the 100 Data & Analytics tools.
- Intended repository path: `docs/assets/data-analytics-tools-reference.webp`.
- The image's contents are transcribed in `docs/OSINT_ARCHITECTURE.md` and `integrations/external-tools.json`.
- **Binary upload status: pending.** Do not claim the image file is present in GitHub until a binary upload and branch-tree verification succeed.
- The five design references are recorded separately: sceneai.art, land-book.com, 60fps.design, recent.design and landdding.com.

## Infrastructure discovery and VPS/storage planning — 2026-12-22

- Owner supplied https://github.com/ripienaar/free-for-dev as the discovery source for free-tier compute, VPS-like environments, PaaS, object storage, databases, networking, monitoring and developer infrastructure.
- Important distinction: free-for-dev is a curated catalogue of SaaS/PaaS/IaaS free tiers, not a complete VPS list and not a self-hosted software catalogue. Free-tier eligibility, region, account verification, idle reclamation, quotas and overages must be checked against official provider terms.
- Initial candidates extracted for evaluation: Oracle Cloud Always Free (potential Ampere allocation 2 OCPUs/12 GB RAM and up to 200 GB block volume; ARM64 and idle-reclamation checks required); Google Compute Engine e2-micro (tiny, region-restricted); InstaBox (4 vCPU/8 GiB/20 GiB temporary sandbox, not persistent; pauses after 30 minutes idle and max 8 hours/session); Backblaze B2 (10 GB object storage); Cloudflare R2 (10 GB object storage); Filebase (5 GB object storage); 4EVERLAND (IPFS/Arweave storage); Cloudflare Workers/Pages/D1/KV and several small PaaS offerings.
- Object storage is not a VPS. Serverless/PaaS is not equivalent to a persistent Linux host. Do not treat GitHub repo capacity as server CPU/RAM/disk or persistent runtime storage.
- Current repository declares Node.js >=22, has npm build/typecheck/test/dev scripts, and currently has no root Dockerfile or docker-compose.yml. README binds the API to 127.0.0.1 by default. Task history is memory-only unless EFFECTORY_TASK_STORE_PATH is pointed to a private persistent volume; current JSONL store is single-process and not a production database.
- No remote VPS, cloud account, SSH session, persistent volume or provider credentials were available during this review. No VPS was provisioned and no software was installed on a remote server. Never claim otherwise.
- New detailed plan: `docs/INFRASTRUCTURE_AND_FREE_TIERS.md`. It includes the shortlist, compatibility/cost gates, recommended architecture, current repository facts and a concrete install sequence.
- Next real step: owner must identify the provider/account they can access (or send a server IP/hostname and SSH access method through a secure channel). Never ask them to paste private keys, passwords or API tokens into chat or commit them to GitHub. Start with a non-production host, persistent disk, firewall and cost ceiling. No deploy unless separately authorized.

## Unified Effectory master roadmap — 2026-12-22

Owner clarified the operating model: owner supplies ideas, research leads, GitHub repositories, AI models and tool references; assistant owns technical research, architecture, implementation, integrations, tests, debugging and documentation within explicit authorization. Ask the owner only when external access, a missing source/reference or a decision requiring owner authority is genuinely needed.

The project portfolio must include more than infrastructure, Meta Brain, OSINT and autonomous development:
1. **Wall Street / AI Stock Manager / Business Intelligence:** market and business research, portfolio monitoring, scenario analysis, daily reports and paper trading first. Preserve existing context: Trading 212; intended €200/month contribution after employment; estimated salary €1,000–1,500/month; expenses €300–500/month; no emergency fund yet; very high risk preference; €100,000+ realized/withdrawable profit ambition. No live broker orders or money movement without a separate explicit authorization; do not assume broker API access or promise returns.
2. **AI Developer Studio:** natural-language idea-to-software pipeline with planner, architect, frontend/backend, database, QA, security and documentation roles. Include Nano Banana 3 / Gemini creative workflows as optional providers, with version/provenance/licensing/cost controls.
3. **Antigravity / Google AI Engineering Environment:** research and evaluate Google Antigravity with Gemini as a development environment/workflow. It is not yet installed or connected. Build a controlled adapter only after current official capabilities, APIs, authentication, licensing and automation permissions are verified.
4. **3D & Game Studio / Streetize World:** Three.js, concept art, 3D assets, animations and eventual virtual fashion/game experiences. Keep this a separate later-stage module, not a blocker for core Effectory.
5. **Data Intelligence & Analytics:** select from the 100-tool catalogue according to actual use cases; do not install everything.
6. **Automation, memory and operations:** durable state, schedules, audit logs, owner controls, cost ceilings and stop switches.

A new canonical roadmap has been created at `docs/MASTER_PROJECT_ROADMAP.md`. It includes the complete workstream portfolio, priorities, delivery sequence, owner/assistant operating contract and safety/approval boundaries. This roadmap supersedes any narrower list of only five Effectory objectives; future planning must account for Wall Street, Developer Studio, Antigravity and the 3D/Game Studio as first-class workstreams.

### Delivery priorities
- P0: core Meta Brain, permissions, infrastructure and reproducible development/testing.
- P1: OSINT, Wall Street read-only/paper workflow, AI Developer Studio, Antigravity evaluation, durable automation/memory.
- P2: data analytics expansion and 3D/Game Studio/Streetize World.

### Important status distinction
The roadmap is a plan and project note, not proof that external products have been installed or connected. Nano Banana, Gemini and Antigravity are integration targets until their current capabilities and authorized access are verified. No VPS exists yet. Do not claim cloud provisioning or remote installation.

## Agent toolkit expansion — 2026-12-22

Owner supplied a 20-repository toolkit plus a PLAN / RESEARCH / BUILD / REMEMBER / DELEGATE / CHECK architecture. Added canonical integration plan: `docs/AGENT_TOOLKIT_INTEGRATION_PLAN.md`.

Key candidates:
- Coordination: PAL MCP; CC Switch is desktop CLI configuration, not cloud orchestration.
- Parallel coding: Claude Squad, with Git worktree isolation.
- Agent runtime: Claude Agent SDK as an Anthropic-specific adapter, not a universal orchestrator.
- Sandboxing: E2B for isolated ephemeral Linux execution, not a persistent VPS.
- Browser: browser-use preferred initial candidate; Chrome MCP and Nanobrowser are alternatives, avoid installing all overlapping browser agents.
- Memory: Letta, to evaluate against existing task store.
- Observability: Langfuse.
- Computer use: UI-TARS or approved Chrome/browser adapter, isolated and approval-gated.
- Design: drawDB, Puck, tweakcn, VHS, React Email, Satori, Dub as optional project-dependent tools.
- Media: InvokeAI preferred initial self-hosted visual workflow candidate; Stable Diffusion WebUI is an alternative; Krita AI Diffusion is a desktop artist workflow. NarratoAI, SadTalker and Video Subtitle Remover are specialized optional tools requiring license/dependency/GPU review.

Operating pipeline: PLAN -> RESEARCH -> BUILD -> REMEMBER -> DELEGATE -> CHECK -> SHIP. "SHIP" means prepare release artifacts; merge to main, public deployment, paid spend and external side effects require separate owner approval.

Security: do not enable Screenpipe by default because it captures screen/audio and may record credentials or private communications. Browser/computer agents need isolated profiles, URL allowlists and approval gates. Keep secrets in secret managers. Use isolated worktrees, tests and review. Add spend, concurrency and sandbox-lifetime limits.

Compatibility caveats: social labels "GPT-6.3 Astra" and "Claude Fable 5.2" are not accepted as verified official API model IDs. Claude Agent SDK is Anthropic-specific. E2B is not a VPS. Browser-use/Chrome MCP/Nanobrowser overlap. Image tools have different deployment contexts and GPU needs.

Status: documentation only. No VPS, provider accounts or credentials supplied; no listed repository has been installed or connected yet. No deploy and no main-branch modification.



## Anthropic + MCP foundation toolkit — 2026-12-22

Owner supplied a collection described as “7 free repos from the team behind Claude”. Saved as a separate research collection alongside the existing 20-tool / five-category toolkit. The supplied GitHub identifiers are truncated in the original message; canonical repo names below are recorded from the visible identifiers and must be checked against official GitHub sources before installation.

1. **Claude Code** — `anthropics/claude-code`: official Claude Code repository; owner says it includes plugins and examples suitable for selective reuse.
2. **Claude Agent SDK Python** — `anthropics/claude-agent-sdk-python`: build agents on the Claude Code agent harness using Python.
3. **Claude Agent SDK TypeScript** — `anthropics/claude-agent-sdk-typescript`: TypeScript/Node agent SDK; first candidate to evaluate against Effectory's Node.js >=22 core.
4. **Claude Code Action** — `anthropics/claude-code-action`: GitHub Action for Claude-assisted PR/issue workflows; keep disabled pending permission and branch-protection review.
5. **Claude Code Security Review** — `anthropics/claude-code-security-review`: GitHub Action for PR security review; supplementary reviewer, not a substitute for tests or other security controls.
6. **Claude Cookbooks** — `anthropics/claude-cookbooks`: notebooks/examples for tool use, agents, RAG and evaluations; reference material, not a production dependency.
7. **MCP Servers** — `modelcontextprotocol/servers`: reference MCP servers for capabilities such as files, git, fetch and memory; review and enable each server/tool independently.

### Integration decisions
- Treat the seven as a separate **Anthropic & MCP foundation** category; do not count them as seven running agents.
- Compare TypeScript and Python SDKs; do not install both by default. TypeScript is the first evaluation candidate because Effectory's core is Node.js >=22. Python remains a possible isolated specialist worker.
- Claude Code Action and Security Review are GitHub workflow integrations, not always-on Meta Brain services. Any activation requires narrow permissions, protected branches, explicit review gates and owner approval.
- MCP servers are executable tools with access boundaries. Default to read-only, allowlisted paths/repositories and task-specific write approval.
- Cookbooks are for selective learning and adaptation; inspect license, dependencies and provenance.
- Verify canonical URLs, licenses, maintenance, releases, security advisories, provider/model requirements, cost and quotas before adoption.
- Owner's descriptions are preserved as supplied, not treated as verified technical guarantees.

### Combined toolkit status
- Existing toolkit: 20 tools across Agent Control, Browser & Computer Automation, Design & Development, Video & Image Creation, and Ship & Distribute.
- Additional foundation set: 7 Claude/Anthropic/MCP repositories.
- Total discovery backlog: 27 repository/tool references, not 27 installed tools or active agents.
- No installation, clone, runtime connection, GitHub Action activation, API call, paid spend or deployment is implied by these notes.
- Detailed decision matrix and phased sequence: `docs/AGENT_TOOLKIT_INTEGRATION_PLAN.md`.



## Universal toolkit symbiosis matrix — 2026-12-22

- Saved the full compatibility and collaboration architecture in `docs/UNIVERSAL_TOOL_COMPATIBILITY_MATRIX.md`.
- Saved the machine-readable 27-component catalog, integration lanes, collaboration protocol and concurrency policy in `integrations/tool-compatibility-matrix.json`.
- The 27 entries are the original 20-tool collection plus the 7 Anthropic/MCP references. They are catalog entries, not 27 live agents.
- The system design uses Meta Brain + Universal Registry + Agent Gateway + Policy Broker + dependency-aware Scheduler + immutable Artifact Store + Event Bus + Peer Review/Cross-Improvement + Validation + Audit.
- All relevant eligible participants may work concurrently on independent tasks. They first produce independent artifacts, then review each other, then improve within bounded rounds. Shared mutable resources are locked or serialized.
- Browser tools are alternatives, not a simultaneous bundle: choose browser-use, Chrome MCP or Nanobrowser after testing. UI-TARS is a specialist desktop agent.
- Claude Agent SDK TypeScript is the first Anthropic runtime candidate for the Node.js core; Python SDK is a specialist sidecar if needed. PAL MCP is optional, not the Meta Brain itself.
- InvokeAI is the initial image candidate; Stable Diffusion WebUI is an alternative. Krita is desktop-only. NarratoAI must be compared with the existing Remotion/Motion Canvas pipeline before selection.
- Screenpipe is excluded by default. Letta and Langfuse remain optional services pending privacy, retention, cost and deployment review.
- Parallel work: independent research, model proposals, reviews, isolated code modules, CI jobs and bounded GPU jobs. Serialize same-file/branch edits, DB migrations, same-account writes, shared browser sessions and release/deploy operations.
- Workflow: PLAN -> PREFLIGHT -> PARALLEL_GENERATE -> SEAL_ARTIFACTS -> PEER_REVIEW -> CROSS_IMPROVE -> VALIDATE -> META_DECIDE -> REMEMBER -> SHIP_GATE.
- Current status: architecture and machine-readable matrix saved; no new third-party tool installed, connected, credentialed or deployed. No VPS/GPU worker/E2B/Letta/Langfuse instance provisioned.


## Specialist Brain system — 2026-12-22

- Added `src/brain-system.ts`: explicit definitions for Meta, Research, Analyst, Code, Creative, Business, Data, Automation and Security brains; 46 specialist roles with missions, capabilities, candidate tools, routing keywords and outputs.
- Added task routing planner `planBrainAssignments()`: maps request keywords to specialist roles, creates parallel-first execution groups and dependency hints, and includes Analyst + Security quality gates.
- Added authenticated `POST /api/brain-plan` (plan-only; does not execute agents/tools) and `GET /api/specialists?brain=<id>`; expanded `GET /api/brains` with definitions.
- Added `src/brain-system.test.ts` to CI test command.
- Important boundary: routing is deterministic keyword-based planning, not yet semantic decomposition or a distributed multi-agent DAG runtime. Candidate tool names remain references unless their adapters are configured, granted, contract-tested and available. No agent is fabricated as live.


## Free AI capability & UI library catalog — 2026-12-22

Owner's zero-cost ambition: maximize the capabilities normally associated with premium AI products by combining legitimate free tiers, open-source software, local inference and self-hosted workers. Do not promise premium paid features for free, bypass paywalls/quotas or infer API access from consumer plans. Zero recurring software spend is the target; compute, hardware, bandwidth, storage and other infrastructure may still cost money. No paid fallback.

- Added `integrations/free-ai-capability-catalog.json`: 39 owner-supplied resources (29 AI services + 10 UI libraries/directories), routed to Research, Analyst, Creative, Code and Data brains. Every entry remains `discovered_unverified`, `executionState=disabled`, `pricingStatus=unverified`.
- Added `docs/FREE_AI_CAPABILITY_AND_UI_CATALOG.md`: capability routing, UI quality workflow, free-tier strategy, commercial rights, privacy and consent requirements.
- AI services list: Raphael, Krea, Magnific, Clipdrop, ElevenLabs, Suno, Runway, Kling, D-ID, SadTalker, Cursor, Bolt, v0, Replit, Napkin, Gamma, Notion AI, Uizard, Perplexity, Phind, Otter, Opus, Poe, Hugging Face Spaces, remove.bg, Cleanup.pictures, DeepSwap, Musiio, Jasper.
- UI resources: HorizonX, affectUI, Libraries.dev, Bencho, BoardUI, BEUI, Transitions.dev, UIArc, Kobra Systems, EvilCharts.
- The source list has 29 numbered AI services despite its heading claiming 30; no missing 30th service was invented.
- Free claims in the source are not verified; quotas, trials, commercial rights, watermarks, region, API/export access and current pricing must be checked against official terms before routing. Voice/likeness/face workflows require consent; no non-consensual impersonation.

## Quota-aware continuity and cross-provider handoff — 2026-12-22

Owner clarification: Effectory must optimize for the best achievable result within legitimate free usage first, while supporting an explicitly configured budget if the owner later chooses to allow spend. When one model/provider reaches its quota, rate limit, daily cap, context limit or temporary outage, another eligible worker should resume the same task from the exact durable checkpoint instead of restarting.

### Core design: one shared task state, multiple interchangeable reasoning workers
- Treat the task—not the model conversation—as the durable unit of work. Every worker reads and writes a provider-neutral task record and append-only event history.
- Maintain a canonical task envelope: task ID, goal, acceptance criteria, constraints, plan/DAG, current step, completed steps, pending steps, dependencies, decisions and rationale, assumptions, evidence/source citations, open questions, artifacts and content hashes, changed files/commits, test results, errors/retries, security classification, permissions, budget/quota state, and a concise next-action checkpoint.
- Each handoff must include both a compact human-readable continuation brief and structured machine-readable state. The receiving worker must acknowledge the checkpoint, inspect relevant artifacts, and continue from the first incomplete step.
- Preserve provenance: distinguish observed facts, external source claims, model inferences, hypotheses and owner decisions. Record which worker produced each artifact/decision and when.
- Do not require identical model internals or claim that different models literally share hidden chain-of-thought. Preserve explicit reasoning summaries, decisions, evidence, tool outputs and execution state so another model can independently understand and continue the work.
- Store checkpoints and artifacts durably outside provider chat history. Use versioned snapshots plus append-only events; recover after process restart and provider failure. Never rely on ephemeral context alone.

### Quota-aware scheduler and fallback policy
1. Before assignment, inspect provider/model capability, current availability, known quota/reset window, context limits, latency, quality evidence, data policy and estimated cost.
2. Route first to eligible no-charge options and self-hosted/local models where practical. Respect each provider's published free-tier terms and rate limits; do not rotate accounts, identities or keys to evade quotas.
3. On quota exhaustion, 429/rate-limit response, timeout, context overflow or outage: persist the latest checkpoint and partial artifacts, classify the failure, apply bounded backoff where appropriate, then select the next compatible eligible worker.
4. Resume from the last verified checkpoint, not from an unverified claim that the previous worker completed a step. Re-run only incomplete or invalidated steps.
5. If no eligible free worker remains, pause safely and wait for quota reset or owner choice. Do not silently enroll trials, add payment methods, invoke paid APIs or exceed a budget.
6. If the owner explicitly configures a spend ceiling, enforce hard per-task, daily and monthly limits; unknown prices, missing usage data or uncertain billing must fail closed. No automatic budget increase.
7. Include circuit breakers, retry limits, provider health tracking, quota reset timestamps where available, idempotency keys and deduplication to prevent duplicate writes or charges.

### Shared reasoning protocol and quality consistency
- All workers use the same Effectory task contract: objective -> plan -> evidence -> artifact -> self-check -> checkpoint -> handoff.
- Require structured outputs: status, completed, evidence, decisions, assumptions, risks, artifacts, tests, remaining, next_action, and checkpoint_version.
- A receiving worker may challenge or improve earlier reasoning, but must record the reason and evidence for any changed decision. Never silently rewrite owner-approved constraints.
- Use Analyst/QA as an independent reviewer for material decisions; use Security for sensitive, external, financial or code-execution tasks. Validate outputs against acceptance criteria before Meta Brain marks the task complete.
- Maintain a provider-neutral capability contract so different models can substitute only when their required capabilities, tool permissions and data handling are compatible. Similarity of model names or marketing claims is not sufficient.

### Required implementation components
- Durable TaskStateStore with versioned snapshots, append-only event log, atomic checkpoint writes and recovery.
- TaskEnvelope / Checkpoint schemas with migration/versioning.
- Provider/model registry with capability, cost, quota, context, privacy and availability metadata.
- Quota-aware ModelRouter and fallback chain with no-spend default.
- HandoffManager that packages state, artifacts and next action for a replacement worker.
- Provider adapters with normalized errors: quota_exhausted, rate_limited, context_limit, timeout, unavailable, auth_required, billing_unknown.
- Scheduler with task leases, idempotency, concurrency limits, retry/backoff, cancellation and dead-letter handling.
- Peer review and deterministic acceptance tests before checkpoint promotion.
- Observability for token/credit consumption, quota resets, fallback events, cost attribution and task continuity.

### Acceptance tests
- Worker A completes some steps and hits quota; Worker B resumes at the first incomplete step without losing decisions or repeating completed side effects.
- Process restart between checkpoint and handoff recovers the same task state.
- A context-window overflow triggers checkpoint compaction and compatible-worker handoff.
- Provider timeout/outage retries are bounded and do not duplicate non-idempotent operations.
- Unknown pricing or billing status blocks paid execution.
- Zero-spend mode never selects a paid route; explicit spend mode cannot exceed hard caps.
- A worker with incompatible tool permissions or data policy is rejected even if its model quality is higher.
- Handoff preserves artifacts, evidence, test results, open risks and owner decisions.
- The system records that a provider is quota-exhausted without attempting to bypass limits through account/key rotation.

### Status and scope
This is now a core P0 Meta Brain requirement, not merely a provider list. The current specialist planner and integration catalog do not yet implement this end-to-end runtime. Do not claim automatic cross-provider continuation is operational until durable storage, router, scheduler, adapters and acceptance tests are implemented and verified. Keep live paid calls disabled by default.

## Worker Scheduler implementation progress — 2026-12-22

Implemented on `main`:
- `src/worker-scheduler.ts`: provider-neutral worker descriptors, capability and availability filtering, quota exclusion, least-loaded selection, event-sourced leases, idempotency checks, per-instance serialized mutations, capacity accounting, lease completion/failure, bounded retries, expiry recovery, dead-letter events, terminal-task guard, and cost-policy enforcement.
- Zero-cost mode only admits verified/attested zero-cost workers. Capped mode admits paid workers only with a finite non-negative cost estimate in the request currency and within the remaining explicit ceiling. Unknown cost is always blocked.
- `src/worker-scheduler.test.ts`: tests lease lifecycle, active duplicate prevention, capacity, same-instance concurrent acquisition, zero-cost gates, capped paid routing, retries/dead-letter, expiry recovery, idempotency, invalid budget and terminal-task rejection.
- `src/app.ts`: authenticated worker lease, complete, fail and expiry-recovery routes. Routes return 503 when no scheduler is injected.
- `src/server.test.ts`: API authentication, lease completion and fail-closed unconfigured scheduler tests.
- `docs/WORKER_SCHEDULER.md`: lifecycle, cost policy, API and operational boundaries.
- `package.json`: worker scheduler tests included in CI test script.

Important limits:
- Scheduler is not yet a distributed lock. Concurrent leasing across multiple server processes/replicas is unsafe until backed by transactional database constraints/locks.
- The scheduler assigns leases but does not itself call provider adapters or run a background poller/heartbeat.
- Quota discovery/reset and provider usage reconciliation are not connected.
- `WorkerScheduler` must be explicitly injected with worker descriptors; no provider is assumed to be live just because it appears in a catalog.
- Durable recovery requires `EFFECTORY_TASK_STORE_PATH` on persistent storage; default task store remains in-memory.
- Latest scheduler changes are committed to main, but CI has not yet returned a run for the latest scheduler head. Do not mark the scheduler acceptance suite as CI-verified until a successful run is visible.


## Agent Gateway implementation — 2026-12-22
- Added `src/agent-gateway.ts` as a provider-neutral execution boundary over `UniversalRegistry` and the quota-aware model router.
- Added durable audit event types for execution start, provider attempts, quota exhaustion, output persistence, and blocked execution.
- Default execution policy is zero-cost with a zero spend ceiling. The Gateway cannot activate a provider that is unconfigured, disabled, missing grants/capabilities, or outside the zero-cost allowlist.
- Added tests for quota fallback to the next eligible provider, output persistence, paid-provider exclusion, and input validation.
- Added `docs/AGENT_GATEWAY.md`.
- Gateway lifecycle callbacks now persist a `started` event before each provider call, a result event immediately after each call, and quota exhaustion before fallback. A failed pre-call persistence prevents the provider call. The Gateway is still not wired into every orchestrator `runOne` call. The default task store is in-memory unless persistent storage is configured; JSONL remains single-process.
- No provider credentials were created and no paid calls were authorized.


## Agent Gateway type narrowing repair — 2026-12-22

- CI run #630 (51148517241) exposed a TypeScript discriminated-union narrowing error in src/agent-gateway.ts: the combined success condition left routed.status typed as a union that still included success in the failure return branch.
- Fixed by handling routed.status !== success first, returning the narrowed non-success status, then validating that a success result includes both providerId and output before recording and returning it.
- Commit: a1f8bfd45eb8f9f0a7a200ff4d017eab6b987d49.
- CI run #631 was queued at the time of this note; typecheck/build/tests are not yet verified for this fix.


## Provider coverage note — 2026-12-22

- DeepSeek is an intended provider for Effectory and must remain in the provider roadmap/catalog.
- DeepSeek is not confirmed as connected or callable in the current runtime. Do not label it active until an adapter is registered, credentials are configured outside chat, operation grants and cost policy are explicit, and a safe contract test succeeds.
- Provider status vocabulary remains: catalogued, adapter registered, operator authorized, contract verified, runtime available. These states must not be conflated.


## Meta Brain Gateway integration (23 Dec 2026)

- `src/app.ts` injects an `AgentGateway` into `orchestrate` for `/api/chat`.
- All four model-agent phases in `src/orchestrator.ts` route through Gateway when injected; direct `runOne` remains as the test/compatibility path when no Gateway is supplied.
- Each participant call is hard-scoped to `allowedProviderIds: [id]` so fallback cannot silently replace the selected agent identity. Cross-provider substitution is intentionally not enabled; a future role-to-provider mapping must be explicit and auditable.
- Gateway calls inherit `config.timeoutMs` and an AbortSignal; timeout returns `timed_out`.
- Added an orchestrator test asserting Gateway generation, participant allowlist and recorded output.
- Commits: `70476b0`, `35aade0`, `ed9a8a0`, `f5ca4bb`, `916ca35`, `50c0a1c`, `66685b5`, `5ce2804`.
- CI runs/status were not returned by the GitHub workflow lookup for these commits at time of note; do not mark this integration CI-verified.
