import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSESSMENT_SPECIALISTS,
  DEFAULT_ASSESSMENT_CONTEXT,
  assessTape,
  readMomentum
} from "./assessment.js";
import { tapeWindow } from "./market-tape.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

test("assessment uses timestamps and depth and never emits an order", () => {
  const tape = buildSyntheticTape();
  const asOf = tape.events[40].timestampUtc;
  const assessment = assessTape(tape, asOf);
  assert.equal(assessment.contractVersion, "mehy.assessment.v1");
  assert.equal(assessment.experimentId, "signal.momentum.v4");
  assert.equal(assessment.execution, "none");
  assert.equal(assessment.order, null);
  assert.equal(assessment.sizeUsd, "0");
  assert.equal(assessment.tape.hasTimestamps, true);
  assert.equal(assessment.tape.hasDepth, true);
  assert.deepEqual(assessment.specialists.map(item => item.specialist), [...ASSESSMENT_SPECIALISTS]);
  assert.equal(assessment.specialists.find(item => item.specialist === "SNIPER")?.statement.includes("Nessun ordine"), true);
  assert.equal(assessment.risk.reasons.includes("NO_LIVE_ORDERS"), true);
});

test("momentum ignores trades after the as-of timestamp", () => {
  const tape = buildSyntheticTape();
  const early = tape.events[20].timestampUtc;
  const late = tape.events[tape.events.length - 1].timestampUtc;
  const earlySignal = readMomentum(tapeWindow(tape, early).events, 8);
  const lateSignal = readMomentum(tapeWindow(tape, late).events, 8);
  const leaked = readMomentum(tape.events, 8);
  assert.notEqual(earlySignal.lastTradeUtc, lateSignal.lastTradeUtc);
  assert.equal(lateSignal.momentum, leaked.momentum);
  assert.ok(earlySignal.lastTradeUtc && earlySignal.lastTradeUtc <= early);
});

test("missing tape, stale quotes and meme universe stay no-trade", () => {
  const absent = assessTape(null, "2026-12-31T12:00:00.000Z");
  assert.equal(absent.action, "NO_TRADE");
  assert.equal(absent.risk.veto, true);
  assert.equal(absent.risk.reasons.includes("TAPE_ABSENT"), true);

  const tape = buildSyntheticTape();
  const stale = assessTape(tape, "2026-12-31T13:00:00.000Z");
  assert.equal(stale.action, "NO_TRADE");
  assert.equal(stale.risk.reasons.includes("QUOTE_STALE"), true);

  const meme = assessTape(tape, tape.events[40].timestampUtc, {
    ...DEFAULT_ASSESSMENT_CONTEXT,
    universe: "meme_high_risk"
  });
  assert.equal(meme.action, "NO_TRADE");
  assert.equal(meme.risk.reasons.includes("MEME_NON_OPERABILE"), true);
});

test("rising synthetic tape can become a paper long candidate without an order", () => {
  const tape = buildSyntheticTape();
  const asOf = tape.events[40].timestampUtc;
  const assessment = assessTape(tape, asOf);
  assert.equal(assessment.risk.veto, false);
  assert.equal(assessment.action, "PAPER_LONG_CANDIDATE");
  assert.ok(assessment.signal.momentum);
  assert.equal(assessment.order, null);
  assert.equal(assessment.sizeUsd, "0");
  assert.ok(Number(assessment.paperSizeUsd) > 0);
});

test("RISK caps paper size from executable depth and still emits no order", () => {
  const tape = buildSyntheticTape();
  const asOf = tape.events[40].timestampUtc;
  const assessment = assessTape(tape, asOf, {
    ...DEFAULT_ASSESSMENT_CONTEXT,
    paperNotionalUsd: "100000.00",
    maxDepthShare: "0.01",
    minPaperNotionalUsd: "5.00"
  });
  assert.equal(assessment.order, null);
  assert.equal(assessment.sizeUsd, "0");
  assert.equal(assessment.risk.reasons.includes("SIZE_RIDOTTA_DA_PROFONDITA"), true);
  assert.ok(Number(assessment.paperSizeUsd) < 100000);
});
