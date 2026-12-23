import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { planTask } from "./planner.js";
import { InMemoryOsintCaseStore } from "./osint/cases.js";
import { InMemoryTaskStore, type TaskEventRecord, type TaskStore, type TaskSummary } from "./task-store.js";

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
    expiresAt: new Date(Date.now() + 86_400_000).toISOString()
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
        allowedMethods: ["passive_dns"], expiresAt: new Date(Date.now() + 86_400_000).toISOString()
      }
    });
    assert.equal(response.statusCode, 400);
    assert.match(response.json().error, /OSINT_TARGET_DOMAIN_MUST_BE_IN_SCOPE/);
  } finally { await app.close(); }
});

test("local resume rejects a blocked model without mutating its parent or contacting a provider", async t => {
  const store = new InMemoryTaskStore();
  const previous = config.zeroCostAgentIds;
  config.zeroCostAgentIds = [];
  t.after(() => { config.zeroCostAgentIds = previous; });
  const taskId = "interrupted-01";
  await store.appendEvent({ taskId, type: "task_created", payload: { brief: { taskId, originalRequest: "Sviluppa una funzione TypeScript" } } });
  await store.appendEvent({ taskId, type: "task_interrupted", payload: {} });
  const app = createApp({ logger: false, taskStore: store, apiToken: "test-token" });
  t.after(() => app.close());
  const calls = t.mock.method(globalThis, "fetch", async () => { throw new Error("unexpected network call"); });
  const response = await app.inject({ method: "POST", url: "/api/tasks/" + taskId + "/resume", headers: auth });
  assert.equal(response.statusCode, 503);
  assert.equal(response.json().error, "LOCAL_MODEL_NOT_ELIGIBLE");
  assert.equal(calls.mock.callCount(), 0);
  assert.equal((await store.listTasks()).length, 1);
  assert.equal((await store.getEvents(taskId)).length, 2);
});
