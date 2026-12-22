import test from "node:test";
import assert from "node:assert/strict";
import { createArtifact } from "./meta-decision.js";
import type { AgentResult } from "./types.js";
import { selectValidArtifacts, validateArtifactSet } from "./validation.js";

function result(agent: string, content: string): AgentResult & { content: string } {
  return { agent, provider: agent, status: "ok", phase: "generation", content };
}

test("valid original and improvement artifacts pass integrity and lineage checks", () => {
  const original = createArtifact(result("gemini", "Original proposal"), "generation");
  const improved = createArtifact(result("gemini", "Improved proposal"), "improvement", original.id);
  const validation = validateArtifactSet([original, improved]);
  assert.equal(validation.passed, true);
  assert.equal(validation.valid, 2);
  assert.equal(validation.invalid, 0);
});

test("modified artifact content fails the SHA-256 integrity check", () => {
  const artifact = createArtifact(result("grok", "Original text"), "generation");
  const tampered = { ...artifact, content: "Modified text" };
  const validation = validateArtifactSet([tampered]);
  assert.equal(validation.passed, false);
  assert.equal(validation.results[0].checks.find(check => check.id === "content_hash")?.passed, false);
});

test("improvement without a valid original parent fails lineage validation", () => {
  const artifact = createArtifact(result("claude", "Improved text"), "improvement", "missing-parent");
  const validation = validateArtifactSet([artifact]);
  assert.equal(validation.results[0].checks.find(check => check.id === "parent_lineage")?.passed, false);
});

test("duplicate artifact IDs are rejected", () => {
  const artifact = createArtifact(result("gemini", "Same content"), "generation");
  const validation = validateArtifactSet([artifact, artifact]);
  assert.equal(validation.passed, false);
  assert.equal(validation.invalid, 2);
});

test("an original artifact cannot claim a parent", () => {
  const artifact = createArtifact(result("grok", "Proposal"), "generation");
  const tampered = { ...artifact, parentId: "unexpected-parent" };
  const validation = validateArtifactSet([tampered]);
  assert.equal(validation.results[0].checks.find(check => check.id === "parent_lineage")?.passed, false);
});


test("improvement cannot use an ambiguous duplicate parent ID", () => {
  const original = createArtifact(result("gemini", "Original proposal"), "generation");
  const duplicate = { ...original, content: "Different proposal" };
  const improved = createArtifact(result("gemini", "Improved proposal"), "improvement", original.id);
  const validation = validateArtifactSet([original, duplicate, improved]);
  const child = validation.results.find(item => item.artifactId === improved.id);
  assert.equal(child?.checks.find(check => check.id === "parent_lineage")?.passed, false);
});

test("improvement cannot inherit lineage from a tampered parent", () => {
  const original = createArtifact(result("gemini", "Original proposal"), "generation");
  const tampered = { ...original, content: "Tampered original" };
  const improved = createArtifact(result("gemini", "Improved proposal"), "improvement", original.id);
  const validation = validateArtifactSet([tampered, improved]);
  const child = validation.results.find(item => item.artifactId === improved.id);
  assert.equal(child?.checks.find(check => check.id === "parent_lineage")?.passed, false);
});

test("malformed runtime artifact data is rejected without throwing", () => {
  const malformed = {
    id: "bad-id", agent: 17, phase: "unknown", content: { text: "not a string" },
    sha256: null, parentId: 42
  } as unknown as ReturnType<typeof createArtifact>;
  const validation = validateArtifactSet([malformed]);
  assert.equal(validation.passed, false);
  assert.equal(validation.invalid, 1);
  assert.equal(validation.results[0].phase, "invalid");
  assert.equal(validation.results[0].checks.find(check => check.id === "valid_shape")?.passed, false);
});

test("blank artifact content is rejected even when its hash and ID are internally consistent", () => {
  const blank = createArtifact(result("grok", "   "), "generation");
  const validation = validateArtifactSet([blank]);
  assert.equal(validation.passed, false);
  assert.equal(validation.results[0].checks.find(check => check.id === "non_empty_content")?.passed, false);
});


test("invalid or duplicate artifacts are excluded from Meta candidate selection", () => {
  const valid = createArtifact(result("openai", "Valid independent proposal"), "generation");
  const original = createArtifact(result("gemini", "Original proposal"), "generation");
  const tampered = { ...original, content: "Tampered original" };
  const child = createArtifact(result("gemini", "Improvement based on original"), "improvement", original.id);
  const duplicate = createArtifact(result("grok", "Duplicate candidate"), "generation");
  const validation = validateArtifactSet([valid, tampered, child, duplicate, duplicate]);
  const selected = selectValidArtifacts([valid, tampered, child, duplicate, duplicate], validation);
  assert.deepEqual(selected.map(item => item.id), [valid.id]);
});
