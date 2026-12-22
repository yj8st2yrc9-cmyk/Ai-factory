// TypeScript, file: src/evidence.test.ts, runtime: Node.js 22+, target: Node test runner
import test from "node:test";
import assert from "node:assert/strict";
import { extractEvidenceReferences, verifyEvidenceReferences, type EvidenceVerifier } from "./evidence.js";

test("extracts, normalizes and deduplicates public HTTP references", () => {
  const refs = extractEvidenceReferences("See [guide](https://example.org/a#section) and https://example.org/a. Also https://openai.com/docs");
  assert.equal(refs.length, 2);
  assert.equal(refs[0].url, "https://example.org/a");
  assert.equal(refs[0].occurrences, 2);
  assert.equal(refs[0].status, "unverified");
});

test("rejects unsafe schemes, credential-bearing URLs, local hosts and IP literals", () => {
  const refs = extractEvidenceReferences([
    "javascript:alert(1)",
    "https://user:pass@example.org/private",
    "http://localhost/admin",
    "http://127.0.0.1/private",
    "http://192.168.1.1/private",
    "http://[::1]/private",
    "http://[fd00::1]/private",
    "http://service.internal/status",
    "https://example.org/valid"
  ].join(" "));
  assert.equal(refs.length, 1);
  assert.equal(refs[0].host, "example.org");
});

test("does not claim verification when no verifier is configured", async () => {
  const refs = await verifyEvidenceReferences("Source: https://example.org/paper");
  assert.equal(refs[0].status, "unverified");
  assert.match(refs[0].reason, /nessuna richiesta di rete/i);
});

test("accepts a verifier result only when it is bound to the exact reference and host", async () => {
  const verifier: EvidenceVerifier = {
    id: "test-verifier",
    async verify(reference) {
      return {
        referenceId: reference.id,
        sourceUrl: reference.url,
        status: "supports_claim",
        matchedClaim: "The cited claim",
        evidenceSummary: "The page explicitly supports the bounded claim.",
        checkedAt: "2026-12-22T00:00:00.000Z"
      };
    }
  };
  const refs = await verifyEvidenceReferences("Source: https://example.org/paper", verifier);
  assert.equal(refs[0].status, "supports_claim");
  assert.equal(refs[0].verifier, "test-verifier");
});

test("rejects mismatched verifier IDs and cross-host source substitutions", async () => {
  const verifier: EvidenceVerifier = {
    id: "untrusted-test-verifier",
    async verify(reference) {
      return {
        referenceId: "another-reference",
        sourceUrl: "https://attacker.example/redirected",
        status: "supports_claim",
        matchedClaim: "Claim",
        evidenceSummary: "Summary",
        checkedAt: "2026-12-22T00:00:00.000Z"
      };
    }
  };
  const refs = await verifyEvidenceReferences("Source: https://example.org/paper", verifier);
  assert.equal(refs[0].status, "unverified");
  assert.match(refs[0].reason, /non valida/i);
});

test("caps the number of unique references", () => {
  const content = Array.from({ length: 30 }, (_, index) => "https://example.org/" + index).join(" ");
  assert.equal(extractEvidenceReferences(content).length, 20);
});
