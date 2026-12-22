import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryTaskStore } from "./task-store.js";
import { getLatestTaskCheckpoint, handoffTask, recordProviderQuotaExhausted, resumeTask, saveTaskCheckpoint, type TaskCheckpoint } from "./task-continuity.js";
function checkpoint(): TaskCheckpoint {
  return {
    schemaVersion: 1, taskId: "continuity-1", revision: 1, objective: "Build and test a feature",
    acceptanceCriteria: ["tests pass"], currentStep: "write tests", completedSteps: ["design API"],
    pendingSteps: ["write tests", "implement", "validate"],
    decisions: [{ decision: "Use provider-neutral state", rationale: "Workers must be substitutable", evidence: ["architecture note"] }],
    assumptions: ["No paid calls"], artifacts: [{ name: "plan", uri: "artifact://plan-v1" }],
    changedFiles: ["src/example.ts"], tests: [{ name: "baseline", status: "passed" }],
    openRisks: ["No live provider adapter configured"], permissions: ["read repository"],
    budget: { mode: "zero_cost", maxSpend: 0, currency: "EUR", spent: 0 },
    providerState: { workerId: "worker-a", provider: "Provider A", model: "model-a", status: "quota_exhausted" },
    status: "in_progress", nextAction: "Write the unit tests", updatedAt: new Date(0).toISOString()
  };
}
test("checkpoint persists, validates revisions and resumes on a different worker", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "continuity-1", type: "task_created", payload: { objective: "Build and test a feature" } });
  const first = await saveTaskCheckpoint(store, checkpoint());
  assert.equal((await getLatestTaskCheckpoint(store, "continuity-1"))?.revision, 1);
  const handoff = await handoffTask(store, "continuity-1", "worker-b", "quota_exhausted");
  assert.equal(handoff.checkpoint.nextAction, "Write the unit tests");
  const resumed = await resumeTask(store, handoff, "Provider B", "model-b");
  assert.equal(resumed.revision, 2);
  assert.equal(resumed.providerState.workerId, "worker-b");
  assert.deepEqual(resumed.completedSteps, first.completedSteps);
  assert.deepEqual(resumed.decisions, first.decisions);
  assert.equal(resumed.nextAction, first.nextAction);
  assert.equal((await store.getEvents("continuity-1")).at(-1)?.type, "worker_resumed");
});
test("checkpoint revision cannot skip or overwrite a previous revision", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "continuity-1", type: "task_created", payload: {} });
  await saveTaskCheckpoint(store, checkpoint());
  await assert.rejects(() => saveTaskCheckpoint(store, { ...checkpoint(), revision: 3 }), /increment by exactly one/);
});
test("handoff rejects same worker, missing checkpoint and completed tasks", async () => {
  const store = new InMemoryTaskStore();
  await assert.rejects(() => handoffTask(store, "missing", "worker-b", "manual"), /no saved checkpoint/);
  await store.appendEvent({ taskId: "continuity-1", type: "task_created", payload: {} });
  await saveTaskCheckpoint(store, checkpoint());
  await assert.rejects(() => handoffTask(store, "continuity-1", "worker-a", "manual"), /must differ/);
  const done = { ...checkpoint(), status: "completed" as const };
  await saveTaskCheckpoint(store, { ...done, revision: 2 });
  await assert.rejects(() => handoffTask(store, "continuity-1", "worker-b", "manual"), /completed task/);
});
test("zero-cost policy rejects spend and quota exhaustion is auditable", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "continuity-1", type: "task_created", payload: {} });
  await assert.rejects(() => saveTaskCheckpoint(store, { ...checkpoint(), budget: { mode: "zero_cost", maxSpend: 1, currency: "EUR", spent: 0 } }), /maxSpend=0/);
  await recordProviderQuotaExhausted(store, "continuity-1", "worker-a", "2026-12-23T00:00:00Z");
  assert.equal((await store.getEvents("continuity-1")).at(-1)?.type, "provider_quota_exhausted");
});
