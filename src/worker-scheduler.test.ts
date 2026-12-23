import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryTaskStore } from "./task-store.js";
import { WorkerScheduler, type SchedulerWorker } from "./worker-scheduler.js";

const worker = (overrides: Partial<SchedulerWorker> = {}): SchedulerWorker => ({
  id: "worker-a", provider: "Provider A", model: "model-a", capabilities: ["text", "review"],
  enabled: true, availability: "available", costStatus: "free_verified", maxConcurrency: 1,
  ...overrides
});
const request = (taskId: string, key = taskId) => ({
  taskId, requiredCapabilities: ["text"], idempotencyKey: key,
  budgetMode: "zero_cost" as const, maxSpend: 0, spent: 0, currency: "EUR"
});

test("scheduler leases eligible zero-cost workers and completes exactly once", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-1", type: "task_created", payload: {} });
  const scheduler = new WorkerScheduler(store, [worker()]);
  const result = await scheduler.acquire(request("task-1"));
  assert.equal(result.status, "leased");
  assert.equal(result.lease?.attempt, 1);
  assert.equal((await scheduler.acquire(request("task-1"))).status, "already_active");
  const completed = await scheduler.complete(result.lease!.leaseId);
  assert.equal(completed.status, "completed");
  await assert.rejects(() => scheduler.complete(result.lease!.leaseId), /not active/);
});

test("scheduler enforces worker capacity across tasks", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-a", type: "task_created", payload: {} });
  await store.appendEvent({ taskId: "task-b", type: "task_created", payload: {} });
  const scheduler = new WorkerScheduler(store, [worker({ maxConcurrency: 1 })]);
  assert.equal((await scheduler.acquire(request("task-a"))).status, "leased");
  const blocked = await scheduler.acquire(request("task-b"));
  assert.equal(blocked.status, "no_eligible_worker");
  assert.equal(blocked.rejectedWorkers[0].reason, "capacity_exhausted");
});

test("concurrent acquire calls cannot double-lease the same task in one scheduler", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-race", type: "task_created", payload: {} });
  const scheduler = new WorkerScheduler(store, [worker()]);
  const [a, b] = await Promise.all([scheduler.acquire(request("task-race")), scheduler.acquire(request("task-race"))]);
  assert.deepEqual([a.status, b.status].sort(), ["already_active", "leased"]);
  assert.equal((await store.getEvents("task-race")).filter(e => e.type === "worker_lease_created").length, 1);
});

test("zero-cost policy rejects paid, unknown, unavailable and capability-mismatched workers", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-policy", type: "task_created", payload: {} });
  const scheduler = new WorkerScheduler(store, [
    worker({ id: "paid", costStatus: "paid" }),
    worker({ id: "unknown", costStatus: "unknown" }),
    worker({ id: "offline", availability: "unavailable" }),
    worker({ id: "wrong-capability", capabilities: ["image"] })
  ]);
  const result = await scheduler.acquire(request("task-policy"));
  assert.equal(result.status, "no_eligible_worker");
  assert.equal(result.rejectedWorkers.length, 4);
  assert.ok(result.rejectedWorkers.some(item => item.reason === "not_verified_zero_cost"));
});

test("failed lease schedules bounded retry then dead-letters the task", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-retry", type: "task_created", payload: {} });
  const scheduler = new WorkerScheduler(store, [worker()]);
  const first = await scheduler.acquire({ ...request("task-retry", "attempt-1"), maxAttempts: 2 });
  await scheduler.fail(first.lease!.leaseId, "quota exhausted", 2);
  const second = await scheduler.acquire({ ...request("task-retry", "attempt-2"), maxAttempts: 2 });
  assert.equal(second.lease?.attempt, 2);
  await scheduler.fail(second.lease!.leaseId, "provider unavailable", 2);
  const third = await scheduler.acquire({ ...request("task-retry", "attempt-3"), maxAttempts: 2 });
  assert.equal(third.status, "retry_exhausted");
  const events = await store.getEvents("task-retry");
  assert.equal(events.filter(e => e.type === "worker_retry_scheduled").length, 1);
  assert.equal(events.filter(e => e.type === "worker_dead_letter").length, 1);
});

test("expired leases are recovered and made eligible for a new attempt", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-expire", type: "task_created", payload: {} });
  let now = Date.parse("2026-12-22T12:00:00.000Z");
  const scheduler = new WorkerScheduler(store, [worker()], () => now);
  const first = await scheduler.acquire({ ...request("task-expire", "expired-1"), leaseDurationMs: 1_000 });
  now += 2_000;
  const recovered = await scheduler.recoverExpired();
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].status, "expired");
  const second = await scheduler.acquire(request("task-expire", "expired-2"));
  assert.equal(second.status, "leased");
  assert.equal(second.lease?.attempt, 2);
  assert.equal(first.lease?.workerId, second.lease?.workerId);
});

test("invalid budgets and duplicate idempotency keys fail closed", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-idem", type: "task_created", payload: {} });
  const scheduler = new WorkerScheduler(store, [worker()]);
  const first = await scheduler.acquire(request("task-idem", "unique"));
  await scheduler.complete(first.lease!.leaseId);
  await assert.rejects(() => scheduler.acquire(request("task-idem", "unique")), /idempotencyKey/);
  await assert.rejects(() => scheduler.acquire({ ...request("task-idem", "bad-budget"), budgetMode: "zero_cost", maxSpend: 1 }), /zero_cost/);
});

test("scheduler rejects duplicate worker IDs", () => {
  assert.throws(() => new WorkerScheduler(new InMemoryTaskStore(), [worker(), worker()]), /unique/);
});


test("capped mode admits paid workers only with a known estimate inside the ceiling", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-capped", type: "task_created", payload: {} });
  const scheduler = new WorkerScheduler(store, [
    worker({ id: "paid-within", costStatus: "paid", estimatedCost: 2, currency: "EUR" }),
    worker({ id: "paid-over", costStatus: "paid", estimatedCost: 20, currency: "EUR" }),
    worker({ id: "paid-unknown", costStatus: "paid" }),
    worker({ id: "currency-mismatch", costStatus: "paid", estimatedCost: 1, currency: "USD" })
  ]);
  const result = await scheduler.acquire({
    ...request("task-capped", "capped-key"), budgetMode: "capped", maxSpend: 5, spent: 1
  });
  assert.equal(result.status, "leased");
  assert.equal(result.lease?.workerId, "paid-within");
  assert.deepEqual(result.rejectedWorkers.map(item => item.workerId).sort(), ["currency-mismatch", "paid-over", "paid-unknown"]);
});


test("terminal tasks cannot receive another worker lease", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-terminal", type: "task_created", payload: {} });
  await store.appendEvent({ taskId: "task-terminal", type: "task_completed", payload: {} });
  const scheduler = new WorkerScheduler(store, [worker()]);
  const result = await scheduler.acquire(request("task-terminal"));
  assert.equal(result.status, "task_terminal");
  assert.equal((await store.getEvents("task-terminal")).filter(e => e.type === "worker_lease_created").length, 0);
});

test("scheduler validates an unexpired active lease for the assigned worker", async () => {
  const store = new InMemoryTaskStore();
  const scheduler = new WorkerScheduler(store, [worker()]);
  const acquired = await scheduler.acquire({
    taskId: "lease-guard", requiredCapabilities: ["reasoning"], idempotencyKey: "lease-guard-1",
    budgetMode: "zero_cost", maxSpend: 0, spent: 0, currency: "EUR"
  });
  assert.equal(acquired.status, "leased");
  assert.equal(await scheduler.hasActiveLease("lease-guard", "worker-a"), true);
  assert.equal(await scheduler.hasActiveLease("lease-guard", "worker-b"), false);
});
