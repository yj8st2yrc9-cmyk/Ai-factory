import test from "node:test";
import assert from "node:assert/strict";
import { replayTape } from "./replay.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

test("replay is deterministic and never emits an order", () => {
  const tape = buildSyntheticTape();
  const first = replayTape(tape);
  const second = replayTape(tape);
  assert.deepEqual(first.metrics, second.metrics);
  assert.equal(first.execution, "none");
  assert.equal(first.paperOnly, true);
  assert.deepEqual(first.orders, []);
  assert.equal(first.assessments.every(item => item.order === null && item.contractVersion === "mehy.assessment.v1"), true);
  assert.equal(first.journal.length >= first.assessments.length, true);
  assert.equal(first.journal.every(entry => entry.assessment.experimentId === "signal.momentum.v4"), true);
});

test("replay assessments do not see future tape events", () => {
  const tape = buildSyntheticTape();
  const result = replayTape(tape);
  for (const assessment of result.assessments) {
    assert.equal(assessment.asOfUtc <= tape.events[tape.events.length - 1].timestampUtc, true);
    if (assessment.signal.lastTradeUtc) {
      assert.equal(assessment.signal.lastTradeUtc <= assessment.asOfUtc, true);
    }
    assert.equal(assessment.tape.eventCount <= tape.events.filter(event => event.timestampUtc <= assessment.asOfUtc).length, true);
  }
});

test("replay reports hit rate, drawdown and depth slippage on the synthetic tape", () => {
  const result = replayTape(buildSyntheticTape());
  assert.ok(result.metrics.paperEntries >= 1);
  assert.ok(result.metrics.closedTrades >= 1);
  assert.ok(result.metrics.hitRate);
  assert.ok(result.metrics.maxDrawdown);
  assert.ok(result.metrics.averageSlippage);
  assert.equal(Number(result.metrics.averageSlippage) >= 0, true);
  assert.equal(result.metrics.endingCashUsd, result.metrics.endingEquityUsd);
  const fills = result.journal.filter(entry => entry.paperFill);
  assert.equal(fills.every(entry => entry.paperFill?.complete === true), true);
  assert.equal(fills.every(entry => entry.paperFill?.vwap && entry.paperFill.mid), true);
  assert.equal(fills.every(entry => /slippage/.test(entry.note) && /No live order/.test(entry.note)), true);
});

test("meme universe replay stays flat", () => {
  const result = replayTape(buildSyntheticTape(), {
    startingCashUsd: "500.00",
    feeBps: "10",
    context: {
      universe: "meme_high_risk",
      paperNotionalUsd: "25.00",
      maxSpread: "0.005",
      minExecutableDepthUsd: "50.00",
      momentumLookbackTrades: 8,
      momentumEntry: "0.008",
      momentumExit: "-0.004",
      maxQuoteAgeMs: 60_000,
      inPaperPosition: false,
      maxDepthShare: "0.05",
      minPaperNotionalUsd: "5.00"
    }
  });
  assert.equal(result.metrics.paperEntries, 0);
  assert.equal(result.metrics.closedTrades, 0);
  assert.equal(result.metrics.endingCashUsd, "500.00");
  assert.equal(result.assessments.every(item => item.action === "NO_TRADE"), true);
});
