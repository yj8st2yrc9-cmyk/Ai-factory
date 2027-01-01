import test from "node:test";
import assert from "node:assert/strict";
import { runMehyBrain } from "./brain.js";
import { decisionAfter } from "./clock.js";
import { positionStopPrice, riskSizedNotionalUsd } from "./risk.js";
import { replayTape } from "./replay.js";
import { clearSweepMemory, runParameterSweep } from "./sweep.js";
import { clearTrialsRegister, trialCount } from "./skeptic.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

test("an open paper position can exit even when RISK vetoes a new entry", () => {
  const tape = buildSyntheticTape();
  const asOf = decisionAfter(tape.events[40].timestampUtc);
  const open = runMehyBrain({
    tape,
    asOfUtc: asOf,
    context: {
      inPaperPosition: true,
      paperEntryPrice: "100",
      paperStopPrice: "1000000",
      paperPeakPrice: "101"
    }
  });
  assert.equal(open.action, "PAPER_EXIT_CANDIDATE");
  assert.equal(open.exitBlockedReason, null);
  assert.equal(open.order, null);

  const flat = runMehyBrain({ tape, asOfUtc: asOf });
  if (flat.riskVeto) assert.notEqual(flat.action, "PAPER_LONG_CANDIDATE");
});

test("a stale quote cannot close a paper position and the journal records why", () => {
  const tape = buildSyntheticTape();
  const staleAsOf = "2026-12-31T13:00:00.000Z";
  const decision = runMehyBrain({
    tape,
    asOfUtc: staleAsOf,
    context: { inPaperPosition: true, paperEntryPrice: "100", paperStopPrice: "1000000" }
  });
  assert.notEqual(decision.action, "PAPER_EXIT_CANDIDATE");
  assert.equal(decision.exitBlockedReason, "USCITA_PREZZO_STANTIO");
  assert.equal(decision.journal.some(line => line.includes("USCITA_PREZZO_STANTIO")), true);
});

test("sizing, exit and journal share one stop that never exceeds the 15 percent hard loss", () => {
  const stop = positionStopPrice("100", "1");
  assert.equal(stop, "98.00000000");
  const wide = positionStopPrice("100", "20");
  assert.equal(wide, "85.00000000");
  const sized = riskSizedNotionalUsd({
    accountUsd: "500",
    entryPrice: "100",
    stopPrice: stop,
    brakeMultiplier: "1",
    costRate: "0.002"
  });
  assert.ok(sized);
  const loss = Number(sized) * ((100 - Number(stop)) / 100 + 0.004);
  assert.equal(loss <= 2.5 + 1e-6, true);

  const tape = buildSyntheticTape();
  const decision = runMehyBrain({
    tape,
    asOfUtc: decisionAfter(tape.events[40].timestampUtc),
    context: { inPaperPosition: true, paperEntryPrice: "100", paperStopPrice: stop, paperPeakPrice: "100" }
  });
  assert.equal(decision.positionStopPrice, stop);
  const replay = replayTape(tape);
  const lesson = replay.journal.find(entry => entry.lesson)?.lesson;
  if (lesson) assert.match(lesson.context, /stop /);
});

test("repeating the same sweep does not add trials and returns the same score", () => {
  clearTrialsRegister();
  clearSweepMemory();
  const tape = buildSyntheticTape();
  const asOf = decisionAfter(tape.events[tape.events.length - 1].timestampUtc);
  const first = runParameterSweep(tape, asOf);
  const afterFirst = trialCount();
  const second = runParameterSweep(tape, asOf);
  const later = decisionAfter(asOf);
  const third = runParameterSweep(tape, later);
  assert.equal(first.trialsAdded <= 9, true);
  assert.equal(trialCount(), afterFirst);
  assert.deepEqual(second, first);
  const afterSecond = trialCount();
  runParameterSweep(tape, later);
  assert.equal(trialCount(), afterSecond);
  assert.equal(third.bestLookback, first.bestLookback);
  assert.equal(third.bestScore, first.bestScore);
  assert.equal(third.trialsAdded, 0);
});
