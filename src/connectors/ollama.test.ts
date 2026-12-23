import assert from "node:assert/strict";
import test from "node:test";
import { createOllamaAdapter, OLLAMA_MODEL } from "./ollama.js";
import { UniversalRegistry } from "../universal-registry.js";

const local = {
  name: OLLAMA_MODEL, model: OLLAMA_MODEL, digest: "8f68893c685c" + "0".repeat(52),
  details: { format: "gguf" }
};
const complete = {
  model: OLLAMA_MODEL, message: { role: "assistant", content: "Risposta di prova" },
  done: true, done_reason: "stop"
};
const config = { enabled: true, zeroCostAttested: true, timeoutMs: 2000 };
const input = { taskId: "unit", prompt: "Controlla questo codice" };

test("disabled, unattested and ungranted adapters make no network calls", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return Response.json({ models: [local] }); };
  for (const disabled of [{ enabled: false }, { zeroCostAttested: false }]) {
    const adapter = createOllamaAdapter({ ...config, ...disabled, fetchImpl });
    assert.equal(await adapter.checkAvailability!(), "unavailable");
    await assert.rejects(adapter.generate!(input), /OLLAMA_BLOCKED/);
  }
  const registry = new UniversalRegistry(["ollama"]);
  registry.register(createOllamaAdapter({ ...config, fetchImpl }));
  assert.equal((await registry.execute("ollama", "generate", input)).status, "blocked");
  assert.equal(calls, 0);
});

test("each phase checks the manifest first and submits only the scoped local request", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const adapter = createOllamaAdapter({ ...config, fetchImpl: async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json(String(url).endsWith("/tags") ? { models: [local] } : complete);
  } });
  for (const phase of ["generate", "review", "improve"] as const) {
    const result = await adapter[phase]!(input);
    assert.equal(result.content, complete.message.content);
    const [tags, chat] = calls.splice(0);
    assert.equal(tags.url, "http://127.0.0.1:11434/api/tags");
    assert.equal(tags.init?.body, undefined);
    assert.equal(tags.init?.redirect, "error");
    assert.equal(chat.url, "http://127.0.0.1:11434/api/chat");
    assert.equal(chat.init?.redirect, "error");
    assert.equal(chat.init?.method, "POST");
    assert.deepEqual(chat.init?.headers, { "content-type": "application/json" });
    const body = JSON.parse(String(chat.init?.body));
    assert.deepEqual(body.messages, [{ role: "user", content: input.prompt }]);
    assert.equal(body.model, OLLAMA_MODEL);
    assert.equal(body.stream, false);
    assert.equal(body.think, false);
    assert.equal(body.format, phase === "review" ? "json" : undefined);
  }
});

test("unknown, replaced, remote or absent models never receive the prompt", async () => {
  for (const entry of [null, { ...local, name: "qwen3:cloud" }, { ...local, remote_host: "remote" },
    { ...local, model: "different" }, { ...local, digest: "0".repeat(64) }, { ...local, details: {} }]) {
    const urls: string[] = [];
    const adapter = createOllamaAdapter({ ...config, fetchImpl: async url => {
      urls.push(String(url));
      return Response.json({ models: [entry] });
    } });
    await assert.rejects(adapter.generate!(input), /LOCAL_MODEL_MISSING_OR_CHANGED/);
    assert.deepEqual(urls, ["http://127.0.0.1:11434/api/tags"]);
  }
});

test("empty, truncated, error and mismatched completions cannot count as successes", async () => {
  for (const answer of [{ done: false }, { model: "other" }, { done_reason: "length" },
    { error: "private" }, { message: { role: "assistant", content: " " } }]) {
    const adapter = createOllamaAdapter({ ...config, fetchImpl: async url =>
      Response.json(String(url).endsWith("/tags") ? { models: [local] } : { ...complete, ...answer })
    });
    await assert.rejects(adapter.generate!(input), /OLLAMA_INVALID_OR_INCOMPLETE_RESPONSE/);
  }
});

test("transport errors conceal daemon details and cancellation prevents prompt submission", async () => {
  const failed = createOllamaAdapter({ ...config, fetchImpl: async () => new Response("private", { status: 503 }) });
  await assert.rejects(failed.generate!(input), { message: "OLLAMA_UNREACHABLE" });
  const controller = new AbortController();
  let calls = 0;
  const adapter = createOllamaAdapter({ ...config, fetchImpl: async () => {
    calls++;
    controller.abort();
    return Response.json({ models: [local] });
  } });
  await assert.rejects(adapter.generate!({ ...input, signal: controller.signal }), { name: "AbortError" });
  assert.equal(calls, 1);
});

test("authenticated chat reaches Qwen through normal routing and retries after a missing model", async t => {
  process.env.EFFECTORY_OLLAMA_ENABLED = "true";
  process.env.EFFECTORY_ZERO_COST_AGENT_IDS = "ollama";
  process.env.EFFECTORY_OPERATION_GRANTS = "ollama:generate";
  process.env.EFFECTORY_TASK_STORE_PATH = "";
  let ready = false;
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url);
    return Response.json(url.endsWith("/tags") ? { models: ready ? [local] : [] } : complete);
  });
  const { createApp } = await import("../app.js");
  const { getAgent } = await import("../providers.js");
  const app = createApp({ logger: false, apiToken: "test" });
  t.after(() => app.close());
  const ask = () => app.inject({ method: "POST", url: "/api/chat", headers: { authorization: "Bearer test" },
    payload: { message: "Sviluppa una funzione TypeScript", agents: ["ollama"] } });
  assert.equal(getAgent("ollama")?.review, undefined);
  assert.equal((await ask()).json().results[0].status, "error");
  ready = true;
  const response = await ask();
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().results.length, 1);
  assert.equal(response.json().results[0].agent, "ollama");
  assert.equal(response.json().results[0].content, complete.message.content);
  assert.equal(response.json().phaseStatuses.peer_review, "skipped");
  assert.deepEqual(urls, ["/api/tags", "/api/tags", "/api/chat"].map(path => "http://127.0.0.1:11434" + path));
});
