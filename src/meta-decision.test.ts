import test from "node:test";
import assert from "node:assert/strict";
import { createArtifact, decideMeta } from "./meta-decision.js";
import type { AgentResult } from "./types.js";

function result(agent: AgentResult["agent"], content: string): AgentResult & { content: string } {
  return { agent, provider: agent, status: "ok", phase: "generation", content };
}
const criteria = [
  "The response directly addresses the original request.",
  "Material factual claims are supported by verifiable evidence or labelled as unverified.",
  "Risks, limitations, and assumptions are explicit.",
  "Recommendations are actionable and consistent with the stated constraints.",
  "No unsupported claim of execution, testing, or external access is made."
];
const request = "Design a secure backup workflow for a small business.";
const evidenceRich = [
  "## Recommended solution",
  "Build a secure backup workflow for a small business. Step 1: create encrypted daily backups. Step 2: keep an isolated weekly copy. Step 3: run a restore drill every month.",
  "## Evidence",
  "Reference for the backup design: https://example.org/backup-guidance (reference captured, not independently verified by this evaluator).",
  "## Assumptions",
  "Assumption: the business controls its own devices and can store one offline copy.",
  "## Risks",
  "Risks: ransomware, credential theft, failed restores and privacy exposure. Limitations: provider-specific retention rules require checking.",
  "## Validation",
  "Test the restore process monthly, verify checksums, and record the expected result. No test has been executed by this proposal."
].join("\n\n");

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

test("evidence-rich candidate can pass explicit acceptance gates", () => {
  const candidate = createArtifact(result("gemini", evidenceRich), "generation");
  const decision = decideMeta([candidate], { originalRequest: request, acceptanceCriteria: criteria });
  assert.equal(decision.status, "recommended");
  assert.equal(decision.recommendedArtifactId, candidate.id);
  assert.equal(decision.assessments[0].accepted, true);
  assert.equal(decision.assessments[0].evidenceStatus, "referenced_unverified");
  assert.ok(decision.assessments[0].confidence <= 0.85);
});

test("polished but unsupported prose cannot win by style alone", () => {
  const polished = [
    "## The definitive solution",
    "This elegant and comprehensive solution guarantees success for every organization. It is the best approach and will eliminate all operational risks.",
    "The system always works and has no meaningful limitations. Results are certain."
  ].join("\n\n");
  const candidate = createArtifact(result("grok", polished), "generation");
  const decision = decideMeta([candidate], { originalRequest: request, acceptanceCriteria: criteria });
  assert.equal(decision.status, "no_valid_candidate");
  assert.equal(decision.recommendedArtifactId, undefined);
  assert.equal(decision.assessments[0].accepted, false);
  assert.ok(decision.assessments[0].limitations.length >= 3);
});

test("no candidate is recommended when evidence gates are not met; alternatives remain visible", () => {
  const weak = createArtifact(result("grok", "Try this."), "generation");
  const strong = createArtifact(result("gemini", evidenceRich), "generation");
  const decision = decideMeta([weak, strong], { originalRequest: request, acceptanceCriteria: criteria });
  assert.equal(decision.status, "recommended");
  assert.equal(decision.recommendedArtifactId, strong.id);
  assert.deepEqual(decision.alternatives, [weak.id]);
  assert.match(decision.caveat, /euristiche/i);
});

test("empty candidate set returns NO_DECISION without inventing a result", () => {
  const decision = decideMeta([]);
  assert.equal(decision.status, "no_valid_candidate");
  assert.equal(decision.recommendedArtifactId, undefined);
});
