import test from "node:test";
import assert from "node:assert/strict";
import { CapabilityAttestationRegistry } from "./capability-attestation.js";

test("only source-approved local contract tests can attest a capability", () => {
  const store = new CapabilityAttestationRegistry([{ capability: "coding", testIds: ["adapter.coding.contract"] }]);
  assert.throws(() => store.recordContractTest({
    agentId: "agent-a", capability: "coding", testId: "provider.self.reported",
    outcome: "passed", evidenceRef: "provider-claim"
  }), /not approved/i);
  assert.throws(() => store.recordContractTest({
    agentId: "agent-a", capability: "unknown", testId: "adapter.coding.contract",
    outcome: "passed", evidenceRef: "run-1"
  }), /not approved/i);
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
});

test("a passing approved contract test creates a time-bounded attestation", () => {
  let clock = new Date("2026-12-22T00:00:00.000Z");
  const store = new CapabilityAttestationRegistry(
    [{ capability: "coding", testIds: ["adapter.coding.contract"] }],
    60_000,
    () => clock
  );
  const record = store.recordContractTest({
    agentId: "agent-a", capability: "coding", testId: "adapter.coding.contract",
    outcome: "passed", evidenceRef: "ci://run/123/job/456"
  });
  assert.equal(record?.verifiedBy, "system");
  assert.equal(record?.method, "local_contract_test");
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), ["coding"]);
  assert.deepEqual(store.getVerifiedCapabilities("agent-b"), []);
  clock = new Date("2026-12-22T00:01:01.000Z");
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
  assert.equal(store.list("agent-a")[0].status, "expired");
});

test("failed contract test revokes a previously active attestation", () => {
  const store = new CapabilityAttestationRegistry([{ capability: "coding", testIds: ["contract"] }]);
  store.recordContractTest({ agentId: "agent-a", capability: "coding", testId: "contract", outcome: "passed", evidenceRef: "run-1" });
  store.recordContractTest({ agentId: "agent-a", capability: "coding", testId: "contract", outcome: "failed", evidenceRef: "run-2" });
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
  assert.equal(store.list("agent-a")[0].status, "revoked");
  assert.deepEqual(store.auditLog().map(event => event.type), ["attested", "test_failed"]);
});

test("operator revocation is auditable and cannot be undone by mutating returned records", () => {
  const store = new CapabilityAttestationRegistry([{ capability: "research", testIds: ["contract"] }]);
  store.recordContractTest({ agentId: "agent-a", capability: "research", testId: "contract", outcome: "passed", evidenceRef: "run-1" });
  const returned = store.list("agent-a");
  returned[0].status = "revoked";
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), ["research"]);
  assert.equal(store.revoke("agent-a", "research", "operator-ticket-9"), true);
  assert.equal(store.revoke("agent-a", "research", "operator-ticket-10"), false);
  assert.deepEqual(store.getVerifiedCapabilities("agent-a"), []);
  assert.equal(store.auditLog().at(-1)?.actor, "operator");
});

test("unknown capabilities and invalid TTL are rejected", () => {
  assert.throws(() => new CapabilityAttestationRegistry([{ capability: "coding", testIds: [] }]), /at least one/i);
  assert.throws(() => new CapabilityAttestationRegistry([], 0), /TTL/i);
  const store = new CapabilityAttestationRegistry([{ capability: "coding", testIds: ["contract"] }]);
  assert.throws(() => store.recordContractTest({
    agentId: "", capability: "coding", testId: "contract", outcome: "passed", evidenceRef: "run"
  }), /required/i);
});
