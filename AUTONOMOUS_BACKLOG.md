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
- [ ] MB-11 :: Make participant eligibility use the same zero-cost evidence rules as the universal registry; reject mismatched evidence even when an ID is allowlisted and the cost status appears free. Extend the audit to explicit identity attestation, operation grants and runtime availability without treating configured credentials as proof of provider health.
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
