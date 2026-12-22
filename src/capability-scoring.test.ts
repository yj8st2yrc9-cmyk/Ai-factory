import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreCapabilityCandidate } from "./capability-scoring.js";

const eligible = {
  capabilityMatched: true,
  capabilityVerified: true,
  operatorGranted: true,
  costPolicyEligible: true,
  quotaAvailable: true,
  configured: true,
  operationSupported: true
};

test("verified capability scores without inventing missing performance history", () => {
  const result = scoreCapabilityCandidate(eligible);
  assert.equal(result.eligible, true);
  assert.equal(result.score, 100);
  assert.deepEqual(result.evidenceUsed, ["verified_capability"]);
  assert.equal(result.components.historicalSuccess, null);
  assert.equal(result.components.latency, null);
  assert.equal(result.components.runtime, null);
});

test("observed success, latency and runtime evidence contribute deterministically", () => {
  const result = scoreCapabilityCandidate({
    ...eligible,
    successRate: 0.8,
    meanLatencyMs: 15_000,
    runtimeAvailable: true
  });
  assert.equal(result.eligible, true);
  assert.equal(result.score, 86);
  assert.equal(result.components.historicalSuccess, 24);
  assert.equal(result.components.latency, 8);
  assert.equal(result.components.runtime, 10);
});

test("missing history is omitted rather than scored as zero", () => {
  const result = scoreCapabilityCandidate({
    ...eligible,
    capabilityVerified: false,
    successRate: undefined,
    meanLatencyMs: undefined
  });
  assert.equal(result.eligible, true);
  assert.equal(result.score, null);
  assert.equal(result.components.historicalSuccess, null);
  assert.equal(result.components.latency, null);
});

test("hard authorization, cost, quota and configuration gates override ranking", () => {
  const result = scoreCapabilityCandidate({
    ...eligible,
    operatorGranted: false,
    costPolicyEligible: false,
    quotaAvailable: false,
    configured: false
  });
  assert.equal(result.eligible, false);
  assert.equal(result.score, null);
  assert.deepEqual(result.blockedReasons, [
    "adapter_not_configured",
    "operator_grant_missing",
    "cost_policy_blocked",
    "quota_unavailable"
  ]);
});

test("unverified but matched capability can be ranked without being represented as verified", () => {
  const result = scoreCapabilityCandidate({
    ...eligible,
    capabilityVerified: false,
    successRate: 0.5,
    runtimeAvailable: false
  });
  assert.equal(result.eligible, true);
  assert.equal(result.components.verifiedCapability, 0);
  assert.equal(result.components.historicalSuccess, 15);
  assert.equal(result.components.runtime, 0);
  assert.equal(result.score, 33);
});
