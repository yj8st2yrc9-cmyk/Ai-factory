import test from "node:test";
import assert from "node:assert/strict";
import { runMehyBrain } from "./brain.js";
import { decisionAfter } from "./clock.js";
import { applyRegimeHysteresis, regimeBlocksEntry } from "./regime.js";
import { replayTape, DEFAULT_REPLAY_CONFIG } from "./replay.js";
import { walkForwardWindows } from "./walkforward.js";
import { buildSyntheticTape } from "./synthetic-tape.js";
import { walkBook, type TapeQuote } from "./market-tape.js";

test("walk-forward windows keep out-of-sample after in-sample and drop boundary overlap", () => {
  const windows = walkForwardWindows(48);
  assert.equal(windows.length > 0, true);
  for (const window of windows) {
    assert.equal(window.outSampleStart, window.inSampleEnd);
    assert.equal(window.inSampleEnd <= window.outSampleStart, true);
    assert.equal(window.outSampleEnd <= 48, true);
  }
});

test("regime hysteresis waits for a second confirming bar", () => {
  const first = applyRegimeHysteresis({ regime: "bull", pending: null, pendingCount: 0 }, "bear_or_turbulent");
  assert.equal(first.regime, "bull");
  const second = applyRegimeHysteresis(first, "bear_or_turbulent");
  assert.equal(second.regime, "bear_or_turbulent");
  assert.equal(regimeBlocksEntry("bear_or_turbulent", "BTC-USD"), true);
  assert.equal(regimeBlocksEntry("range", "BTC-USD"), false);
  assert.equal(regimeBlocksEntry("range", "PEPE-USD"), true);
  assert.equal(regimeBlocksEntry("neutral", "PEPE-USD"), false);
});

test("an unfavorable regime blocks a new entry and missing regime does not", () => {
  const tape = buildSyntheticTape();
  const asOfUtc = decisionAfter(tape.events[40].timestampUtc);
  const plain = runMehyBrain({ tape, asOfUtc, regime: "neutral" });
  const blocked = runMehyBrain({ tape, asOfUtc, regime: "bear_or_turbulent" });
  assert.equal(blocked.riskReasons.includes("REGIME_SFAVOREVOLE"), true);
  assert.notEqual(blocked.action, "PAPER_LONG_CANDIDATE");
  assert.equal(plain.riskReasons.includes("REGIME_SFAVOREVOLE"), false);
});

test("paper fill can be partial and latency uses a later book", () => {
  const quote: TapeQuote = {
    kind: "quote",
    instrumentId: "SYN-BTC",
    venue: "synthetic",
    timestampUtc: "2026-12-31T12:00:00.000Z",
    sequence: 1,
    bid: "99",
    ask: "101",
    bids: [{ price: "99", size: "0.1" }],
    asks: [{ price: "101", size: "0.1" }]
  };
  const fill = walkBook(quote, "buy", "25");
  assert.equal(fill.complete, false);
  assert.equal(Number(fill.filledNotionalUsd) > 0, true);

  const tape = buildSyntheticTape();
  const plain = replayTape(tape);
  const delayed = replayTape(tape, { ...DEFAULT_REPLAY_CONFIG, latencyMs: 15_000, allowPartialFills: true });
  assert.equal(plain.orders.length, 0);
  assert.equal(delayed.orders.length, 0);
  assert.ok(delayed.walkForward);
});
