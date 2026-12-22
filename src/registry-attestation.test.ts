import test from "node:test";
import assert from "node:assert/strict";
import {
  listCapabilityAttestations,
  listCapabilityAttestationAudit,
  runCapabilityContractTest,
  revokeCapabilityAttestation
} from "./registry.js";

test("production registry exposes no verified capability without an approved local contract", async () => {
  assert.deepEqual(listCapabilityAttestations(), []);
  assert.deepEqual(listCapabilityAttestationAudit(), []);
  await assert.rejects(
    runCapabilityContractTest("firecrawl", "web-search", "unapproved.test"),
    /not approved/i
  );
});

test("unknown attestation cannot be revoked or fabricated through the public registry API", () => {
  assert.equal(revokeCapabilityAttestation("firecrawl", "web-search", "operator-check"), false);
  assert.deepEqual(listCapabilityAttestations("firecrawl"), []);
});

test("production contracts cannot be borrowed by another agent identity", async () => {
  await assert.rejects(
    runCapabilityContractTest("grok", "web-search", "firecrawl.search.input-contract.v1"),
    /not approved/i
  );
  assert.deepEqual(listCapabilityAttestations("grok"), []);
});

test("approved Firecrawl local input contracts attest only the capabilities they validate", async () => {
  const search = await runCapabilityContractTest("firecrawl", "web-search", "firecrawl.search.input-contract.v1");
  assert.equal(search?.evidenceRef, "local://contracts/firecrawl/web-search/input-v1");
  assert.deepEqual(
    (await import("./registry.js")).listUniversalRegistry().find(entry => entry.id === "firecrawl")?.verifiedCapabilities,
    ["web-search"]
  );

  const scrape = await runCapabilityContractTest("firecrawl", "web-scrape", "firecrawl.scrape.input-contract.v1");
  assert.equal(scrape?.evidenceRef, "local://contracts/firecrawl/web-scrape/input-v1");
  assert.deepEqual(
    (await import("./registry.js")).listUniversalRegistry().find(entry => entry.id === "firecrawl")?.verifiedCapabilities,
    ["web-scrape", "web-search"]
  );
});

test("Firecrawl OSINT search contract attests only public-source research input", async () => {
  const result = await runCapabilityContractTest("firecrawl", "osint-research", "firecrawl.osint-search.input-contract.v1");
  assert.equal(result?.evidenceRef, "local://contracts/firecrawl/osint-search/input-v1");
  assert.deepEqual(
    (await import("./registry.js")).listUniversalRegistry().find(entry => entry.id === "firecrawl")?.verifiedCapabilities,
    ["osint-research", "web-scrape", "web-search"]
  );
});

test("operator revocation removes a locally attested Firecrawl capability", async () => {
  assert.equal(revokeCapabilityAttestation("firecrawl", "web-search", "operator-test-revocation"), true);
  assert.deepEqual(
    (await import("./registry.js")).listUniversalRegistry().find(entry => entry.id === "firecrawl")?.verifiedCapabilities,
    ["osint-research", "web-scrape"]
  );
  assert.equal(listCapabilityAttestationAudit().at(-1)?.type, "revoked");
});
