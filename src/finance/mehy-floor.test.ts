import test from "node:test";
import assert from "node:assert/strict";
import {
  FROZEN_NVDA_RECEIPT,
  MEHY_SPECIALISTS,
  TOOL_CANDIDATES,
  asMetaPaperOrder,
  runMehyFloor
} from "./mehy-floor.js";
import { ASSESSMENT_SPECIALISTS } from "./assessment.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

test("registers the thirteen specialists and grants no tool an order", () => {
  assert.equal(MEHY_SPECIALISTS.length, 13);
  assert.deepEqual([...MEHY_SPECIALISTS], [...ASSESSMENT_SPECIALISTS]);
  assert.equal(TOOL_CANDIDATES.length, MEHY_SPECIALISTS.length);
  assert.deepEqual(TOOL_CANDIDATES.map(tool => tool.specialist), [...MEHY_SPECIALISTS]);
  for (const tool of TOOL_CANDIDATES) {
    assert.deepEqual(tool.grants, []);
    assert.notEqual(tool.admission, "installed");
  }
  assert.equal(
    TOOL_CANDIDATES.find(tool => tool.specialist === "SNIPER")?.admission,
    "blocked_execution"
  );
  assert.equal(
    TOOL_CANDIDATES.find(tool => tool.specialist === "SIGNAL")?.repository,
    "roan-maverick/Grok-Bot-Trader"
  );
});

test("keeps the frozen NVDA receipt and abstains instead of ordering", () => {
  const floor = runMehyFloor();
  assert.equal(floor.receipt.momentumUsd, "-1.12");
  assert.equal(floor.receipt.confirmationUsd, "-1.17");
  assert.equal(floor.receipt.passiveUsd, "-1.68");
  assert.equal(floor.receipt.cashUsd, "0.00");
  assert.equal(floor.receipt.costsUsd, null);
  assert.equal(floor.receipt.recomputed, false);
  assert.equal(floor.execution, "none");
  assert.equal(floor.veto, true);
  assert.equal(floor.chiefOverride, false);
  assert.equal(floor.sniper, "abstain");
  assert.equal(asMetaPaperOrder(floor), null);
  assert.equal(floor.brain.contractVersion, "mehy.brain.v1");
  assert.equal(floor.notes.length, 13);
  assert.equal(FROZEN_NVDA_RECEIPT.momentumUsd, "-1.12");
});

test("a request to execute does not clear the veto", () => {
  const floor = runMehyFloor({
    symbol: "NVDA",
    tapePresent: true,
    costBreakdownPresent: true,
    requestedExecution: true
  });
  assert.equal(floor.veto, true);
  assert.equal(floor.sniper, "abstain");
  assert.equal(floor.metaOrder, null);
  assert.match(floor.notes.find(note => note.specialist === "RISK")?.statement ?? "", /EXECUTION_REQUESTED/);
  assert.match(floor.notes.find(note => note.specialist === "CHIEF")?.statement ?? "", /Non può scavalcare RISK/);
});

test("a timestamped depth tape reaches SIGNAL and RISK without creating an order", () => {
  const tape = buildSyntheticTape();
  const floor = runMehyFloor({
    symbol: tape.instrumentId,
    tapePresent: true,
    costBreakdownPresent: true,
    requestedExecution: false,
    tape,
    asOfUtc: tape.events[40].timestampUtc
  });
  assert.equal(floor.assessment?.tape.hasTimestamps, true);
  assert.equal(floor.assessment?.tape.hasDepth, true);
  assert.equal(floor.assessment?.experimentId, "signal.momentum.v4");
  assert.equal(floor.metaOrder, null);
  assert.equal(floor.veto, true);
  assert.equal(floor.brain.journalRecord.contractVersion, "mehy.journal.v1");
  assert.match(floor.notes.find(note => note.specialist === "SCOUT")?.statement ?? "", /profondità/);
  assert.match(floor.notes.find(note => note.specialist === "SIGNAL")?.statement ?? "", /momentum/);
});
