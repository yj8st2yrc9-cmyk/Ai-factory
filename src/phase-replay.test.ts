import test from "node:test";
import assert from "node:assert/strict";
import { AgentGateway } from "./agent-gateway.js";
import { UniversalRegistry, type ProviderAdapter } from "./universal-registry.js";
import { InMemoryTaskStore } from "./task-store.js";
import { saveTaskCheckpoint } from "./task-continuity.js";
import { replayNextPhase } from "./phase-replay.js";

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
    completedSteps: [], pendingSteps: [phase, "meta_decision", "validation"],
    decisions: [], assumptions: [], artifacts: [], changedFiles: [], tests: [], openRisks: [],
    permissions: ["zero cost only"], budget: { mode: "zero_cost", maxSpend: 0, currency: "EUR", spent: 0 },
    providerState: { workerId: "worker-1", provider: "provider-1", model: "model-1", status: "available" },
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

test("replay refuses deterministic Meta and validation phases rather than fabricating a provider call", async () => {
  const { store, taskId } = await seeded("meta_decision");
  const result = await replayNextPhase(store, new AgentGateway(new UniversalRegistry(), store), taskId);
  assert.equal(result.status, "blocked");
  assert.equal((await store.getEvents(taskId)).some(event => event.type === "agent_execution_started"), false);
});

test("replay advances from a durably recorded output without calling the provider again", async () => {
  const { store, taskId } = await seeded();
  await store.appendEvent({ taskId, type: "phase_replay_started", payload: {
    phase: "generation", checkpointRevision: 1, providerId: "provider-1"
  } });
  await store.appendEvent({ taskId, type: "phase_replay_output_recorded", payload: {
    phase: "generation", checkpointRevision: 1, providerId: "provider-1", content: "already persisted"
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
