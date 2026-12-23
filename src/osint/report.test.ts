import assert from "node:assert/strict";
import test from "node:test";
import { createOsintEvidence } from "./evidence.js";
import { buildOsintCaseReport } from "./report.js";

const base = {
  caseId: "case-report-01",
  claim: "The service published a maintenance notice",
  sourceName: "Primary source",
  sourceUrl: "https://status.example.org/notices/1",
  sourceType: "official" as const,
  observedAt: "2026-12-22T09:00:00.000Z",
  retrievedAt: "2026-12-22T09:05:00.000Z",
  excerpt: "Maintenance notice.",
  sensitivity: "public" as const
};

test("report is scoped, deduplicated and retains traceable source references", () => {
  const first = createOsintEvidence(base);
  const duplicate = createOsintEvidence(base);
  const otherCase = createOsintEvidence({ ...base, caseId: "case-other-01", sourceUrl: "https://other.example.net/item" });
  const report = buildOsintCaseReport("case-report-01", [first, duplicate, otherCase], "2026-12-23T10:00:00.000Z");
  assert.equal(report.evidenceCount, 2);
  assert.equal(report.uniqueEvidenceCount, 1);
  assert.equal(report.claims.length, 1);
  assert.equal(report.claims[0]?.evidence[0]?.id, first.id);
  assert.equal(report.timeline.length, 2);
  assert.deepEqual(report.timeline.map(item => item.kind), ["observed", "retrieved"]);
  assert.deepEqual(report.sourceHosts, ["status.example.org"]);
});

test("report preserves different claim statements and states limitations", () => {
  const first = createOsintEvidence(base);
  const second = createOsintEvidence({ ...base, claim: "The service did not publish a maintenance notice", sourceUrl: "https://news.example.net/item", sourceType: "secondary" });
  const report = buildOsintCaseReport("case-report-01", [first, second]);
  assert.equal(report.claims.length, 2);
  assert.ok(report.limitations.some(item => item.includes("Contradictory claims")));
  assert.ok(report.limitations.some(item => item.includes("not a probability")));
});

test("report rejects missing case id and malformed generation timestamp", () => {
  assert.throws(() => buildOsintCaseReport("", []));
  assert.throws(() => buildOsintCaseReport("case-report-01", [], "not-a-date"));
});
