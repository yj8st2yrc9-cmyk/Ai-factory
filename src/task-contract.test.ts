import test from "node:test";
import assert from "node:assert/strict";
import { createCanonicalTaskBrief, renderCanonicalTaskBrief } from "./task-contract.js";

test("creates a deterministic canonical brief and preserves configured context", () => {
  const brief = createCanonicalTaskBrief("Build a project plan", {
    taskId: "task-test-1",
    now: "2026-12-22T00:00:00.000Z",
    context: ["Existing TypeScript backend"]
  });
  assert.equal(brief.taskId, "task-test-1");
  assert.equal(brief.objective, "Build a project plan");
  assert.equal(brief.context[0], "Existing TypeScript backend");
  assert.equal(brief.outputMode, "BOTH");
  assert.equal(brief.decisionMode, "META");
  assert.equal(brief.budgetPolicy, "zero_cost_only_no_paid_fallback");
});

test("marks financial and irreversible tasks as high or critical risk", () => {
  assert.equal(createCanonicalTaskBrief("Please research a company").risk, "low");
  assert.equal(createCanonicalTaskBrief("Analyze an investment opportunity").risk, "high");
  assert.equal(createCanonicalTaskBrief("Delete production database").risk, "critical");
  assert.equal(createCanonicalTaskBrief("Execute live trading with real money").risk, "critical");
});

test("preserves the original request and renders constraints and acceptance criteria", () => {
  const request = "Compare these options without spending money.";
  const brief = createCanonicalTaskBrief(request, { taskId: "task-test-2" });
  const rendered = renderCanonicalTaskBrief(brief);
  assert.equal(brief.originalRequest, request);
  assert.ok(rendered.includes(request));
  assert.ok(rendered.includes("zero_cost_only_no_paid_fallback"));
  assert.ok(rendered.includes("ACCEPTANCE CRITERIA"));
  assert.ok(rendered.includes("Do not invent facts"));
});

test("preserves a trimmed request verbatim and keeps deterministic identity", () => {
  const request = "  Create a secure backup workflow.  ";
  const first = createCanonicalTaskBrief(request, { taskId: "task-123", now: "2026-12-22T00:00:00.000Z" });
  const second = createCanonicalTaskBrief(request, { taskId: "task-123", now: "2026-12-22T00:00:00.000Z" });
  assert.deepEqual(first, second);
  assert.equal(first.originalRequest, request.trim());
  assert.equal(first.objective, request.trim());
  assert.equal(first.schemaVersion, 1);
});

test("rejects empty or oversized requests", () => {
  assert.throws(() => createCanonicalTaskBrief("   "), /cannot be empty/i);
  assert.throws(() => createCanonicalTaskBrief("x".repeat(30_001)), /exceeds 30000/i);
});
