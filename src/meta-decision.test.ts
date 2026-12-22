import test from "node:test";
import assert from "node:assert/strict";
import { createArtifact, decideMeta } from "./meta-decision.js";
import type { AgentResult } from "./types.js";

function result(agent: AgentResult["agent"], content: string): AgentResult & { content: string } {
  return { agent, provider: agent, status: "ok", phase: "generation", content };
}

test("artifact identity is deterministic and content is immutable", () => {
  const first = createArtifact(result("gemini", "Proposal A"), "generation");
  const second = createArtifact(result("gemini", "Proposal A"), "generation");
  assert.equal(first.id, second.id);
  assert.equal(first.sha256, second.sha256);
  assert.equal(Object.isFrozen(first), true);
});

test("improved artifact records its original parent", () => {
  const original = createArtifact(result("claude", "Original proposal"), "generation");
  const improved = createArtifact(result("claude", "Improved proposal"), "improvement", original.id);
  assert.equal(improved.parentId, original.id);
  assert.notEqual(improved.id, original.id);
});

test("Meta ranks candidates transparently and preserves alternatives", () => {
  const weak = createArtifact(result("grok", "Try this."), "generation");
  const strong = createArtifact(result("gemini", [
    "## Recommended implementation",
    "- Step 1: create a bounded task plan.",
    "- Step 2: run tests and verify the build.",
    "Risks: quota exhaustion and unsupported providers.",
    "Evidence: https://example.com/specification",
    "Acceptance criteria: expected result and validation."
  ].join("\n")), "generation");
  const decision = decideMeta([weak, strong]);
  assert.equal(decision.status, "recommended");
  assert.equal(decision.recommendedArtifactId, strong.id);
  assert.deepEqual(decision.alternatives, [weak.id]);
  assert.match(decision.caveat, /euristico/i);
});

test("Meta rejects an empty candidate set without inventing a result", () => {
  const decision = decideMeta([]);
  assert.equal(decision.status, "no_valid_candidate");
  assert.equal(decision.recommendedArtifactId, undefined);
});
