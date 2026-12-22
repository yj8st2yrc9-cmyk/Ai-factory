import test from "node:test";
import assert from "node:assert/strict";
import { CapabilityAttestationRegistry } from "./capability-attestation.js";

test("only source-controlled contract runners can create attestations", async () => {
  const store = new CapabilityAttestationRegistry([{
    agentId: "agent-a",
    capability: "coding", testId: "adapter.coding.contract",
    run: () => "local://coding-contract/pass"
  }]);
  assert.equal(typeof (store as unknown as { recordContractTest?: unknown }).recordContractTest, "undefined");
  await assert.rejects(store.runApprovedContractTest("agent-a", "coding", "provider.self.reported"), /not approved/i);
  await assert.rejects(store.runApprovedContractTest("agent-a", "unknown", "adapter.coding.contract"), /not approved/i);
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
});

test("a passing approved local runner creates a time-bounded attestation", async () => {
  let clock = new Date("2026-12-22T00:00:00.000Z");
  const store = new CapabilityAttestationRegistry(
    [{ agentId: "agent-a", capability: "coding", testId: "adapter.coding.contract", run: agentId => "local://contracts/" + agentId + "/coding" }],
    60_000,
    () => clock
  );
  const record = await store.runApprovedContractTest("agent-a", "coding", "adapter.coding.contract");
  assert.equal(record?.verifiedBy, "system");
  assert.equal(record?.method, "local_contract_test");
  assert.equal(record?.evidenceRef, "local://contracts/agent-a/coding");
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), ["coding"]);
  assert.deepEqual(store.getVerifiedCapabilities("agent-b"), []);
  clock = new Date("2026-12-22T00:01:01.000Z");
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
  assert.equal(store.list("agent-a")[0].status, "expired");
});

test("a failed approved runner revokes a previously active attestation", async () => {
  let shouldFail = false;
  const store = new CapabilityAttestationRegistry([{
    agentId: "agent-a",
    capability: "coding", testId: "contract",
    run: () => { if (shouldFail) throw new Error("local contract mismatch"); return "local://run/pass"; }
  }]);
  await store.runApprovedContractTest("agent-a", "coding", "contract");
  shouldFail = true;
  assert.equal(await store.runApprovedContractTest("agent-a", "coding", "contract"), null);
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
  assert.equal(store.list("agent-a")[0].status, "revoked");
  assert.deepEqual(store.auditLog().map(event => event.type), ["attested", "test_failed"]);
});

test("operator revocation is auditable and returned records are defensive copies", async () => {
  const store = new CapabilityAttestationRegistry([{
    agentId: "agent-a",
    capability: "research", testId: "contract", run: () => "local://research/pass"
  }]);
  await store.runApprovedContractTest("agent-a", "research", "contract");
  const returned = store.list("agent-a");
  returned[0].status = "revoked";
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), ["research"]);
  assert.equal(store.revoke("agent-a", "research", "operator-ticket-9"), true);
  assert.equal(store.revoke("agent-a", "research", "operator-ticket-10"), false);
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
  assert.equal(store.auditLog().at(-1)?.actor, "operator");
});

test("unknown contracts, empty evidence and invalid TTL are rejected or fail closed", async () => {
  assert.throws(() => new CapabilityAttestationRegistry([{ agentId: "agent-a", capability: "coding", testId: "", run: () => "x" }]), /unique non-empty/i);
  assert.throws(() => new CapabilityAttestationRegistry([], 0), /TTL/i);
  const store = new CapabilityAttestationRegistry([{ agentId: "agent-a", capability: "coding", testId: "contract", run: () => "" }]);
  assert.equal(await store.runApprovedContractTest("agent-a", "coding", "contract"), null);
  await assert.rejects(store.runApprovedContractTest("", "coding", "contract"), /required/i);
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
});

test("an approved contract cannot attest a different adapter identity", async () => {
  const store = new CapabilityAttestationRegistry([{
    agentId: "firecrawl",
    capability: "web-search",
    testId: "firecrawl.search.input-contract.v1",
    run: () => "local://contracts/firecrawl/web-search/input-v1"
  }]);
  await assert.rejects(
    store.runApprovedContractTest("grok", "web-search", "firecrawl.search.input-contract.v1"),
    /not approved/i
  );
  assert.deepEqual(store.getVerifiedCapabilities("grok"), []);
  assert.deepEqual(store.getVerifiedCapabilities("firecrawl"), []);
  const attestation = await store.runApprovedContractTest("firecrawl", "web-search", "firecrawl.search.input-contract.v1");
  assert.equal(attestation?.agentId, "firecrawl");
});
