import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import { planTask } from "./planner.js";
import { InMemoryOsintCaseStore } from "./osint/cases.js";
import { InMemoryTaskStore, type TaskEventRecord, type TaskStore, type TaskSummary } from "./task-store.js";
import { saveTaskCheckpoint } from "./task-continuity.js";
import { WorkerScheduler } from "./worker-scheduler.js";

function event(id: string): TaskEventRecord {
  return {
    id, taskId: "task-a", type: "task_created", occurredAt: "2026-01-01T00:00:00.000Z",
    payload: { id }, previousHash: "0".repeat(64), hash: "a".repeat(64)
  };
}

function storeWith(events: TaskEventRecord[] = []): TaskStore {
  const tasks: TaskSummary[] = events.length ? [{
    taskId: "task-a", eventCount: events.length, createdAt: events[0].occurredAt,
    updatedAt: events[events.length - 1].occurredAt, lastEventType: events[events.length - 1].type
  }] : [];
  return {
    appendEvent: async input => ({ ...event("new"), ...input, occurredAt: new Date().toISOString(), previousHash: "0".repeat(64), hash: "a".repeat(64) }),
    getEvents: async taskId => taskId === "task-a" ? events.map(item => structuredClone(item)) : [],
    listTasks: async () => structuredClone(tasks)
  };
}

const auth = { authorization: "Bearer test-token" };

test("health route remains public", async () => {
  const app = createApp({ apiToken: "test-token", logger: false });
  try {
    const response = await app.inject({ method: "GET", url: "/health" });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().status, "ok");
  } finally { await app.close(); }
});

test("Radar API is authenticated and returns paper-only tape metrics", async () => {
  const app = createApp({ apiToken: "test-token", logger: false });
  try {
    const denied = await app.inject({ method: "GET", url: "/api/finance/radar" });
    assert.equal(denied.statusCode, 401);
    const response = await app.inject({ method: "GET", url: "/api/finance/radar", headers: auth });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    const body = response.json();
    assert.equal(body.tab, "Radar");
    assert.equal(body.execution, "none");
    assert.equal(body.latestAssessment.contractVersion, "mehy.assessment.v1");
    assert.equal(body.replay.metrics.hitRate !== undefined, true);
    assert.deepEqual(body.orders, []);
  } finally { await app.close(); }
});

test("Radar page is public, Italian and read-only", async () => {
  const app = createApp({ apiToken: "test-token", logger: false });
  try {
    const page = await app.inject({ method: "GET", url: "/radar" });
    assert.equal(page.statusCode, 200);
    assert.match(page.headers["content-type"] ?? "", /text\/html/);
    assert.match(page.body, /Solo simulazione - nessun ordine reale/);
    assert.match(page.body, /Feed sintetici/);
    assert.doesNotMatch(page.body, /<button/i);
  } finally { await app.close(); }
});

test("protected routes fail closed when token is not configured", async () => {
  const app = createApp({ apiToken: "", logger: false });
  try {
    const response = await app.inject({ method: "GET", url: "/api/tasks" });
    assert.equal(response.statusCode, 503);
  } finally { await app.close(); }
});

test("protected routes reject missing and incorrect bearer tokens", async () => {
  const app = createApp({ apiToken: "test-token", logger: false });
  try {
    const missing = await app.inject({ method: "GET", url: "/api/tasks" });
    const incorrect = await app.inject({ method: "GET", url: "/api/tasks", headers: { authorization: "Bearer wrong" } });
    assert.equal(missing.statusCode, 401);
    assert.equal(incorrect.statusCode, 401);
  } finally { await app.close(); }
});

test("task list is authenticated and carries no-store cache control", async () => {
  const app = createApp({ apiToken: "test-token", taskStore: storeWith([event("e1")]), logger: false });
  try {
    const response = await app.inject({ method: "GET", url: "/api/tasks", headers: auth });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(response.json().tasks.length, 1);
  } finally { await app.close(); }
});

test("task event route enforces the 1–200 limit and no-store", async () => {
  const app = createApp({ apiToken: "test-token", taskStore: storeWith([event("e1"), event("e2")]), logger: false });
  try {
    const invalidLow = await app.inject({ method: "GET", url: "/api/tasks/task-a/events?limit=0", headers: auth });
    const invalidHigh = await app.inject({ method: "GET", url: "/api/tasks/task-a/events?limit=201", headers: auth });
    const valid = await app.inject({ method: "GET", url: "/api/tasks/task-a/events?limit=1", headers: auth });
    assert.equal(invalidLow.statusCode, 400);
    assert.equal(invalidHigh.statusCode, 400);
    assert.equal(valid.statusCode, 200);
    assert.equal(valid.headers["cache-control"], "no-store");
    assert.equal(valid.json().events.length, 1);
    assert.equal(valid.json().total, 2);
  } finally { await app.close(); }
});

test("unknown task history returns 404", async () => {
  const app = createApp({ apiToken: "test-token", taskStore: storeWith(), logger: false });
  try {
    const response = await app.inject({ method: "GET", url: "/api/tasks/missing/events", headers: auth });
    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error, "task not found");
  } finally { await app.close(); }
});

test("plan route validates the request and delegates valid messages", async () => {
  let received = "";
  const app = createApp({
    apiToken: "test-token", logger: false,
    plan: message => { received = message; return planTask(message); }
  });
  try {
    const invalid = await app.inject({ method: "POST", url: "/api/plan", headers: auth, payload: { message: "  " } });
    const valid = await app.inject({ method: "POST", url: "/api/plan", headers: auth, payload: { message: "Build a dashboard" } });
    assert.equal(invalid.statusCode, 400);
    assert.equal(valid.statusCode, 200);
    assert.equal(received, "Build a dashboard");
  } finally { await app.close(); }
});


test("OSINT API is authenticated and catalog remains explicitly reference-only", async () => {
  const app = createApp({ apiToken: "test-token", logger: false, osintCaseStore: new InMemoryOsintCaseStore() });
  try {
    const unauthorized = await app.inject({ method: "GET", url: "/api/osint/catalog" });
    const catalog = await app.inject({ method: "GET", url: "/api/osint/catalog", headers: auth });
    assert.equal(unauthorized.statusCode, 401);
    assert.equal(catalog.statusCode, 200);
    assert.equal(catalog.headers["cache-control"], "no-store");
    assert.equal(catalog.json().status, "reference_only");
    assert.ok(catalog.json().resources.length >= 12);
  } finally { await app.close(); }
});

test("OSINT case API enforces draft, approval, scope preflight and revocation", async () => {
  const app = createApp({ apiToken: "test-token", logger: false, osintCaseStore: new InMemoryOsintCaseStore() });
  const payload = {
    id: "api-case-01",
    title: "Authorized passive domain review",
    purpose: "Review publicly exposed information for an owned domain.",
    subjectType: "domain",
    subjectIdentifier: "example.org",
    authorizationBasis: "owned_asset",
    authorizationEvidenceRef: "internal://asset-register/example.org",
    allowedDomains: ["example.org"],
    allowedMethods: ["passive_public_web", "passive_dns"],
    expiresAt: "2028-01-01T00:00:00.000Z"
  };
  try {
    const created = await app.inject({ method: "POST", url: "/api/osint/cases", headers: auth, payload });
    assert.equal(created.statusCode, 201);
    assert.equal(created.json().case.status, "draft");

    const blockedBeforeApproval = await app.inject({
      method: "POST", url: "/api/osint/cases/api-case-01/collection-check", headers: auth,
      payload: { method: "passive_dns", targetDomain: "example.org" }
    });
    assert.equal(blockedBeforeApproval.json().permitted, false);

    const approved = await app.inject({ method: "POST", url: "/api/osint/cases/api-case-01/approve", headers: auth });
    assert.equal(approved.statusCode, 200);
    assert.equal(approved.json().case.status, "approved");

    const inScope = await app.inject({
      method: "POST", url: "/api/osint/cases/api-case-01/collection-check", headers: auth,
      payload: { method: "passive_dns", targetDomain: "api.example.org" }
    });
    const outOfScope = await app.inject({
      method: "POST", url: "/api/osint/cases/api-case-01/collection-check", headers: auth,
      payload: { method: "passive_dns", targetDomain: "example.net" }
    });
    assert.equal(inScope.json().permitted, true);
    assert.equal(outOfScope.json().permitted, false);

    const revoked = await app.inject({
      method: "POST", url: "/api/osint/cases/api-case-01/revoke", headers: auth, payload: { reason: "Scope closed" }
    });
    assert.equal(revoked.statusCode, 200);
    assert.equal(revoked.json().case.status, "revoked");

    const record = await app.inject({ method: "GET", url: "/api/osint/cases/api-case-01", headers: auth });
    assert.equal(record.statusCode, 200);
    assert.equal(record.json().audit.length, 3);
    assert.deepEqual(record.json().audit.map((event: { action: string }) => event.action), ["created", "approved", "revoked"]);
  } finally { await app.close(); }
});

test("OSINT API rejects a domain target that is not included in the declared scope", async () => {
  const app = createApp({ apiToken: "test-token", logger: false, osintCaseStore: new InMemoryOsintCaseStore() });
  try {
    const response = await app.inject({
      method: "POST", url: "/api/osint/cases", headers: auth,
      payload: {
        id: "bad-scope-01", title: "Bad scope", purpose: "Test a bad domain scope.",
        subjectType: "domain", subjectIdentifier: "example.org", authorizationBasis: "owned_asset",
        authorizationEvidenceRef: "internal://asset/example.org", allowedDomains: ["example.net"],
        allowedMethods: ["passive_dns"], expiresAt: "2027-01-01T00:00:00.000Z"
      }
    });
    assert.equal(response.statusCode, 400);
    assert.match(response.json().error, /OSINT_TARGET_DOMAIN_MUST_BE_IN_SCOPE/);
  } finally { await app.close(); }
});


test("task checkpoint API is authenticated and supports handoff plus restore without starting execution", async () => {
  const taskStore = new InMemoryTaskStore();
  await taskStore.appendEvent({ taskId: "continuity-1", type: "task_created", payload: { objective: "Finish a research task" } });
  await saveTaskCheckpoint(taskStore, {
    schemaVersion: 1, taskId: "continuity-1", revision: 1, objective: "Finish a research task",
    acceptanceCriteria: ["Produce a sourced report"], currentStep: "research",
    completedSteps: ["scope"], pendingSteps: ["research", "review"],
    decisions: [], assumptions: [], artifacts: [], changedFiles: [], tests: [], openRisks: [],
    permissions: ["zero cost only"], budget: { mode: "zero_cost", maxSpend: 0, currency: "EUR", spent: 0 },
    providerState: { workerId: "worker-a", provider: "Provider A", model: "model-a", status: "quota_exhausted" },
    status: "in_progress", nextAction: "Continue research from saved sources", updatedAt: new Date().toISOString()
  });
  const app = createApp({ apiToken: "test-token", taskStore, logger: false });
  try {
    const unauthorized = await app.inject({ method: "GET", url: "/api/tasks/continuity-1/checkpoint" });
    assert.equal(unauthorized.statusCode, 401);
    const checkpoint = await app.inject({ method: "GET", url: "/api/tasks/continuity-1/checkpoint", headers: auth });
    assert.equal(checkpoint.statusCode, 200);
    assert.equal(checkpoint.json().checkpoint.revision, 1);
    const handoff = await app.inject({
      method: "POST", url: "/api/tasks/continuity-1/handoff", headers: auth,
      payload: { toWorker: "worker-b", reason: "quota_exhausted" }
    });
    assert.equal(handoff.statusCode, 200);
    const resumed = await app.inject({
      method: "POST", url: "/api/tasks/continuity-1/resume", headers: auth,
      payload: { provider: "Provider B", model: "model-b" }
    });
    assert.equal(resumed.statusCode, 200);
    assert.equal(resumed.json().checkpoint.revision, 2);
    assert.equal(resumed.json().checkpoint.providerState.workerId, "worker-b");
    assert.equal(resumed.json().execution, "not_started");
    const events = await taskStore.getEvents("continuity-1");
    assert.ok(events.some(item => item.type === "worker_handoff"));
    assert.ok(events.some(item => item.type === "worker_resumed"));
  } finally { await app.close(); }
});

test("task handoff rejects completed tasks and invalid requests", async () => {
  const taskStore = new InMemoryTaskStore();
  await taskStore.appendEvent({ taskId: "continuity-done", type: "task_created", payload: {} });
  await saveTaskCheckpoint(taskStore, {
    schemaVersion: 1, taskId: "continuity-done", revision: 1, objective: "Done",
    acceptanceCriteria: [], currentStep: "completed", completedSteps: ["all"], pendingSteps: [],
    decisions: [], assumptions: [], artifacts: [], changedFiles: [], tests: [], openRisks: [],
    permissions: [], budget: { mode: "zero_cost", maxSpend: 0, currency: "EUR", spent: 0 },
    providerState: { workerId: "worker-a", provider: "Provider A", model: "model-a", status: "available" },
    status: "completed", nextAction: "No further action", updatedAt: new Date().toISOString()
  });
  const app = createApp({ apiToken: "test-token", taskStore, logger: false });
  try {
    const invalid = await app.inject({
      method: "POST", url: "/api/tasks/continuity-done/handoff", headers: auth,
      payload: { toWorker: "", reason: "quota_exhausted" }
    });
    const completed = await app.inject({
      method: "POST", url: "/api/tasks/continuity-done/handoff", headers: auth,
      payload: { toWorker: "worker-b", reason: "manual" }
    });
    assert.equal(invalid.statusCode, 400);
    assert.equal(completed.statusCode, 409);
  } finally { await app.close(); }
});


test("worker scheduler API authenticates, leases and completes work", async () => {
  const taskStore = new InMemoryTaskStore();
  await taskStore.appendEvent({ taskId: "api-worker-task", type: "task_created", payload: {} });
  const workerScheduler = new WorkerScheduler(taskStore, [{
    id: "worker-api", provider: "Provider", model: "model", capabilities: ["text"],
    enabled: true, availability: "available", costStatus: "free_verified", maxConcurrency: 1
  }]);
  const app = createApp({ apiToken: "test-token", taskStore, workerScheduler, logger: false });
  try {
    const unauthorized = await app.inject({ method: "POST", url: "/api/workers/lease", payload: {} });
    assert.equal(unauthorized.statusCode, 401);
    const leased = await app.inject({
      method: "POST", url: "/api/workers/lease", headers: auth,
      payload: {
        taskId: "api-worker-task", requiredCapabilities: ["text"], idempotencyKey: "api-key",
        budgetMode: "zero_cost", maxSpend: 0, spent: 0, currency: "EUR"
      }
    });
    assert.equal(leased.statusCode, 201);
    const leaseId = leased.json().result.lease.leaseId;
    const completed = await app.inject({
      method: "POST", url: `/api/workers/leases/${leaseId}/complete`, headers: auth
    });
    assert.equal(completed.statusCode, 200);
    assert.equal(completed.json().lease.status, "completed");
  } finally { await app.close(); }
});

test("worker scheduler API fails closed when no scheduler is configured", async () => {
  const app = createApp({ apiToken: "test-token", logger: false });
  try {
    const response = await app.inject({ method: "POST", url: "/api/workers/lease", headers: auth, payload: {} });
    assert.equal(response.statusCode, 503);
  } finally { await app.close(); }
});
