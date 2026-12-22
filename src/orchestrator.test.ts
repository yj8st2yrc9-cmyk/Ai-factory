import test from "node:test";
import assert from "node:assert/strict";
import { runOne } from "./orchestrator.js";
import type { Agent } from "./types.js";

function agent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: "test-agent",
    label: "Test Agent",
    isConfigured: () => true,
    async run() { return "ok"; },
    ...overrides
  };
}

test("reports unsupported review operation without pretending it ran", async () => {
  const result = await runOne("test-agent", "review this", "review", agent(), 50);
  assert.equal(result.status, "unsupported_operation");
  assert.match(result.error ?? "", /does not implement review/);
});

test("classifies quota exhaustion explicitly", async () => {
  const result = await runOne("test-agent", "generate", "generation", agent({
    async run() { throw new Error("429 rate limit quota exceeded"); }
  }), 50);
  assert.equal(result.status, "quota_exhausted");
});

test("enforces timeout even when adapter ignores AbortSignal", async () => {
  const result = await runOne("test-agent", "generate", "generation", agent({
    async run() { return new Promise<string>(() => undefined); }
  }), 10);
  assert.equal(result.status, "timed_out");
  assert.match(result.error ?? "", /timed out after 10ms/);
});
