import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryTaskStore } from "./task-store.js";
import { saveTaskCheckpoint } from "./task-continuity.js";
import { WorkerScheduler, type SchedulerWorker } from "./worker-scheduler.js";
import { recoverTask } from "./recovery-manager.js";

const worker = (overrides: Partial<SchedulerWorker> = {}): SchedulerWorker => ({
  id: "worker-a", provider: "Provider A", model: "model-a", capabilities: ["reasoning", "coding"],
  enabled: true, availability: "available", costStatus: "free_verified", maxConcurrency: 1,
  ...overrides
});
async function seedTask(store: InMemoryTaskStore, taskId = "recover-1") {
  await store.appendEvent({ taskId, type: "task_created", payload: { objective: "Resume safely" } });
  await saveTaskCheckpoint(store, {
    schemaVersion: 1, taskId, revision: 1, objective: "Resume safely",
    acceptanceCriteria: ["continue from checkpoint"], currentStep: "generation",
    completedSteps: ["planning"], pendingSteps: ["generation", "review"],
    decisions: [], assumptions: [], artifacts: [], changedFiles: [], tests: [], openRisks: [],
    permissions: ["zero cost only"], budget: { mode: "zero_cost", maxSpend: 0, currency: "EUR", spent: 0 },
    providerState: { workerId: "worker-a", provider: "Provider A", model: "model-a", status: "quota_exhausted" },
    status: "in_progress", nextAction: "Continue generation", updatedAt: new Date(0).toISOString()
  });
  await store.appendEvent({ taskId, type: "provider_quota_exhausted", payload: { workerId: "worker-a", resetAt: null } });
}

test("recovery excludes quota-exhausted worker and prepares a zero-cost handoff", async () => {
  const store = new InMemoryTaskStore();
  await seedTask(store);
  const scheduler = new WorkerScheduler(store, [worker(), worker({
    id: "worker-b", provider: "Provider B", model: "model-b"
  })]);
  const result = await recoverTask(store, scheduler, "recover-1");
  assert.equal(result.status, "prepared");
  if (result.status !== "prepared") return;
  assert.equal(result.lease.workerId, "worker-b");
  assert.equal(result.checkpoint.providerState.provider, "Provider B");
  assert.equal(result.checkpoint.revision, 2);
  assert.deepEqual(result.checkpoint.completedSteps, ["planning"]);
  assert.equal(result.execution, "not_started");
  const events = await store.getEvents("recover-1");
  assert.ok(events.some(event => event.type === "worker_handoff"));
  assert.ok(events.some(event => event.type === "worker_resumed"));
});

test("recovery blocks when only paid or unknown-cost workers are available", async () => {
  const store = new InMemoryTaskStore();
  await seedTask(store);
  const scheduler = new WorkerScheduler(store, [
    worker({ id: "paid", costStatus: "paid", estimatedCost: 1, currency: "EUR" }),
    worker({ id: "unknown", costStatus: "unknown" })
  ]);
  const result = await recoverTask(store, scheduler, "recover-1");
  assert.equal(result.status, "blocked");
  if (result.status === "blocked") assert.ok(result.rejectedWorkers.length >= 2);
  const events = await store.getEvents("recover-1");
  assert.equal(events.some(event => event.type === "worker_resumed"), false);
});

test("recovery does not reopen completed tasks", async () => {
  const store = new InMemoryTaskStore();
  await seedTask(store);
  const { getLatestTaskCheckpoint } = await import("./task-continuity.js");
  const latest = await getLatestTaskCheckpoint(store, "recover-1");
  assert.ok(latest);
  await saveTaskCheckpoint(store, {
    ...latest!, revision: 2, status: "completed", currentStep: "completed", pendingSteps: [], nextAction: "No further action"
  });
  const result = await recoverTask(store, new WorkerScheduler(store, [worker()]), "recover-1");
  assert.equal(result.status, "completed");
});
