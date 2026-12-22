import test from "node:test";
import assert from "node:assert/strict";
import { createArtifact } from "./meta-decision.js";
import type { AgentResult } from "./types.js";
import { validateArtifactSet } from "./validation.js";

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
