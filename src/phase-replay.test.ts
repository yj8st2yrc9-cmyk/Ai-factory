import test from "node:test";
import assert from "node:assert/strict";
import { AgentGateway } from "./agent-gateway.js";
import { UniversalRegistry, type ProviderAdapter } from "./universal-registry.js";
import { InMemoryTaskStore } from "./task-store.js";
import { saveTaskCheckpoint } from "./task-continuity.js";
import { replayNextPhase } from "./phase-replay.js";
import { WorkerScheduler } from "./worker-scheduler.js";
import { createArtifact } from "./meta-decision.js";

function adapter(id: string, output: string, costStatus: "operator_attested_zero_cost" | "paid" = "operator_attested_zero_cost"): ProviderAdapter {
  return {
    descriptor: { id, name: id, kind: "model_agent", capabilities: ["reasoning", "coding", "review"],
      transport: "http_api", costStatus, costEvidence: costStatus === "paid" ? "unknown" : "operator_allowlist",
      configured: true, enabled: true, availability: "available", operationGrants: ["generate", "review", "improve"],
      sideEffectClass: "read_only", dataRegion: "unknown", retention: "unknown", policyNotes: [] },
    generate: async () => ({ content: output }),
    review: async () => ({ content: output }),
    improve: async () => ({ content: output })
  };
}
async function seeded(phase = "generation") {
  const store = new InMemoryTaskStore();
  const taskId = "replay-" + phase;
  await store.appendEvent({ taskId, type: "task_created", payload: {
    brief: { objective: "Resume the interrupted Effectory task safely." }
  } });
  await saveTaskCheckpoint(store, {
    schemaVersion: 1, taskId, revision: 1, objective: "Resume the interrupted Effectory task safely.",
    acceptanceCriteria: ["preserve history", "persist replay output"], currentStep: phase,
    completedSteps: [], pendingSteps: phase === "meta_decision" ? ["meta_decision", "validation"] : phase === "validation" ? ["validation"] : [phase, "meta_decision", "validation"],
    decisions: [], assumptions: [], artifacts: [], changedFiles: [], tests: [], openRisks: [],
    permissions: ["zero cost only"], budget: { mode: "zero_cost", maxSpend: 0, currency: "EUR", spent: 0 },
    providerState: { workerId: "worker-1", agentId: "agent-1", provider: "provider-1", model: "model-1", status: "available" },
    status: "in_progress", nextAction: "Replay " + phase, updatedAt: new Date(0).toISOString()
  });
  return { store, taskId };
}

test("replay executes only the first pending phase and persists output before advancing checkpoint", async () => {
  const { store, taskId } = await seeded();
  const registry = new UniversalRegistry(["provider-1"]);
  registry.register(adapter("provider-1", "## Evidence\nReplay output.\n## Assumptions\nNone.\n## Risks\nNone.\n## Validation\nNot run."));
  const result = await replayNextPhase(store, new AgentGateway(registry, store), taskId);
  assert.equal(result.status, "replayed");
  if (result.status !== "replayed") return;
  assert.equal(result.phase, "generation");
  assert.equal(result.checkpoint.revision, 2);
  assert.equal(result.checkpoint.currentStep, "meta_decision");
  assert.deepEqual(result.checkpoint.completedSteps, ["generation"]);
  const events = await store.getEvents(taskId);
  const outputIndex = events.findIndex(event => event.type === "phase_replay_output_recorded");
  const checkpointIndex = events.findIndex(event => event.type === "checkpoint_saved" &&
    (event.payload as any).checkpoint.revision === 2);
  assert.ok(outputIndex >= 0 && checkpointIndex > outputIndex);
});

test("replay never retries an ambiguous in-flight attempt for the same checkpoint", async () => {
  const { store, taskId } = await seeded();
  await store.appendEvent({ taskId, type: "phase_replay_started", payload: {
    phase: "generation", checkpointRevision: 1, providerId: "provider-1"
  } });
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "blocked");
  if (result.status === "blocked") assert.match(result.reason, /manual inspection/);
});

test("replay is hard-scoped to the checkpoint provider and fails closed on paid providers", async () => {
  const { store, taskId } = await seeded();
  const registry = new UniversalRegistry(["provider-1"]);
  registry.register(adapter("provider-1", "must not run", "paid"));
  const result = await replayNextPhase(store, new AgentGateway(registry, store), taskId);
  assert.equal(result.status, "failed");
  assert.equal((await store.getEvents(taskId)).some(event => event.type === "phase_replay_output_recorded"), false);
});

test("replay runs deterministic Meta and validation phases without a provider call", async () => {
  const { store, taskId } = await seeded("meta_decision");
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "replayed");
  if (result.status === "replayed") assert.equal(result.phase, "meta_decision");
  assert.equal((await store.getEvents(taskId)).some(event => event.type === "agent_execution_started"), false);
});

test("replay advances from a durably recorded output without calling the provider again", async () => {
  const { store, taskId } = await seeded();
  await store.appendEvent({ taskId, type: "phase_replay_started", payload: {
    phase: "generation", checkpointRevision: 1, providerId: "provider-1"
  } });
  await store.appendEvent({ taskId, type: "phase_replay_output_recorded", payload: {
    phase: "generation", checkpointRevision: 1, agentId: "agent-1", providerId: "provider-1", workerId: "worker-1", content: "already persisted"
  } });
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "replayed");
  if (result.status === "replayed") {
    assert.equal(result.output, "already persisted");
    assert.equal(result.checkpoint.revision, 2);
    assert.equal(result.checkpoint.currentStep, "meta_decision");
  }
  assert.equal((await store.getEvents(taskId)).filter(event => event.type === "agent_execution_started").length, 0);
});

test("Meta replay reconstructs original artifacts and persists a deterministic decision", async () => {
  const { store, taskId } = await seeded("meta_decision");
  const { createArtifact } = await import("./meta-decision.js");
  const artifact = createArtifact({
    agent: "provider-1", provider: "provider-1", status: "ok", phase: "generation",
    content: [
      "## Evidence", "The requested plan is directly addressed with a concrete and actionable approach.",
      "## Assumptions", "The available project details are assumed to be accurate.",
      "## Risks", "The main risks are implementation errors and incomplete information.",
      "## Validation", "The plan requires independent verification and tests before release.",
      "## Recommendations", "Step 1: implement the plan. Step 2: verify the result."
    ].join("\\n\\n")
  }, "generation");
  await store.appendEvent({ taskId, type: "generation_results_recorded", payload: { originalArtifacts: [artifact] } });
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "replayed");
  const events = await store.getEvents(taskId);
  assert.equal(events.some(event => event.type === "meta_decision_completed"), true);
  assert.equal(events.some(event => event.type === "validation_completed"), true);
  const latest = (await import("./task-continuity.js")).getLatestTaskCheckpoint;
  const checkpoint = await latest(store, taskId);
  assert.equal(checkpoint?.currentStep, "validation");
  assert.equal(checkpoint?.artifacts.length, 1);
});

test("Meta replay restores the persisted decision and artifact refs after a checkpoint-save interruption", async () => {
  const { store, taskId } = await seeded("meta_decision");
  const { createArtifact } = await import("./meta-decision.js");
  const artifact = createArtifact({
    agent: "provider-1", provider: "provider-1", status: "ok", phase: "generation",
    content: "## Evidence\\nEvidence.\\n## Assumptions\\nAssumptions.\\n## Risks\\nRisks.\\n## Validation\\nValidation."
  }, "generation");
  await store.appendEvent({ taskId, type: "meta_decision_completed", payload: {
    metaDecision: { status: "recommended", recommendedArtifactId: artifact.id, policy: "test policy", caveat: "test caveat" },
    artifacts: [artifact], artifactValidation: { valid: 1, total: 1 }
  } });
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "replayed");
  const checkpoint = await (await import("./task-continuity.js")).getLatestTaskCheckpoint(store, taskId);
  assert.equal(checkpoint?.artifacts.length, 1);
  assert.equal(checkpoint?.decisions.some(item => item.decision.includes(artifact.id)), true);
  assert.equal(checkpoint?.currentStep, "validation");
});

test("Validation replay finalizes only after a persisted Meta decision", async () => {
  const { store, taskId } = await seeded("validation");
  await store.appendEvent({ taskId, type: "meta_decision_completed", payload: {
    metaDecision: { status: "no_valid_candidate" }, artifacts: []
  } });
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "replayed");
  const events = await store.getEvents(taskId);
  assert.equal(events.some(event => event.type === "task_completed"), true);
  const checkpoint = await (await import("./task-continuity.js")).getLatestTaskCheckpoint(store, taskId);
  assert.equal(checkpoint?.status, "completed");
  assert.equal(checkpoint?.pendingSteps.length, 0);
});

test("Validation replay refuses to finalize when Meta decision is absent", async () => {
  const { store, taskId } = await seeded("validation");
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "blocked");
  assert.equal((await store.getEvents(taskId)).some(event => event.type === "task_completed"), false);
});

test("replay repairs a completed checkpoint missing its terminal task event", async () => {
  const { store, taskId } = await seeded("validation");
  await store.appendEvent({ taskId, type: "meta_decision_completed", payload: {
    metaDecision: { status: "no_valid_candidate" }, artifacts: [], artifactValidation: { valid: 0, total: 0 }
  } });
  await saveTaskCheckpoint(store, {
    schemaVersion: 1, taskId, revision: 2, objective: "Resume the interrupted Effectory task safely.",
    acceptanceCriteria: ["preserve history"], currentStep: "completed", completedSteps: ["validation"],
    pendingSteps: [], decisions: [], assumptions: [], artifacts: [], changedFiles: [], tests: [], openRisks: [],
    permissions: ["zero cost only"], budget: { mode: "zero_cost", maxSpend: 0, currency: "EUR", spent: 0 },
    providerState: { workerId: "worker-1", agentId: "agent-1", provider: "provider-1", model: "model-1", status: "available" },
    status: "completed", nextAction: "Task finalized", updatedAt: new Date().toISOString()
  });
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "replayed");
  assert.equal((await store.getEvents(taskId)).filter(event => event.type === "task_completed").length, 1);
});


test("replay blocks rather than conflating logical agent, worker and provider identities", async () => {
  const { store, taskId } = await seeded();
  const checkpoint = await (await import("./task-continuity.js")).getLatestTaskCheckpoint(store, taskId);
  assert.ok(checkpoint);
  const { saveTaskCheckpoint } = await import("./task-continuity.js");
  await saveTaskCheckpoint(store, { ...checkpoint!, revision: checkpoint!.revision + 1,
    providerState: { workerId: "worker-1", provider: "provider-1", model: "model-1", status: "available" } });
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(["provider-1"]), store), taskId);
  assert.equal(result.status, "blocked");
  if (result.status === "blocked") assert.match(result.reason, /logical agent identity/);
  assert.equal((await store.getEvents(taskId)).some(event => event.type === "phase_replay_started"), false);
});


test("end-to-end replay completes generation, peer review, improvement, final review, Meta and validation under one active lease", async () => {
  const { store, taskId } = await seeded("generation");
  const initialCheckpoint = await (await import("./task-continuity.js")).getLatestTaskCheckpoint(store, taskId);
  assert.ok(initialCheckpoint);
  await saveTaskCheckpoint(store, { ...initialCheckpoint!, revision: initialCheckpoint!.revision + 1,
    pendingSteps: ["generation", "peer_review", "cross_improvement", "post_improvement_review", "meta_decision", "validation"] });
  const generationContent = [
    "## Evidence", "The implementation plan addresses the objective with a concrete and testable sequence.",
    "## Assumptions", "The supplied task requirements accurately describe the intended behavior.",
    "## Risks", "Integration defects and missing runtime configuration remain possible.",
    "## Validation", "The proposed checks must run before release.",
    "## Recommendations", "Implement the smallest safe change, then run typecheck, build and tests."
  ].join("\\n\\n");
  const improvementContent = [
    "## Evidence", "The improved plan adds explicit failure handling and durable checkpoints.",
    "## Assumptions", "The task requirements remain unchanged.",
    "## Risks", "Provider availability and persistent storage remain operational dependencies.",
    "## Validation", "Run the complete test suite and inspect persisted task events.",
    "## Recommendations", "Keep provider calls zero-cost and preserve audit records."
  ].join("\\n\\n");
  const generationArtifact = createArtifact({
    agent: "agent-1", provider: "provider-1", status: "ok", phase: "generation", content: generationContent
  }, "generation");
  const reviewOutput = JSON.stringify({ reviews: [{
    targetArtifactId: generationArtifact.id, criterionAssessments: [{
      criterion: "preserve history", status: "met", reason: "The plan explicitly preserves durable task history."
    }], unsupportedClaims: [], criticalFindings: [], confidence: 0.9
  }] });
  const registry = new UniversalRegistry(["provider-1"]);
  registry.register({
    ...adapter("provider-1", generationContent),
    generate: async () => ({ content: generationContent }),
    review: async () => ({ content: reviewOutput }),
    improve: async () => ({ content: improvementContent })
  });
  const scheduler = new WorkerScheduler(store, [{
    id: "worker-1", provider: "provider-1", model: "test-model",
    capabilities: ["reasoning", "coding", "review"], enabled: true, availability: "available",
    costStatus: "operator_attested_zero_cost", currency: "EUR", maxConcurrency: 1
  }]);
  const lease = await scheduler.acquire({
    taskId, requiredCapabilities: ["reasoning", "coding", "review"],
    idempotencyKey: "e2e-replay-" + taskId, budgetMode: "zero_cost",
    maxSpend: 0, spent: 0, currency: "EUR"
  });
  assert.equal(lease.status, "leased");
  assert.equal(await scheduler.hasActiveLease(taskId, "worker-1"), true);

  const gateway = new AgentGateway(registry, store);
  const expectedPhases = ["generation", "peer_review", "cross_improvement", "post_improvement_review", "meta_decision", "validation"];
  for (const phase of expectedPhases) {
    const result = await replayNextPhase(store, gateway, taskId);
    assert.equal(result.status, "replayed", phase + ": " + (result.status === "blocked" || result.status === "failed" ? result.reason : ""));
    if (result.status === "replayed") assert.equal(result.phase, phase);
  }

  const checkpoint = await (await import("./task-continuity.js")).getLatestTaskCheckpoint(store, taskId);
  const events = await store.getEvents(taskId);
  assert.equal(checkpoint?.status, "completed");
  assert.deepEqual(checkpoint?.pendingSteps, []);
  assert.deepEqual(checkpoint?.completedSteps, expectedPhases);
  assert.equal(events.filter(event => event.type === "phase_replay_output_recorded").length, 4);
  assert.equal(events.filter(event => event.type === "meta_decision_completed").length, 1);
  assert.equal(events.filter(event => event.type === "task_completed").length, 1);
  assert.equal(await scheduler.hasActiveLease(taskId, "worker-1"), true);
});
