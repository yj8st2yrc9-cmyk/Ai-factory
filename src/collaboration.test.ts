import test from "node:test";
import assert from "node:assert/strict";
import { rankParticipantsByCapabilityScore, type ParticipantRecord } from "./collaboration.js";

function participant(agentId: string, decision: ParticipantRecord["decision"], capabilityScore?: number | null): ParticipantRecord {
  return {
    agentId, provider: agentId, capabilities: ["coding"], declaredCapabilities: ["coding"],
    verifiedCapabilities: [], matchedCapabilities: ["coding"], decision, reason: "test",
    ...(capabilityScore !== undefined ? { capabilityScore } : {})
  };
}

test("eligible participants rank by measured capability score with stable null-score fallback", () => {
  const input = [
    participant("low", "selected", 42),
    participant("unscored", "selected", null),
    participant("high", "selected", 88),
    participant("blocked", "blocked_cost_policy", 100)
  ];
  const ranked = rankParticipantsByCapabilityScore(input);
  assert.deepEqual(ranked.map(item => item.agentId), ["high", "low", "unscored", "blocked"]);
});

test("participants with equal scores retain their original order", () => {
  const input = [
    participant("first", "selected", 70),
    participant("second", "selected", 70),
    participant("third", "selected", null)
  ];
  assert.deepEqual(rankParticipantsByCapabilityScore(input).map(item => item.agentId), ["first", "second", "third"]);
});
