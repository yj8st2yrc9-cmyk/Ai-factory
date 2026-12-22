import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import { planTask } from "./planner.js";
import type { TaskEventRecord, TaskStore, TaskSummary } from "./task-store.js";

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
    plan: async message => { received = message; return planTask(message); }
  });
  try {
    const invalid = await app.inject({ method: "POST", url: "/api/plan", headers: auth, payload: { message: "  " } });
    const valid = await app.inject({ method: "POST", url: "/api/plan", headers: auth, payload: { message: "Build a dashboard" } });
    assert.equal(invalid.statusCode, 400);
    assert.equal(valid.statusCode, 200);
    assert.equal(received, "Build a dashboard");
  } finally { await app.close(); }
});
