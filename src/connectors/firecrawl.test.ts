import assert from "node:assert/strict";
import test from "node:test";
import { createFirecrawlAdapter, normalizeFirecrawlRequest } from "./firecrawl.js";

test("normalizes valid search requests and applies a bounded default limit", () => {
  assert.deepEqual(normalizeFirecrawlRequest({ operation: "search", query: "  TypeScript docs  " }), {
    operation: "search", query: "TypeScript docs", limit: 5
  });
});

test("rejects malformed or oversized search requests", () => {
  assert.throws(() => normalizeFirecrawlRequest({ operation: "search", query: " " }));
  assert.throws(() => normalizeFirecrawlRequest({ operation: "search", query: "x".repeat(2_001) }));
  assert.throws(() => normalizeFirecrawlRequest({ operation: "search", query: "ok", limit: 11 }));
});

test("scrape accepts only public HTTPS URLs", () => {
  assert.deepEqual(normalizeFirecrawlRequest({ operation: "scrape", url: "https://docs.example.org/page" }), {
    operation: "scrape", url: "https://docs.example.org/page"
  });
  for (const url of [
    "http://example.org",
    "https://localhost/admin",
    "https://service.local/private",
    "https://127.0.0.1/",
    "https://user:pass@example.org/"
  ]) {
    assert.throws(() => normalizeFirecrawlRequest({ operation: "scrape", url }));
  }
});

test("adapter construction is inert and defaults to unknown cost with no grants", () => {
  let calls = 0;
  const adapter = createFirecrawlAdapter({
    apiKey: "test-key",
    fetcher: async () => {
      calls += 1;
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
  });
  assert.equal(calls, 0);
  assert.equal(adapter.descriptor.costStatus, "unknown");
  assert.deepEqual(adapter.descriptor.operationGrants, []);
  assert.equal(adapter.descriptor.sideEffectClass, "read_only");
});

test("invokeTool sends only validated v2 search requests and never leaks the API key in output", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const adapter = createFirecrawlAdapter({
    apiKey: "secret-test-key",
    fetcher: async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ success: true, data: [{ title: "Example" }] }), { status: 200 });
    }
  });
  const result = await adapter.invokeTool!({
    taskId: "contract-test",
    prompt: "search",
    context: { operation: "search", query: "Effectory adapter" }
  });
  assert.equal(capturedUrl, "https://api.firecrawl.dev/v2/search");
  assert.equal(capturedInit?.method, "POST");
  assert.equal(new Headers(capturedInit?.headers).get("authorization"), "Bearer secret-test-key");
  assert.match(String(capturedInit?.body), /Effectory adapter/);
  assert.doesNotMatch(result.content, /secret-test-key/);
  assert.deepEqual(result.metadata, { provider: "firecrawl", operation: "search", httpStatus: 200 });
});

test("missing credentials and provider failures fail closed", async () => {
  const unconfigured = createFirecrawlAdapter({ apiKey: "" });
  await assert.rejects(() => unconfigured.invokeTool!({
    taskId: "contract-test", prompt: "search", context: { operation: "search", query: "test" }
  }), /not configured/);

  const failed = createFirecrawlAdapter({
    apiKey: "test-key",
    fetcher: async () => new Response(JSON.stringify({ success: false }), { status: 200 })
  });
  await assert.rejects(() => failed.invokeTool!({
    taskId: "contract-test", prompt: "search", context: { operation: "search", query: "test" }
  }), /unsuccessful response/);
});


test("keyless mode is opt-in and omits the Authorization header", async () => {
  let headers: Headers | undefined;
  const adapter = createFirecrawlAdapter({
    allowKeyless: true,
    zeroCostAttested: true,
    fetcher: async (_input, init) => {
      headers = new Headers(init?.headers);
      return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
    }
  });
  assert.equal(adapter.descriptor.configured, true);
  assert.equal(adapter.descriptor.costStatus, "operator_attested_zero_cost");
  await adapter.invokeTool!({
    taskId: "keyless-contract",
    prompt: "search",
    context: { operation: "search", query: "keyless docs" }
  });
  assert.equal(headers?.has("authorization"), false);
});


test("Firecrawl exposes public-web OSINT as a declared read-only capability", () => {
  const adapter = createFirecrawlAdapter({});
  assert.ok(adapter.descriptor.capabilities.includes("osint-research"));
  assert.ok(adapter.descriptor.capabilities.includes("surface-web-osint"));
  assert.equal(adapter.descriptor.sideEffectClass, "read_only");
  assert.deepEqual(adapter.descriptor.operationGrants, []);
});
