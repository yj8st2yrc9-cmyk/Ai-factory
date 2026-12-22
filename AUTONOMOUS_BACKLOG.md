# Effectory autonomous engineering backlog

This queue is executed only by the bounded collaborative worker on `feature/universal-collaboration-architecture`.
Each item must pass independent multi-agent generation, peer review, cross-improvement, post-improvement review, Meta acceptance, patch allowlisting, tests, typecheck and build before it is marked complete.

- [x] MB-01 :: Synchronize TASK_STORE.md and README task-history documentation with the authenticated task-history endpoints, bearer-token requirement, no-store headers, 1–200 event limit, 404 behavior and memory-versus-JSONL persistence.
- [x] MB-02 :: Add focused task-store tests for isolation between task IDs, deterministic ordering of task summaries, defensive copies, and rejection of malformed or tampered JSONL history without weakening the hash-chain checks.
- [x] MB-03 :: Improve canonical task risk classification for Italian and English destructive, deployment, credential and financial requests; add regression tests and avoid classifying harmless informational questions as execution requests.
- [x] MB-04 :: Add collaboration-selection tests proving that every relevant configured allowlisted model is selected, irrelevant models are excluded with reasons, missing adapters are not counted, and an API key alone never authorizes a call.
- [x] MB-05 :: Refactor the HTTP server construction only if it can be done without changing runtime behavior, then add integration tests for authentication, task-history limits, missing task responses and cache-control headers. Verified by CI #254: typecheck, build and tests all passed.
- [x] MB-06 :: Audit orchestrator failure paths and event history; add tests that ensure quota exhaustion, timeout/abort, unsupported review/improve operations, zero/one-agent runs, partial collaboration and persistence failures are reported accurately rather than presented as completed symbiosis. Preserve partial outputs and never label incomplete phases as successful.
  - Verified: injected orchestrator tests cover zero agents, one agent, partial generation with quota exhaustion, skipped collaboration phases, and persistence failure while preserving generated artifacts and returning an explicit persistence error status.
  - Verified CI #50967705833: typecheck, build and all tests passed.
  - Progress: timeout, quota exhaustion, unsupported review/improve, phase classification (zero, one, partial, all-failed) and persistence atomicity tests added. Event history now records explicit skipped/partial/failed phase status and keeps individual generation/review/improvement outcomes distinct from phase completion.
  - CI: latest test commits passed typecheck, build and tests (runs 50967356463 and 50967360292). Remaining: integration-level zero/one-agent and partial-output assertions; explicit recovery/return behavior when persistence fails.

- [x] MB-07 :: Review artifact-validation edge cases, add regression tests for duplicate IDs, broken improvement lineage and tampered content, and ensure invalid artifacts cannot enter Meta selection.
  - Verified: malformed runtime shapes, blank content, duplicate IDs, duplicate/tampered parents and invalid lineage are rejected; Meta candidate selection now uses positional validation results and excludes every invalid artifact.
  - Verified CI #50968053150: typecheck, build and all tests passed.
- [x] MB-08 :: Audit zero-cost policy enforcement across registry selection and execution; add tests for unknown pricing, disabled providers, quota exhaustion and the absence of paid fallback.
  - Verified: registry selection and execution now require an explicit ID allowlist plus matching cost evidence; paid, unknown-cost, disabled and non-allowlisted providers are blocked. Preflight cannot call availability checks before the zero-cost gate. Quota exhaustion does not route to a paid provider.
  - Verified CI #50968473531: typecheck, build and all tests passed.

- [x] MB-09 :: Add explicit task completion events and startup recovery for unfinished task histories; mark interrupted tasks idempotently without automatically replaying provider calls.
  - Verified: orchestrator records task_completed; server startup marks unfinished histories task_interrupted; recovery is idempotent and never replays provider calls. JSONL restart and in-memory lifecycle tests pass.
  - Verified CI #50968820989: typecheck, build and all tests passed.

- [x] MB-10 :: Harden the universal registry against post-registration mutation. Snapshot provider descriptors, nested policy arrays and adapter methods at registration; return defensive descriptor copies; add regression tests proving caller-owned objects and returned descriptors cannot alter execution, cost gates or capabilities.
  - Verified: registration snapshots descriptor fields, nested arrays and adapter methods; get/list return defensive copies. Regression test covers mutation attempts.
  - Verified CI: runs 50972115688, 50972128899 and 50972139323 all completed successfully (typecheck, build and tests).
- [ ] MB-12 :: Implement a trusted capability-attestation registry backed by source-approved local contract-test IDs; separate declared and verified capabilities, expire and revoke evidence, retain an audit trail, and reject provider self-claims or unknown capabilities.
  - Implemented an isolated attestation store with allowlisted test IDs, time-bounded records, failure/revocation handling and audit events. It does not claim provider identity or external model quality.
  - Regression tests cover forged/unknown evidence, pass, expiry, failure revocation, operator revocation and defensive copies.
  - Security review correction: attestations can now be created only by executing a source-controlled local runner; callers cannot submit a fabricated pass outcome or evidence reference. Failed runners revoke current evidence.
  - Registry output reads verified capabilities from the attestation store. The production store has no approved runners yet, so all production verified-capability lists remain empty until explicit local contracts are added.
  - Verified CI: runs 50975270193 and 50975275024 completed successfully before this hardening; this hardening is pending CI.
- [x] MB-11 :: Make participant eligibility use the same zero-cost evidence rules as the universal registry; reject mismatched evidence even when an ID is allowlisted and the cost status appears free. Extend the audit to explicit identity attestation, operation grants and runtime availability without treating configured credentials as proof of provider health.
  - Verified subtask: participant selection now requires matching cost status/evidence pairs (`free_verified` + `provider_documentation`, or `operator_attested_zero_cost` + `operator_allowlist`) and the explicit zero-cost allowlist. Regression test rejects mismatched evidence.
  - Test correction: assertion now locates the tested participant by `agentId`, avoiding dependence on participant ordering.
  - Verified CI: run 50972701402 completed successfully for commit `64e500476d579b1a4124aa070148b6aa48702d08` (typecheck-and-build).
  - Progress: registry now derives `identityStatus` as `adapter_registered`, `catalog_only` or `unverified` from actual registered methods and resource kind. Caller-supplied identity labels are ignored; this is explicitly not provider-side or cryptographic identity verification. Regression coverage added.
  - Verified subtask: registry derives identity status from registered adapter methods/resource kind; caller-supplied identity labels are ignored. This is adapter-registration evidence, not provider-side or cryptographic identity verification. CI run 50972970129 passed for the identity-status test commit.
  - Progress: descriptors now separate declared capabilities from verified capabilities. The registry deliberately resets verified capabilities to an empty list until a trusted attestation workflow exists; participant selection exposes both and labels routing matches as declared, not verified.
  - Progress: explicit operation grants are separate from implemented operations. Selection and execution fail closed when a method exists without a matching grant; built-in providers receive explicit source-controlled grants, and dynamic adapters join orchestration only when generate is granted. Review/improve wrappers are exposed only when granted.
  - Regression coverage added for ungranted execution and attempts to self-assert verified capabilities. Latest changes are on the feature branch; CI is pending.
  - Verified CI: run 50973386524 completed successfully for commit `bd5864262e406dce65ae4f17481c2d28be4cef36`, including typecheck/build/tests for explicit grants and capability-trust separation.
  - Progress: runtime availability checks now store the returned status, an ISO timestamp, and evidence source; failures remain `unknown` with a diagnostic error instead of being mislabeled unavailable. Missing check methods are explicitly recorded as `unknown`. Runtime status is exposed in registry listings and cleared on unregister.
  - Regression coverage added for successful checks, failing checks, missing evidence, and unregister cleanup. CI for the runtime-trust changes is pending.
  - Security correction: dynamic adapters can no longer self-grant operations through `descriptor.operationGrants`. Their grants are read only from operator-controlled `EFFECTORY_OPERATION_GRANTS` entries (`id:generate,review;other-id:invoke_tool`); absent entries grant nothing. Built-in provider grants remain source-controlled. Regression test covers forged descriptor grants.
  - CI: security correction and regression test added; awaiting workflow verification.
  - Remaining: implement a trusted, auditable capability-attestation workflow; provider-specific health checks should remain opt-in and must not consume paid quota without explicit authorization.

- [ ] MB-13 :: Build the Meta Brain ChatGPT integration catalog and routing boundary. Import the 2026-12-22 discovered integration inventory as catalog-only metadata; distinguish ChatGPT-visible namespaces from Effectory adapters; model discovery, registration, operator authorization, contract verification and runtime availability as separate states; add least-privilege/read-only defaults, explicit write/paid-action gates, provenance and deterministic local tests. Do not copy credentials or assume ChatGPT connections are reusable by Effectory.


  - Progress (2026-12-22): added `src/connectors/firecrawl.ts` and deterministic contract tests. Firecrawl adapter is a read-only tool provider with Search/Scrape only, strict public-HTTPS URL validation, bounded responses, optional explicit keyless mode, and no outbound call during construction or tests.
  - Registered the adapter through the universal registry. It remains fail-closed: requires `FIRECRAWL_API_KEY` or explicit `FIRECRAWL_KEYLESS_ENABLED=true`, operator `invoke_tool` grant, and cost-policy authorization. ChatGPT's connected Firecrawl session credentials are not reused.
  - Official docs were retrieved with Firecrawl: `https://docs.firecrawl.dev/api-reference/v2-introduction` and `https://docs.firecrawl.dev/authentication`; keyless access is limited to Search/Scrape/Parse endpoints and rate-limited.
  - CI for the latest commits is not yet visible through the GitHub connector; MB-13 remains open pending typecheck/build/test verification and the remaining integration-state/provenance work.

  - Progress: added a pure lifecycle state projection and `listMetaBrainIntegrationStates()`; discovery provenance, adapter registration, operator grants, contract attestations and runtime availability are now represented independently. Local deterministic tests cover non-inheritance between states.
  - Verification caveat: the GitHub connector currently returns no workflow run or combined status for the latest API-created commits. Do not mark MB-13 complete until CI has executed typecheck, build and the complete test suite.


  - Security/format correction: repaired literal newline corruption in `src/registry.ts`, `src/connectors/firecrawl.ts`, `src/connectors/firecrawl.test.ts` and `src/config.ts`. Keyless Firecrawl requests now omit the Authorization header entirely; the unconfigured error matches its contract test.
  - Verified CI run #375 (`50982648652`) for commit `9e6738a8bb6c140e74645f345339985809966abf`: typecheck, build and complete test suite passed.
  - Routing correction: web research requirements now map to the adapter's `web-search` capability; orchestrator builds an explicit Firecrawl Search request from the user request and only builds Scrape context when an explicit HTTPS URL is present. No fabricated URL or generic capability object is passed to the adapter.
  - Runtime selection now uses the latest timestamped preflight evidence instead of only the static descriptor availability.
  - Verified CI run #380 (`50982889376`) for commit `1ecfafaf3aca60fe9d2f0c3523ba9802d71b3add`: typecheck, build and complete test suite passed.
  - Remaining: MB-13 is still open. Production capability attestations have no approved runners yet; do not represent declared capabilities as independently verified or mark the integration layer complete.

## MB-13 — Capability attestation registry API (2026-12-22)
- Exposed controlled registry operations for running approved source-controlled local contract tests, listing attestations, listing audit events, and operator revocation.
- Added `src/registry-attestation.test.ts`; added it to the standard test script.
- No production contract runners were added. The approved contract list remains empty, so attempts to attest an unapproved capability fail closed. This is deliberate: provider-declared capability and ChatGPT discovery are not proof.
- CI run #384 (`51068810109`) passed Typecheck, Build, and the complete Tests step on commit `980eea41c906f8f0e26e35e0485908264880e1bd`.
- Remaining MB-13 work: define narrowly scoped, source-controlled local contract runners for real adapters; add tests proving pass, failure, expiry, revocation, and lifecycle projection through the production registry. Do not mark remote provider behavior verified by a local input-validation test.

## MB-13 — First production-registered local adapter contracts (2026-12-22)
- Registered two source-controlled, deterministic Firecrawl input-contract runners: `web-search` and `web-scrape`.
- Search contract validates normalization of a bounded query/limit; scrape contract validates a public HTTPS URL through the existing pure normalizer. Neither runner performs network I/O, calls Firecrawl, consumes provider credits, or verifies remote provider availability, pricing, quota, or returned content.
- Attestations are created only when the corresponding approved runner is explicitly executed. Registry lifecycle output then reflects only those tested capabilities; operator revocation removes the capability from the verified view.
- Added registry-level tests for approved test execution, exact evidence references, verified-capability projection, and revocation.
- Latest code commit: `9f0e295973a706601aadbfa1decb76822251f1f6`. A workflow run was not returned for this commit when queried; CI status is therefore pending/unverified for this exact revision. Earlier CI success does not cover these changes.
- Remaining: add local contract runners for additional adapters and, separately, provider runtime checks with explicit cost/authorization gates. Never describe a local input contract as proof of end-to-end provider capability.

## MB-13 — Adapter-scoped contract authorization (2026-12-22)
- Hardened the attestation registry so every approved contract is bound to an explicit adapter identity (`agentId`) as well as a capability and test ID. A contract approved for Firecrawl cannot be invoked to attest Grok, Gemini, or another adapter.
- Updated Firecrawl's search/scrape local contracts to bind specifically to `firecrawl`; added unit and production-registry regression coverage for cross-adapter borrowing.
- This closes an identity-scope weakness in the earlier generic contract map. No network calls, provider credentials, or paid API usage were introduced.
- CI has not yet returned a workflow run for the latest code revisions queried; this change remains unverified by CI until a run is observed.

## MB-14 — Capability evidence-aware participant routing (2026-12-22)
- Participant selection now returns explicit capability evidence tiers: `verified`, `declared_only`, `reasoning_only`, or `none`.
- It separately reports verified matches and declared-only matches. A participant may remain a candidate based on declared capabilities for model-agent orchestration, but the result and reason no longer blur that into verified competence.
- This is a transparency/routing-evidence improvement, not a claim that local contracts prove model quality or task success. Existing zero-cost, configured, operation-grant and runtime gates remain in force.
- CI for this exact revision has not yet been observed; do not mark the item verified until typecheck, build and the complete test suite run.


## MB-15 — Evidence-aware capability scoring and historical routing (2026-12-22)
- Added a deterministic scoring function with authorization, cost, quota, configuration and operation hard gates.
- Corrected normalization so an unverified capability cannot hide its missing verification weight when operational evidence exists. Missing observations remain unknown rather than fabricated failures.
- Added `src/performance-history.ts`: derives per-agent attempts, success rate, and mean latency from recorded generation outcomes only. Participant selection events, peer reviews and improvement results are not counted as generation performance.
- History inspection is bounded to the latest 100 task summaries per selection. Each task contributes at most one result per agent; only successful generation durations contribute to mean latency.
- The orchestrator now loads history before participant selection and passes it into the capability scorer. Selected participants are stably ranked by evidence score; candidates with no score remain eligible under existing authorization/cost gates but rank below candidates with measured evidence.
- Participant records expose the measured sample, score and evidence tier. Latest timestamped runtime preflight availability is used for runtime gating and scoring; without a timestamp, descriptor availability is the fallback.
- Historical success/latency affects ranking only after at least three observed generation attempts for that agent. Smaller samples remain visible but are excluded from performance scoring.
- The orchestrator reports whether history came from durable JSONL or process-memory/custom storage, plus the number of tasks and agents analyzed. No storage is silently made durable: JSONL remains opt-in.
- No provider API calls, network calls to model providers, new credentials, paid usage, deployment or publication were introduced.
- CI #407 passed the scoring-normalization correction. CI #418 (`51075432930`) passed Typecheck, Build and complete Tests for the first integrated history-routing revision before this minimum-sample/reporting refinement.
- CI #425 (`51075910130`) passed Typecheck, Build and complete Tests for commit `a5fa4af3254b7ec7690acc1ff803be4848765b64`, covering the minimum-sample threshold, history provenance reporting, and duplicate-field correction.
- Remaining: review performance metrics after real task volume accumulates; decide separately whether to enable durable JSONL history in the user's runtime, because persistent storage remains opt-in.


## MB-16 — Motion design toolkit for creative agents (2026-12-22)
- Added `docs/MOTION_DESIGN_TOOLKIT.md`, an annotated catalog of the 14 requested repositories with intended use, runtime/install form, priority and selection rules.
- Added `agent-skills/motion-design/SKILL.md` as an agent-facing routing and guardrail skill.
- Separated browser/React libraries, video toolchains, Python Manim, and low-level tween utilities so the orchestrator core does not accumulate irrelevant dependencies.
- Remotion's official CLI installation command is documented but not executed; it belongs in the actual Remotion-capable agent workspace.
- No npm/Python dependencies, submodules, vendored code, external API calls, paid usage, deployment or publication were added.
- Remaining: install the selected libraries in a dedicated frontend/video workspace once that workspace exists; verify current licenses and versions at that point.


## MB-17 — Distributed Motion Design architecture with zero mandatory spend (2026-12-22)
- Added `docs/MOTION_DISTRIBUTED_ARCHITECTURE.md` defining the service split: static Studio, edge gateway, metadata ledger, Meta Brain coordinator, owner-controlled render workers, local-first artifacts, and CI.
- Selected a local-first rendering model: Remotion, Motion Canvas, Manim and browser canvas render on owner-controlled hardware. Cloudflare Workers are limited to gateway/status/metadata tasks; they are not render servers.
- Documented current Cloudflare Free limits for Workers, Pages Functions, D1 and R2, plus Vercel Hobby and GitHub Actions constraints, with official documentation links.
- Zero-cost rules: no paid plan, GPU rental, API credit, automatic upgrade, paid fallback, or deployment; quota exhaustion stops/queues work. Model inference is not assumed free just because animation libraries are open source.
- No cloud resource was created, no provider account was authorized, no deployment occurred, no dependency was installed, and no billing setting was changed.
- Next implementation slice: local render-job contract + bounded local worker lifecycle and tests, without enabling remote persistence or cloud calls.


### MB-17 implementation slice 1 — local render-job contract (2026-12-22)
- Added `src/motion-jobs.ts`: bounded render manifest validation, in-memory job ledger, engine-aware worker claims, renewable leases, ownership checks, local-only artifact completion, cancellation, and expired-lease retry with a two-attempt cap.
- Hard bounds: 3840px dimensions, 60 FPS, 300 seconds, 18,000 frames, 32 input asset IDs, 500 MiB output, 100 queued/active jobs, and 5–600 second leases.
- Cost class is fixed to `zero_cost_local`; artifacts must be local and match the requested format/MIME type. No URLs, filesystem paths, remote upload, cloud API, or paid fallback are accepted by the job contract.
- Added deterministic tests for validation, capability-aware claiming, worker ownership, output validation, heartbeat expiry, retries and terminal failure.
- The queue is process-memory only in this first slice. It is not yet a running render worker, persistent queue, cloud service, or video encoder.
- Remaining: wire a separate local worker process to the queue with a minimal fixture engine, add health/heartbeat reporting, and validate actual bounded local render output before any cloud adapter is considered.


## MB-18 — Local Motion Worker transport (2026-12-22)

- Added authenticated API routes to create, inspect, claim, heartbeat, complete and fail motion jobs.
- Added a standalone worker CLI and HTTP client. A separate local process can poll the Effectory API using the existing API bearer token.
- First worker is deliberately a fixture engine only: it accepts `browser-canvas` + `png-sequence`, writes a deterministic 1×1 PNG to a local output directory, and reports local artifact metadata.
- Added API tests for auth, request validation, claim ownership and completion.
- Claim endpoint requeues expired worker leases before assigning new work, so crashed workers do not strand jobs indefinitely.
- The API job ledger remains process-memory-only. Restarting Effectory loses queued jobs; there is no remote artifact transfer, durable queue, cloud deployment, or actual Remotion/Manim video rendering yet.
- Worker startup is opt-in via `npm run motion:worker`; requires `EFFECTORY_API_TOKEN`. Optional settings: `MOTION_API_URL`, `MOTION_WORKER_ID`, `MOTION_OUTPUT_DIR`, `MOTION_POLL_INTERVAL_MS`.
- No cloud resource, provider account, external package, paid service, or deployment was created.
- CI #446 verified the complete MB-18 implementation, including lease recovery: Typecheck, Build and the full test suite all passed.
- Next: verify CI, add a real local rendering engine behind the worker interface, then consider durable cross-host transport only with explicit privacy and free-quota controls.


## MB-19 — First local Remotion renderer (2026-12-22)

- Added an isolated Remotion workspace at `motion-workspaces/remotion` with a sample animated `EffectoryIntro` composition. Remotion/React dependencies are not added to the Effectory core package.
- Added `src/motion-remotion.ts`: builds a fixed, non-interactive CLI invocation, bounds render dimensions/FPS/frame count/concurrency, writes props to a unique local file, renews the worker lease, applies an 8-minute timeout, and validates the resulting local artifact size and MIME type.
- Worker routing now advertises `remotion` and supports MP4 (H.264) and WebM (VP8). Other Remotion output formats are rejected for now.
- Added command-contract tests and API tests for Remotion job claim routing. The standard test script includes the new adapter tests.
- Installation is explicit via `npm run motion:remotion:install`; no automatic dependency/browser download, cloud render, external API, paid service, or deployment is triggered by Effectory.
- Added setup and limitation documentation in `docs/MOTION_REMOTION_WORKER.md`.
- Licensing gate: Remotion is source-available under a proprietary license, not OSI open source. Its current FAQ says individuals and teams of up to 3 qualify for free automated use; larger organizations may need a paid Company License. Confirm eligibility before production/team expansion.
- CI #462 passed Typecheck, Build and the complete test suite for code commit `c8c0edd63ac46c67571fd93c828438c87de50e4a`.
- Not yet verified: actual browser/FFmpeg render on a real host. CI can validate TypeScript/build/tests and command construction, not the machine's installed browser/runtime.
- Remaining: CI verification, install on an owner-controlled Linux worker, run a small MP4 render, verify output bytes/playback, then add project-specific props/assets.


## MB-20 — Motion Canvas vector-animation workspace (2026-12-22)

- Added a separate TypeScript Motion Canvas 3.17.2 workspace under `motion-workspaces/motion-canvas`; renderer/editor dependencies remain outside Effectory's orchestration core.
- Added the first Effectory vector scene: animated dark panel, orbiting outline, typography, accent bar and underline.
- Configured the official Vite plugin and `@motion-canvas/ffmpeg` 1.1.1 exporter for local MP4 rendering through the Motion Canvas editor.
- Added explicit root commands: `npm run motion:canvas:install`, `npm run motion:canvas:studio`, and `npm run motion:canvas:build`.
- Added deterministic workspace-contract tests to the standard test suite.
- Important boundary: Motion Canvas renders through its editor's Video Settings / RENDER workflow. The current Effectory background worker does not claim `motion-canvas` jobs; no unsupported headless CLI or fake video output is introduced.
- No cloud rendering, upload, hosted API, paid service, or deployment was added. Dependencies are pinned to exact versions in the isolated workspace.
- CI #477 (`51083803432`) passed Typecheck, Build and the complete standard test suite for commit `ae2a1d9aa580eb5feea6695a3accb4f3aa073044`. This does not execute the isolated Motion Canvas workspace build or a real MP4 export; those remain machine-level verification tasks.
- Remaining: CI verification, install/build on a real owner-controlled machine, export a short MP4 through the editor, and only then design a supported automated/headless worker bridge if the upstream toolchain allows it.


## MB-21 — Browser 2D motion and bounded GIF export (2026-12-22)

- Added an isolated browser workspace at `motion-workspaces/2d` with Anime.js 5.1.0 for timed motion, Konva 10.14.0 for interactive 2D canvas scenes, and gifenc 1.0.3 for GIF encoding. These dependencies remain outside the Effectory orchestration core.
- Added a sample Effectory Motion Lab page with a Konva scene graph, Anime.js live preview, and local GIF download.
- Added a deterministic frame renderer and gifenc pipeline with limits: 640px maximum dimensions, 60 frames, 20–2,000ms delay, up to 256 colors (128 default), and 8 MiB maximum output.
- Added explicit root commands: `npm run motion:2d:install`, `npm run motion:2d:studio`, and `npm run motion:2d:build`.
- Added standard-suite contract tests for dependency pins, export limits, library wiring, and the boundary that this browser workspace is not a background worker.
- The GIF is encoded in the browser and downloaded locally. No server upload, hosted API, cloud compute, GPU, paid service or automatic dependency installation is configured.
- The current Effectory background worker does not claim Anime/Konva/GIF jobs. The 2D studio remains an isolated local browser tool; no fake remote render capability is advertised.
- CI #489 (`51084550747`) passed Typecheck, Build and the complete standard test suite for commit `5f8156efd28233f2cb6269ccd7062ba48fda9f48`. This checks Effectory's core and workspace contract tests, not installation/build of the isolated 2D workspace or a real browser GIF export.
- Remaining: CI verification, install/build in a real browser environment, inspect playback in multiple browsers/devices, and measure GIF memory/size behavior with real artwork before raising limits or adding server-side encoding.


## MB-22 — Local interactive 3D workspace (2026-12-22)

- Added `motion-workspaces/3d`, an isolated browser workspace using Three.js 0.188.0 (MIT); no 3D dependencies enter Effectory's orchestration core.
- Added a procedural 3D hero object with PBR materials, lighting, fog, orbit controls, touch/pinch navigation, constrained camera, local PNG screenshot export, and reduced-motion handling.
- Performance safeguards cap device pixel ratio at 1.5 and the animation loop at 45 FPS. Renderer, controls, geometry and materials are disposed on unload.
- Added explicit root commands: `npm run motion:3d:install`, `npm run motion:3d:studio`, and `npm run motion:3d:build`.
- Added standard-suite contract tests for dependency isolation, controls, performance bounds, local export and cleanup.
- LUME was reviewed from its upstream repository: its package manifest currently identifies `lume@0.3.0-alpha.7` and depends on Three.js `^0.124.0`. It is MIT-licensed but is an older alpha stack; this first slice uses current Three.js directly and defers LUME integration to a compatibility spike rather than adding a legacy dependency blindly.
- The 3D workspace is a local interactive browser studio, not yet a GLTF/GLB product viewer or a background render worker. The worker does not claim Three.js/LUME jobs.
- No remote models/textures, hosted APIs, cloud rendering, GPU rental, paid service, upload or deployment configured.
- CI #501 (`51085338408`) passed Typecheck, Build and the complete standard test suite for commit `0de88195168aff189e39928f82e098fe11cb89dc`. The core CI validates the workspace contract tests, but does not install/build the isolated Three.js workspace or execute a WebGL browser session.
- Remaining: CI verification, real workspace install/build on a browser-capable machine, test touch and WebGL on target mobile devices, then add a GLTF/GLB import pipeline and assess LUME compatibility.


## MB-23 — Local 3D Asset Engine (2026-12-22)

- Extended `motion-workspaces/3d` with Three.js `GLTFLoader` for local GLB/GLTF model import.
- GLB is self-contained; GLTF can be imported with its referenced local BIN and texture files selected in the same file picker. A URL modifier maps only selected local companions and blocks remote, absolute and unselected external resource requests.
- Added conservative import limits: exactly one model, up to 32 files, 50 MiB total, supported image/BIN companion extensions, 1,000 meshes and 2,000,000 vertices. Duplicate filenames and unsupported extensions are rejected. Import only trusted files; these limits reduce but do not eliminate malformed-asset risk.
- Added automatic object framing, compatible material color/metalness/roughness controls, local PNG export, and resource disposal when replacing or unloading an asset.
- Material changes affect only the in-memory preview; the original asset is not rewritten or exported as modified GLB.
- Added source-level contract tests for file bounds, local-only dependency resolution, UI wiring and resource cleanup. Added them to the standard Effectory test suite.
- No server upload, remote asset URL, hosted API, cloud compute, GPU rental, paid service or deployment configured. The background worker does not claim GLTF import or Three.js render jobs.
- CI #519 (`51086772126`) passed Typecheck, Build and the complete standard test suite for commit `6d38642d06e8a11a7c60a67a049661f82e3d0d40`. This verifies the Effectory core and static workspace contract tests, not installation/build of the isolated Three.js workspace or loading a real GLB/GLTF file.
- Remaining: CI verification, build/install the isolated 3D workspace on a real host, validate representative GLB and GLTF+BIN+texture files, test WebGL on target mobile devices, and measure load-time/memory behavior before adjusting limits.


## MB-24 — OSINT foundation expansion and DeepSeek provider evaluation (2026-12-22)

- Expanded `src/osint/catalog.ts` from one directory link to 13 curated reference resources across general catalogs, domain/attack-surface discovery, public web collection, username presence, metadata forensics, authorized mobile forensics, defensive threat intelligence and public blockchain data.
- Every resource remains reference-only (`human_resource` / `human_ui`); no linked package was installed, no API credentials added, no active scan or external service invoked.
- Added `src/osint/evidence.ts`: bounded public HTTPS evidence records, source/time provenance, canonical SHA-256 content hashes, and a cautious corroboration heuristic based on distinct source hostnames. The heuristic never labels a claim fact-verified.
- Added catalog/evidence tests and included them in the standard suite. Privacy/scope warnings explicitly cover username searches, mobile forensics, domain scans and blockchain wallet attribution.
- Added `docs/OSINT_ARCHITECTURE.md` documenting implemented foundation, remaining gaps and staged implementation plan. **OSINT is not complete**: no live source connectors, case/scope approval workflow, entity graph, timeline, geolocation pipeline or analyst UI yet.
- Added `docs/DEEPSEEK_INTEGRATION.md` with official API capabilities, current model IDs, possible Effectory roles, tool-call validation, cost and privacy controls. DeepSeek remains documented/catalog-only: no runtime profile, adapter, key or API call.
- Official DeepSeek docs reviewed: model pricing, Responses API, Chat Completions, JSON output, model safety and 2026-12-14 changelog. API usage is token-priced; do not mark as zero-cost or add to the zero-cost allowlist.
- Verified CI #530 (`51096332497`) for commit `c36f26f8147c16c490e2fcb38c90edc359f386ca`: Typecheck, Build and the complete standard Tests step passed. This validates Effectory core tests and OSINT catalog/evidence contracts, not live OSINT collection or isolated tool installation.\n- Remaining: CI, then MB-25 case/scope approval and audit workflow; subsequent read-only adapters must be separately reviewed and explicitly authorized.


## MB-25 — OSINT case scope and approval prototype (2026-12-22)

- Added `src/osint/cases.ts`: OSINT case drafts with purpose, subject type, authorization basis/evidence reference, allowed domains, allowed collection methods and expiry.
- Collection eligibility is false until an operator explicitly approves the case. Domain targets require an exact allowed root domain; subdomains are accepted only beneath that root. Unapproved methods, expired cases and revoked cases are blocked.
- Local metadata/device forensics cannot be authorized by a public-interest basis alone; ownership or explicit permission is required.
- Added create/approve/revoke audit events and defensive copies. Added tests for expiry, scope escape, method denial, consent boundaries and revocation.
- This is currently an in-memory prototype only: no authenticated HTTP endpoints, durable storage, scheduler or live collection adapters. It does not execute scans or contact sources.
- Verified CI #533 (`51096711828`) for commit `370ed9d5f26063f74463b74e9090b4012f2cb5b4`: Typecheck, Build and complete standard Tests passed, including case/scope approval and revocation tests. This is a local in-memory prototype; it does not verify live OSINT collection.\n- Remaining: typecheck/build/tests; then durable case history and authenticated API, followed by one passive source adapter behind existing permission and cost gates.


## MB-26 — Authenticated OSINT case API (2026-12-22)

- Added authenticated, no-store routes: `GET /api/osint/catalog`, `GET /api/osint/cases`, `POST /api/osint/cases`, `GET /api/osint/cases/:caseId`, `POST /approve`, `POST /revoke` and `POST /collection-check`.
- API exposes the 13-resource reference catalog, creates draft cases, requires explicit approval before a positive collection preflight, enforces allowed method/domain scope, and immediately blocks revoked/expired cases.
- Collection-check is a permission preflight only; it does not invoke tools or collect data.
- Audit currently identifies the shared authenticated API token, not an individual operator. Case storage remains in-memory and is lost on restart; durable integrity-protected storage is still required.
- Added Fastify injection tests for authentication, no-store, catalog, case lifecycle, in/out-of-scope checks and revocation.
- Verified CI #541 (`51097147945`) for commit `48fc8f306f78fc66a51219ef98023fb837a08549`: Typecheck, Build and complete standard Tests passed, including authenticated OSINT API tests. This does not verify durable storage or live source collection.\n- Remaining: typecheck/build/tests; durable case/audit persistence and per-operator identity; then a single passive source connector with strict permissions/cost gates.


## MB-27 — Public-web OSINT routing through Firecrawl (2026-12-22)

- Firecrawl now declares `osint-research` and `surface-web-osint` alongside web search/scrape. OSINT requests can be routed to its existing Search operation with a public-source research prefix and bounded result limit.
- Added a source-controlled local input-contract attestation for `firecrawl.osint-search.input-contract.v1`; registry tests verify identity-scoped attestation and that revoking web-search does not revoke the OSINT contract.
- Routing remains subject to existing operator `invoke_tool` grant, configured provider and explicit cost-policy allowlist. No live search, API request, provider credit or external source access occurred in tests.
- Scope: public-web search only. It is not a connector to SpiderFoot, Amass, Sherlock, MVT, MISP or Blockscout; it does not access private accounts, non-indexed private data or dark-web markets.
- Verified CI #553 (`51097685631`) for commit `4fee1ceaa1ad1a3662650e55a8dfe2a2ba497135`: Typecheck, Build and complete standard Tests passed.
- Remaining: durable OSINT case/audit persistence, per-operator identity, per-case source capture and citation validation, then separately reviewed read-only adapters for selected catalog tools.
