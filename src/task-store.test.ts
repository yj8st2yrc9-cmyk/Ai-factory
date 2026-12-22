import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryTaskStore, JsonlTaskStore, recoverInterruptedTasks } from "./task-store.js";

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
    await Promise.all([
      first.appendEvent({ taskId: "task-b", type: "task_created", payload: { objective: "Build a dashboard" } }),
      first.appendEvent({ taskId: "task-b", type: "participant_selection", payload: { agents: ["gemini"] } }),
      first.appendEvent({ taskId: "task-b", type: "tool_selection", payload: { tools: [] } })
    ]);
    assert.equal((await stat(path)).mode & 0o777, 0o600);
    const reopened = new JsonlTaskStore(path);
    const events = await reopened.getEvents("task-b");
    assert.equal(events.length, 3);
    assert.equal(events[1].previousHash, events[0].hash);
    assert.equal((await reopened.listTasks())[0].lastEventType, "tool_selection");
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

test("task histories are isolated and returned records are defensive copies", async () => {
  const store = new InMemoryTaskStore();
  const created = await store.appendEvent({ taskId: "task-isolated-a", type: "task_created", payload: { nested: { value: "original" } } });
  await store.appendEvent({ taskId: "task-isolated-b", type: "task_created", payload: { value: "other" } });

  created.payload = { nested: { value: "mutated return value" } };
  const first = await store.getEvents("task-isolated-a");
  const second = await store.getEvents("task-isolated-b");
  assert.equal(first.length, 1);
  assert.equal(second.length, 1);
  assert.equal((first[0].payload as any).nested.value, "original");
  assert.equal((await store.getEvents("missing-task")).length, 0);
});

test("task summaries have deterministic ordering when update timestamps tie", async () => {
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(value?: string | number) {
      super(value ?? "2026-01-01T00:00:00.000Z");
    }
    static now(): number { return new RealDate("2026-01-01T00:00:00.000Z").getTime(); }
  }
  try {
    globalThis.Date = FixedDate as DateConstructor;
    const store = new InMemoryTaskStore();
    await store.appendEvent({ taskId: "task-z", type: "task_created", payload: {} });
    await store.appendEvent({ taskId: "task-a", type: "task_created", payload: {} });
    assert.deepEqual((await store.listTasks()).map(task => task.taskId), ["task-a", "task-z"]);
  } finally {
    globalThis.Date = RealDate;
  }
});

test("malformed JSONL history is rejected instead of being treated as an empty store", async () => {
  const directory = await mkdtemp(join(tmpdir(), "effectory-task-store-malformed-"));
  const path = join(directory, "history.jsonl");
  try {
    await writeFile(path, "{not-json}\n", "utf8");
    const reopened = new JsonlTaskStore(path);
    await assert.rejects(() => reopened.getEvents("task-malformed"), /Invalid task event JSON at line 1/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});


test("failed persistence does not publish an event or advance the hash chain", async () => {
  class FailingStore extends InMemoryTaskStore {
    protected async persist(): Promise<void> { throw new Error("disk unavailable"); }
  }
  const store = new FailingStore();
  await assert.rejects(
    () => store.appendEvent({ taskId: "task-persist-fail", type: "task_created", payload: { objective: "test" } }),
    /disk unavailable/
  );
  assert.deepEqual(await store.getEvents("task-persist-fail"), []);
  assert.deepEqual(await store.listTasks(), []);
});


test("phase status history preserves skipped, partial and failed outcomes", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-phases", type: "task_created", payload: {} });
  await store.appendEvent({ taskId: "task-phases", type: "phase_status", payload: { phase: "peer_review", status: "skipped", attempted: 0, succeeded: 0, failed: 0 } });
  await store.appendEvent({ taskId: "task-phases", type: "phase_status", payload: { phase: "generation", status: "partial", attempted: 2, succeeded: 1, failed: 1 } });
  await store.appendEvent({ taskId: "task-phases", type: "phase_status", payload: { phase: "cross_improvement", status: "failed", attempted: 1, succeeded: 0, failed: 1 } });
  const events = await store.getEvents("task-phases");
  assert.deepEqual(events.slice(1).map(event => (event.payload as any).status), ["skipped", "partial", "failed"]);
  assert.equal((await store.listTasks())[0].eventCount, 4);
});


test("startup recovery marks unfinished tasks interrupted exactly once", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({ taskId: "task-open", type: "task_created", payload: {} });
  await store.appendEvent({ taskId: "task-open", type: "phase_status", payload: { phase: "generation", status: "partial" } });
  await store.appendEvent({ taskId: "task-done", type: "task_created", payload: {} });
  await store.appendEvent({ taskId: "task-done", type: "task_completed", payload: {} });
  await store.appendEvent({ taskId: "task-error", type: "task_created", payload: {} });
  await store.appendEvent({ taskId: "task-error", type: "task_failed", payload: { error: "provider failure" } });

  assert.deepEqual(await recoverInterruptedTasks(store), ["task-open"]);
  assert.deepEqual(await recoverInterruptedTasks(store), []);
  const events = await store.getEvents("task-open");
  assert.equal(events.at(-1)?.type, "task_interrupted");
  assert.equal((events.at(-1)?.payload as any).automaticResume, false);
  assert.equal((await store.getEvents("task-done")).at(-1)?.type, "task_completed");
  assert.equal((await store.getEvents("task-error")).at(-1)?.type, "task_failed");
});

test("JSONL restart recovery persists an interrupted marker without replaying work", async () => {
  const directory = await mkdtemp(join(tmpdir(), "effectory-task-recovery-"));
  const path = join(directory, "history.jsonl");
  try {
    const first = new JsonlTaskStore(path);
    await first.appendEvent({ taskId: "task-crashed", type: "task_created", payload: { objective: "test recovery" } });
    await first.appendEvent({ taskId: "task-crashed", type: "generation_results_recorded", payload: { partial: true } });

    const restarted = new JsonlTaskStore(path);
    assert.deepEqual(await recoverInterruptedTasks(restarted), ["task-crashed"]);
    const secondRestart = new JsonlTaskStore(path);
    assert.deepEqual(await recoverInterruptedTasks(secondRestart), []);
    const events = await secondRestart.getEvents("task-crashed");
    assert.equal(events.at(-1)?.type, "task_interrupted");
    assert.equal((events.at(-1)?.payload as any).automaticResume, false);
    assert.equal(events[2].previousHash, events[1].hash);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
