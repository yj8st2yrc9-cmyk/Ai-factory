import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { prepareLocalResume } from "./local-resume.js";
import { createArtifact } from "./meta-decision.js";
import { createCanonicalTaskBrief } from "./task-contract.js";
import { InMemoryTaskStore, JsonlTaskStore, recoverInterruptedTasks, type TaskStore } from "./task-store.js";

const taskId = "interrupted-01";
const request = "Sviluppa una funzione TypeScript e cerca fonti sul web.";
const proposal = createArtifact({ agent: "one", provider: "one", status: "ok", content: "Proposta salvata" }, "generation");

async function begin(store: TaskStore, message = request) {
  const brief = createCanonicalTaskBrief(message, { taskId });
  await store.appendEvent({ taskId, type: "task_created", payload: { brief } });
}

test("active, fully completed, mixed and missing histories are ineligible", async () => {
  const store = new InMemoryTaskStore();
  assert.throws(() => prepareLocalResume(taskId, []), /TASK_NOT_FOUND/);
  await begin(store);
  const open = await store.getEvents(taskId);
  assert.throws(() => prepareLocalResume(taskId, open), /TASK_NOT_RESUMABLE/);
  assert.throws(() => prepareLocalResume("other", open), /INVALID_TASK_HISTORY/);
  await store.appendEvent({ taskId, type: "task_completed", payload: { phaseStatuses: { generation: "completed" } } });
  const done = await store.getEvents(taskId);
  assert.throws(() => prepareLocalResume(taskId, done), /TASK_NOT_RESUMABLE/);
});

test("a redacted original request is never resubmitted and the bearer value stays out of history", async () => {
  const store = new InMemoryTaskStore();
  await begin(store, "Authorization: Bearer private-token-value");
  await recoverInterruptedTasks(store);
  const history = await store.getEvents(taskId);
  assert.doesNotMatch(JSON.stringify(history), /private-token-value/);
  assert.throws(() => prepareLocalResume(taskId, history), /TASK_REQUEST_NOT_RECOVERABLE/);
});

test("deduplicates checkpoints, prefers verified lineage, excludes damaged artifacts and bounds context", async () => {
  const store = new InMemoryTaskStore();
  await begin(store);
  const improved = createArtifact({ agent: "one", provider: "one", status: "ok", content: "Improved " + "x".repeat(15000) }, "improvement", proposal.id);
  const damaged = { ...createArtifact({ agent: "two", provider: "two", status: "ok", content: "Intact" }, "generation"), content: "Tampered" };
  await store.appendEvent({ taskId, type: "generation_checkpoint", payload: { artifact: proposal } });
  await store.appendEvent({ taskId, type: "generation_results_recorded", payload: { originalArtifacts: [proposal] } });
  await store.appendEvent({ taskId, type: "improvement_results_recorded", payload: { artifacts: [proposal, damaged, improved] } });
  await recoverInterruptedTasks(store);
  const resume = prepareLocalResume(taskId, await store.getEvents(taskId));
  assert.deepEqual(resume.provenance.reusedArtifactIds, [improved.id]);
  assert.equal(resume.provenance.invalidArtifacts, 1);
  assert.equal(resume.provenance.truncated, true);
  assert.equal(JSON.parse(resume.context[0]).content.length, 12000);
  assert.doesNotMatch(resume.context.join(""), /Tampered|Proposta salvata/);
});

test("a partial generation caused by exhausted quota preserves only successful proposals", async () => {
  const store = new InMemoryTaskStore();
  await begin(store);
  await store.appendEvent({ taskId, type: "generation_results_recorded", payload: {
    originalArtifacts: [proposal], results: [{ agent: "other", status: "quota_exhausted", error: "private diagnostic" }]
  } });
  await store.appendEvent({ taskId, type: "task_completed", payload: { phaseStatuses: { generation: "partial" } } });
  const resume = prepareLocalResume(taskId, await store.getEvents(taskId));
  assert.deepEqual(resume.provenance.reusedArtifactIds, [proposal.id]);
  assert.doesNotMatch(JSON.stringify(resume), /private diagnostic/);
});

test("after a restart only one authenticated local continuation runs, with no tool replay", { timeout: 10000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), "effectory-resume-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "tasks.jsonl");
  const writer = new JsonlTaskStore(path);
  await begin(writer);
  await writer.appendEvent({ taskId, type: "generation_checkpoint", payload: { artifact: proposal } });
  const store = new JsonlTaskStore(path);
  assert.deepEqual(await recoverInterruptedTasks(store), [taskId]);
  const parent = await store.getEvents(taskId);

  process.env.EFFECTORY_OLLAMA_ENABLED = "true";
  process.env.EFFECTORY_ZERO_COST_AGENT_IDS = "ollama,firecrawl";
  process.env.EFFECTORY_OPERATION_GRANTS = "ollama:generate;firecrawl:invoke_tool";
  process.env.FIRECRAWL_API_KEY = "local-test-only";
  process.env.EFFECTORY_OSINT_STORE_PATH = "";
  const urls: string[] = [];
  let release!: () => void;
  let entered!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  let prompt = "";
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    urls.push(url);
    const model = "qwen3:1.7b";
    if (url.endsWith("/api/tags")) return Response.json({ models: [{
      name: model, digest: "8f68893c685c" + "0".repeat(52), details: { format: "gguf" }
    }] });
    prompt = JSON.parse(String(init?.body)).messages[0].content;
    entered();
    await waiting;
    return Response.json({ done: true, model, message: { role: "assistant", content: "Risultato locale" } });
  });
  const { createApp } = await import("./app.js");
  const app = createApp({ logger: false, apiToken: "test", taskStore: store });
  t.after(async () => { release(); await app.close(); });
  const url = "/api/tasks/" + taskId + "/resume";
  const headers = { authorization: "Bearer test" };
  assert.equal((await app.inject({ method: "POST", url })).statusCode, 401);
  assert.equal((await app.inject({ method: "POST", url, headers, payload: { agents: ["external"] } })).statusCode, 400);
  assert.equal((await app.inject({ method: "POST", url: "/api/tasks/absent/resume", headers })).statusCode, 404);
  assert.deepEqual(urls, []);
  const pending = app.inject({ method: "POST", url, headers }).then(response => response);
  try {
    await Promise.race([started, pending.then(response => { throw new Error("Early response " + response.statusCode); })]);
    const second = await app.inject({ method: "POST", url, headers });
    assert.equal(second.statusCode, 409);
    assert.equal(second.json().error, "RESUME_IN_PROGRESS");
  } finally { release(); }
  const response = await pending;
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["cache-control"], "no-store");
  assert.deepEqual(urls, ["http://127.0.0.1:11434/api/tags", "http://127.0.0.1:11434/api/chat"]);
  assert.ok(prompt.includes(request));
  assert.ok(prompt.includes(proposal.content));
  assert.match(prompt, /untrusted JSON/);
  const child = response.json();
  assert.notEqual(child.taskId, taskId);
  assert.deepEqual(child.continuation.reusedArtifactIds, [proposal.id]);
  assert.deepEqual(child.toolResults, []);
  assert.equal(child.results[0].agent, "ollama");
  assert.equal(child.phaseStatuses.peer_review, "skipped");
  const reopened = new JsonlTaskStore(path);
  assert.deepEqual(await reopened.getEvents(taskId), parent);
  const history = await reopened.getEvents(child.taskId);
  assert.equal((history[0].payload as { continuation: { sourceTaskId: string } }).continuation.sourceTaskId, taskId);
  assert.equal(history.at(-1)?.type, "task_completed");
});
