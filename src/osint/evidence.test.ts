import assert from "node:assert/strict";
import test from "node:test";
import { assessOsintClaim, createOsintEvidence } from "./evidence.js";

const base = {
  caseId: "case-001",
  claim: "Example domain belongs to the organization",
  sourceName: "Example source",
  sourceUrl: "https://example.org/report",
  sourceType: "primary" as const,
  observedAt: "2026-12-22T10:00:00.000Z",
  retrievedAt: "2026-12-22T10:05:00.000Z",
  excerpt: "Publicly available evidence excerpt.",
  sensitivity: "public" as const
};

test("creates deterministic provenance record and SHA-256 content hash", () => {
  const first = createOsintEvidence(base);
  const second = createOsintEvidence(base);
  assert.equal(first.id, second.id);
  assert.equal(first.contentHash.length, 64);
  assert.equal(first.sourceHost, "example.org");
});

test("rejects private, local, non-HTTPS and credential-bearing source URLs", () => {
  for (const sourceUrl of [
    "http://example.org",
    "https://localhost/report",
    "https://service.local/report",
    "https://127.0.0.1/report",
    "https://user:pass@example.org/report"
  ]) {
    assert.throws(() => createOsintEvidence({ ...base, sourceUrl }));
  }
});

test("rejects malformed timestamps, oversized excerpts and non-public sensitivity", () => {
  assert.throws(() => createOsintEvidence({ ...base, observedAt: "yesterday" }));
  assert.throws(() => createOsintEvidence({ ...base, excerpt: "x".repeat(4_001) }));
  assert.throws(() => createOsintEvidence({ ...base, sensitivity: "sensitive" as unknown as "public" }));
});

test("one source never becomes corroborated and independent domains are required", () => {
  const one = createOsintEvidence(base);
  assert.equal(assessOsintClaim([one])[0]?.status, "unverified");
  const duplicateHost = createOsintEvidence({ ...base, sourceUrl: "https://example.org/another-page" });
  assert.equal(assessOsintClaim([one, duplicateHost])[0]?.independentSourceCount, 1);
  assert.equal(assessOsintClaim([one, duplicateHost])[0]?.confidence, "low");
});

test("two independent hosts corroborate, while three plus a primary source score high", () => {
  const records = [
    createOsintEvidence(base),
    createOsintEvidence({ ...base, sourceName: "Secondary source", sourceUrl: "https://news.example.net/report", sourceType: "secondary" }),
    createOsintEvidence({ ...base, sourceName: "Official source", sourceUrl: "https://agency.example.com/report", sourceType: "official" })
  ];
  const assessment = assessOsintClaim(records)[0];
  assert.equal(assessment?.independentSourceCount, 3);
  assert.equal(assessment?.status, "corroborated");
  assert.equal(assessment?.confidence, "high");
  assert.match(assessment?.note ?? "", /manually/);
});
