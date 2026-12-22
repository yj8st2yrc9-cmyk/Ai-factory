import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryTaskStore, JsonlTaskStore } from "./task-store.js";

test("in-memory store records ordered task history and redacts secret fields", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({
    taskId: "task-a", type: "task_created",
    payload: { prompt: "Use api_key=verysecret and Bearer abcdef123", accessToken: "private-token" }
  });
  await store.appendEvent({ taskId: "task-a", type: "meta_decision_completed", payload: { status: "no_decision" } });
  const events = await store.getEvents("task-a");
  assert.equal(events.length, 2);
  assert.equal(events[0].payload && (events[0].payload as any).accessToken, "[REDACTED]");
  assert.match(String((events[0].payload as any).prompt), /REDACTED/);
  assert.equal((await store.listTasks())[0].eventCount, 2);
  (events[0].payload as any).prompt = "mutated by caller";
  assert.notEqual((await store.getEvents("task-a"))[0].payload && ((await store.getEvents("task-a"))[0].payload as any).prompt, "mutated by caller");
});

test("JSONL store survives restart and verifies its append-only hash chain", async () => {
  const directory = await mkdtemp(join(tmpdir(), "effectory-task-store-"));
  const path = join(directory, "history.jsonl");
  try {
    const first = new JsonlTaskStore(path);
    await first.appendEvent({ taskId: "task-b", type: "task_created", payload: { objective: "Build a dashboard" } });
    await Promise.all([\n      first.appendEvent({ taskId: "task-b", type: "participant_selection", payload: { agents: ["gemini"] } }),\n      first.appendEvent({ taskId: "task-b", type: "tool_selection", payload: { tools: [] } })\n    ]);
    assert.equal((await stat(path)).mode & 0o777, 0o600);
    const reopened = new JsonlTaskStore(path);
    const events = await reopened.getEvents("task-b");
    assert.equal(events.length, 3);
    assert.equal(events[1].previousHash, events[0].hash);
    assert.equal((await reopened.listTasks())[0].lastEventType, "participant_selection");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("tampered JSONL history fails integrity verification", async () => {
  const directory = await mkdtemp(join(tmpdir(), "effectory-task-store-tamper-"));
  const path = join(directory, "history.jsonl");
  try {
    const store = new JsonlTaskStore(path);
    await store.appendEvent({ taskId: "task-c", type: "task_created", payload: { objective: "Original" } });
    const lines = (await readFile(path, "utf8")).trim().split("\n");
    const record = JSON.parse(lines[0]);
    record.payload.objective = "Tampered";
    await writeFile(path, JSON.stringify(record) + "\n", "utf8");
    const reopened = new JsonlTaskStore(path);
    await assert.rejects(() => reopened.getEvents("task-c"), /hash-chain verification failed/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("oversized events are rejected before persistence", async () => {
  const store = new InMemoryTaskStore();
  await assert.rejects(
    () => store.appendEvent({ taskId: "task-large", type: "task_created", payload: { text: "x".repeat(1_100_000) } }),
    /1 MB storage limit/i
  );
});
