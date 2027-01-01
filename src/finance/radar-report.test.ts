import test from "node:test";
import assert from "node:assert/strict";
import { readRadarTab } from "./radar-report.js";

test("Radar tab payload includes tape, assessment, journal metrics and no orders", () => {
  const report = readRadarTab();
  assert.equal(report.tab, "Radar");
  assert.equal(report.tapeSource, "synthetic");
  assert.equal(report.execution, "none");
  assert.equal(report.paperOnly, true);
  assert.equal(report.trading212.status, "unavailable");
  assert.equal(report.tape.hasTimestamps, true);
  assert.equal(report.tape.hasDepth, true);
  assert.equal(report.latestAssessment.contractVersion, "mehy.assessment.v1");
  assert.equal(report.brain.contractVersion, "mehy.brain.v1");
  assert.equal(report.brain.opinions.length, 13);
  assert.equal(report.brain.order, null);
  assert.equal(report.latestAssessment.order, null);
  assert.equal(report.replay.contractVersion, "mehy.replay.v1");
  assert.ok(report.replay.metrics.hitRate);
  assert.ok(report.replay.metrics.maxDrawdown);
  assert.ok(report.replay.metrics.averageSlippage);
  assert.ok(report.replay.journalCount > 0);
  assert.equal(report.replay.lastJournal?.assessment.experimentId, "signal.momentum.v4");
  assert.deepEqual(report.orders, []);
  assert.equal(report.belt.orders.length, 0);
});
