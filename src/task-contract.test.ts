import test from "node:test";
import assert from "node:assert/strict";
import { createCanonicalTaskBrief, renderCanonicalTaskBrief } from "./task-contract.js";

test("canonical task brief is stable when identity and timestamp are supplied", () => {
  const first = createCanonicalTaskBrief("Build a project dashboard", { taskId: "task-123", now: "2026-12-22T00:00:00.000Z" });
  const second = createCanonicalTaskBrief("Build a project dashboard", { taskId: "task-123", now: "2026-12-22T00:00:00.000Z" });
  assert.deepEqual(first, second);
  assert.equal(first.schemaVersion, 1);
  assert.equal(first.outputMode, "BOTH");
  assert.equal(first.decisionMode, "META");
});

test("risk classification escalates financial and irreversible tasks", () => {
  assert.equal(createCanonicalTaskBrief("Please research a company").risk, "low");
  assert.equal(createCanonicalTaskBrief("Help me invest in a stock").risk, "high");
  assert.equal(createCanonicalTaskBrief("Execute live trading with real money").risk, "critical");
});

test("the original request is preserved verbatim after trimming", () => {
  const request = "  Create a secure backup workflow.  ";
  const brief = createCanonicalTaskBrief(request);
  assert.equal(brief.originalRequest, request.trim());
  assert.equal(brief.objective, request.trim());
  assert.ok(renderCanonicalTaskBrief(brief).includes(request.trim()));
});

test("empty and oversized task requests are rejected", () => {
  assert.throws(() => createCanonicalTaskBrief("   "), /cannot be empty/i);
  assert.throws(() => createCanonicalTaskBrief("x".repeat(30_001)), /exceeds 30000/i);
});
