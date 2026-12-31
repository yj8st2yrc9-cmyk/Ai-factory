import test from "node:test";
import assert from "node:assert/strict";
import {
  FROZEN_NVDA_RECEIPT,
  MEHY_SPECIALISTS,
  TOOL_CANDIDATES,
  asMetaPaperOrder,
  runMehyFloor
} from "./mehy-floor.js";

test("registers the ten specialists and grants no tool an order", () => {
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
  assert.match(floor.notes.find(note => note.specialist === "CHIEF")?.statement ?? "", /cannot clear/);
});
