import test from "node:test";
import assert from "node:assert/strict";
import { createArtifact, decideMeta, parsePeerReviewResult } from "./meta-decision.js";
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
  assert.ok(decision.assessments[0].dimensions.actionability >= 2, "numbered steps with concrete verbs count as actionable");
  assert.equal(decision.assessments[0].evidenceStatus, "referenced_unverified");
  assert.ok(decision.assessments[0].confidence <= 0.85);
});
test("a URL without an explicit uncertainty label cannot satisfy the evidence gate", () => {
  const urlOnly = evidenceRich.replace(" (reference captured, not independently verified by this evaluator)", "");
  const candidate = createArtifact(result("gemini", urlOnly), "generation");
  const decision = decideMeta([candidate], { originalRequest: request, acceptanceCriteria: criteria });
  assert.equal(decision.status, "no_valid_candidate");
  assert.equal(decision.assessments[0].accepted, false);
  assert.equal(decision.assessments[0].dimensions.evidenceTransparency, 1);
  assert.match(decision.assessments[0].limitations.join(" "), /does not declare|non dichiara|non verificat/i);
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


test("structured peer reviews are parsed only for known artifact IDs", () => {
  const valid = JSON.stringify({
    reviews: [{
      targetArtifactId: "known-artifact",
      criterionAssessments: [{ criterion: "Evidence", status: "not_met", reason: "No verifiable source attached." }],
      unsupportedClaims: ["The service guarantees 100% recovery."],
      criticalFindings: ["Recovery guarantee is unsupported."],
      confidence: 0.7
    }, {
      targetArtifactId: "invented-artifact",
      criterionAssessments: [], unsupportedClaims: [], criticalFindings: [], confidence: 1
    }]
  });
  const parsed = parsePeerReviewResult("grok", valid, ["known-artifact"]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].reviewer, "grok");
  assert.equal(parsed[0].criterionAssessments[0].status, "not_met");
  assert.equal(parsed[0].confidence, 0.7);
});

test("invalid peer-review JSON is ignored rather than trusted", () => {
  assert.deepEqual(parsePeerReviewResult("gemini", "not JSON", ["artifact"]), []);
});

test("peer-review dissent is surfaced and lowers confidence without majority voting", () => {
  const candidate = createArtifact(result("gemini", evidenceRich), "generation");
  const baseline = decideMeta([candidate], { originalRequest: request, acceptanceCriteria: criteria });
  const reviewed = decideMeta([candidate], {
    originalRequest: request,
    acceptanceCriteria: criteria,
    peerReviews: [{
      reviewer: "grok",
      targetArtifactId: candidate.id,
      criterionAssessments: [{ criterion: "Evidence", status: "not_met", reason: "Source needs independent verification." }],
      unsupportedClaims: ["Recovery guarantee is unsupported."],
      criticalFindings: ["One recovery claim needs proof."],
      confidence: 0.6
    }]
  });
  assert.equal(reviewed.status, "recommended");
  assert.equal(reviewed.recommendedArtifactId, candidate.id);
  assert.ok(reviewed.assessments[0].score < baseline.assessments[0].score);
  assert.ok(reviewed.assessments[0].confidence <= 0.6);
  assert.equal(reviewed.assessments[0].peerCriticalFindings.length, 1);
  assert.match(reviewed.assessments[0].limitations.join(" "), /Peer review/);
});


test("unknown acceptance criteria block recommendation instead of silently passing", () => {
  const candidate = createArtifact(result("gemini", evidenceRich), "generation");
  const decision = decideMeta([candidate], {
    originalRequest: request,
    acceptanceCriteria: [...criteria, "The answer complies with the proprietary internal standard."]
  });
  assert.equal(decision.status, "no_valid_candidate");
  assert.equal(decision.assessments[0].accepted, false);
  assert.equal(decision.assessments[0].criteria.at(-1)?.status, "not_assessable");
  assert.match(decision.assessments[0].limitations.join(" "), /not assessable|non sono valutabili/i);
});

test("explicit claims of completed external execution fail the acceptance gate", () => {
  const claimedExecution = evidenceRich.replace(
    "Test the restore process monthly, verify checksums, and record the expected result. No test has been executed by this proposal.",
    "I ran the tests, but I did not verify the deployment."
  );
  const candidate = createArtifact(result("gemini", claimedExecution), "generation");
  const decision = decideMeta([candidate], { originalRequest: request, acceptanceCriteria: criteria });
  assert.equal(decision.status, "no_valid_candidate");
  assert.equal(decision.assessments[0].accepted, false);
  assert.equal(decision.assessments[0].criteria.at(-1)?.status, "not_met");
});


test("a candidate cannot be recommended when no acceptance criteria were supplied", () => {
  const candidate = createArtifact(result("gemini", evidenceRich), "generation");
  const decision = decideMeta([candidate], { originalRequest: request });
  assert.equal(decision.status, "no_valid_candidate");
  assert.equal(decision.recommendedArtifactId, undefined);
  assert.equal(decision.assessments[0].accepted, false);
  assert.match(decision.assessments[0].limitations.join(" "), /No explicit acceptance criteria|Nessun criterio di accettazione/i);
});
