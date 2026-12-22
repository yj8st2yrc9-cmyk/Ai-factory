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
