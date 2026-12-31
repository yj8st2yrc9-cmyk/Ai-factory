import test from "node:test";
import assert from "node:assert/strict";
import { judgeLead, leadFactsFromTape, runPublicBelt, type LeadFacts } from "./belt.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

const complete: LeadFacts = {
  instrumentId: "SYN-COMPLETE",
  universe: "verification",
  currency: "USD",
  eventTimestampUtc: "2026-12-31T17:35:13.658Z",
  executableDepthUsd: "1000.00",
  quality: "complete",
  spread: "0.001",
  lpLocked: true,
  devSupplyShare: "0.02",
  topHolderCluster: "unclustered",
  socialPosts: 3,
  sessionMove: "0.01"
};

test("rejects the public tape and does not order a complete lead", () => {
  const run = runPublicBelt();
  assert.equal(run.scanned, 7);
  assert.equal(run.rejected, 7);
  assert.deepEqual(run.orders, []);
  assert.equal(run.verdicts.every(item => item.sizeUsd === "0"), true);
  const cleared = judgeLead(complete);
  assert.equal(cleared.decision, "CHECKS_CLEARED_NO_ORDER");
  assert.equal(cleared.order, null);
});

test("a complete synthetic tape supplies timestamp and depth, and missing feeds stay unknown", () => {
  const facts = leadFactsFromTape(buildSyntheticTape());
  assert.ok(facts.eventTimestampUtc);
  assert.ok(facts.executableDepthUsd);
  assert.equal(facts.quality, "complete");
  assert.equal(facts.lpLocked, null);
  assert.equal(facts.socialPosts, null);
  const verdict = judgeLead(facts);
  assert.equal(verdict.decision, "NO");
  assert.equal(verdict.reasons.includes("LP_SCONOSCIUTO"), true);
  assert.equal(verdict.order, null);
  assert.equal(verdict.sizeUsd, "0");
});
