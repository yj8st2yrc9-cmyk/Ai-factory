import test from "node:test";
import assert from "node:assert/strict";
import { phaseOutcome, runOne } from "./orchestrator.js";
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


test("classifies zero-agent phases as skipped", () => {
  assert.equal(phaseOutcome([], 0), "skipped");
});

test("classifies a single successful agent phase as completed without implying collaboration", () => {
  assert.equal(phaseOutcome([{ agent: "one", provider: "one", status: "ok", content: "output" }], 1), "completed");
});

test("classifies partial collaboration when some attempted agents fail", () => {
  assert.equal(phaseOutcome([
    { agent: "one", provider: "one", status: "ok", content: "output" },
    { agent: "two", provider: "two", status: "quota_exhausted", error: "quota" }
  ], 2), "partial");
});

test("classifies a phase with no successful agents as failed", () => {
  assert.equal(phaseOutcome([
    { agent: "one", provider: "one", status: "timed_out" }
  ], 1), "failed");
});

test("reports unsupported improve operation explicitly", async () => {
  const result = await runOne("test-agent", "improve this", "improvement", agent(), 50);
  assert.equal(result.status, "unsupported_operation");
  assert.match(result.error ?? "", /does not implement improvement/);
});

test("aborts the provider signal when its timeout expires", async () => {
  let observedSignal: AbortSignal | undefined;
  const result = await runOne("test-agent", "generate", "generation", agent({
    async run(_prompt, signal) {
      observedSignal = signal;
      return new Promise<string>(() => undefined);
    }
  }), 10);
  assert.equal(result.status, "timed_out");
  assert.equal(observedSignal?.aborted, true);
});
