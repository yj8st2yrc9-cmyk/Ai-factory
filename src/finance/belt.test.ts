import test from "node:test";
import assert from "node:assert/strict";
import { judgeLead, runPublicBelt, type LeadFacts } from "./belt.js";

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
