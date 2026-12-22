import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryTaskStore } from "./task-store.js";
import { collectAgentPerformanceHistory } from "./performance-history.js";

test("performance history counts generation outcomes, not participant selections or reviews", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-1", type: "task_created", payload: {} });
  await store.appendEvent({ taskId: "task-1", type: "participant_selection", payload: {
    participants: [{ agentId: "selected-only" }]
  } });
  await store.appendEvent({ taskId: "task-1", type: "generation_results_recorded", payload: {
    results: [
      { agent: "alpha", status: "ok", phase: "generation", durationMs: 120 },
      { agent: "beta", status: "quota_exhausted", phase: "generation", durationMs: 20 },
      { agent: "selected-only", status: "inactive", phase: "generation" }
    ]
  } });
  await store.appendEvent({ taskId: "task-1", type: "peer_review_results_recorded", payload: {
    results: [{ agent: "alpha", status: "error", durationMs: 1 }]
  } });

  const history = await collectAgentPerformanceHistory(store);
  assert.equal(history.tasksAnalyzed, 1);
  assert.equal(history.source, "process_memory_or_custom");
  assert.deepEqual(history.byAgent.alpha, {
    agentId: "alpha", attempts: 1, successes: 1, failures: 0,
    successRate: 1, meanLatencyMs: 120, latencySamples: 1,
    lastObservedAt: history.byAgent.alpha.lastObservedAt
  });
  assert.equal(history.byAgent.beta.successRate, 0);
  assert.equal(history.byAgent.beta.meanLatencyMs, undefined);
  assert.equal(history.byAgent["selected-only"].attempts, 1);
});

test("performance history aggregates one observation per agent per task and ignores malformed results", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-a", type: "generation_results_recorded", payload: {
    results: [{ agent: "alpha", status: "error", durationMs: 10 }]
  } });
  await store.appendEvent({ taskId: "task-b", type: "generation_results_recorded", payload: {
    results: [
      { agent: "alpha", status: "ok", durationMs: 30 },
      { agent: "alpha", status: "ok", durationMs: 50 },
      { agent: "bad", status: "invented_status", durationMs: 1 },
      null
    ]
  } });
  const history = await collectAgentPerformanceHistory(store);
  assert.equal(history.byAgent.alpha.attempts, 2);
  assert.equal(history.byAgent.alpha.successes, 1);
  assert.equal(history.byAgent.alpha.failures, 1);
  assert.equal(history.byAgent.alpha.successRate, 0.5);
  assert.equal(history.byAgent.alpha.meanLatencyMs, 50);
  assert.equal(history.byAgent.alpha.latencySamples, 1);
  assert.equal(history.byAgent.bad, undefined);
});

test("performance history bounds the number of tasks inspected", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "old", type: "generation_results_recorded", payload: {
    results: [{ agent: "alpha", status: "ok", durationMs: 1 }]
  } });
  await store.appendEvent({ taskId: "new", type: "generation_results_recorded", payload: {
    results: [{ agent: "beta", status: "ok", durationMs: 2 }]
  } });
  const history = await collectAgentPerformanceHistory(store, 1);
  assert.equal(history.tasksAnalyzed, 1);
  assert.equal(Object.keys(history.byAgent).length, 1);
});

test("performance history is withheld from scoring until three attempts exist", async () => {
  const { performanceEvidenceForScoring } = await import("./performance-history.js");
  assert.equal(performanceEvidenceForScoring(undefined), undefined);
  assert.equal(performanceEvidenceForScoring({
    agentId: "alpha", attempts: 2, successes: 2, failures: 0,
    successRate: 1, meanLatencyMs: 10, latencySamples: 2, lastObservedAt: "2026-12-22T00:00:00.000Z"
  }), undefined);
  assert.deepEqual(performanceEvidenceForScoring({
    agentId: "alpha", attempts: 3, successes: 2, failures: 1,
    successRate: 2 / 3, meanLatencyMs: 20, latencySamples: 2, lastObservedAt: "2026-12-22T00:00:00.000Z"
  }), { successRate: 2 / 3, meanLatencyMs: 20 });
});
