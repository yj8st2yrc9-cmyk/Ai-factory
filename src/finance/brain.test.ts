import test from "node:test";
import assert from "node:assert/strict";
import { runMehyBrain } from "./brain.js";
import { DEFAULT_MEHY_FEEDS } from "./feeds.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

test("brain pipeline collects every specialist and never emits an order", () => {
  const tape = buildSyntheticTape();
  const decision = runMehyBrain({ tape, asOfUtc: tape.events[40].timestampUtc });
  assert.equal(decision.contractVersion, "mehy.brain.v1");
  assert.equal(decision.execution, "none");
  assert.equal(decision.order, null);
  assert.equal(decision.sizeUsd, "0");
  assert.deepEqual(decision.opinions.map(item => item.specialist), [
    "SCOUT", "FUNDAMENTAL", "MACRO", "SHILL", "WHALE", "RUG",
    "CHIEF", "SIGNAL", "SNIPER", "EXIT", "RISK", "SKEPTIC", "JOURNAL"
  ]);
  assert.equal(decision.journalRecord.contractVersion, "mehy.journal.v1");
  assert.equal(decision.paperDecision.live, false);
  assert.equal(decision.paperDecision.liveOrder, null);
  assert.equal(decision.feeds.fundamental, "unavailable");
  assert.equal(decision.opinions.find(item => item.specialist === "SCOUT")?.stance, "support");
  assert.equal(decision.opinions.find(item => item.specialist === "FUNDAMENTAL")?.status, "valid");
  assert.equal(decision.opinions.find(item => item.specialist === "MACRO")?.stance, "abstain");
  assert.equal(decision.opinions.find(item => item.specialist === "SHILL")?.stance, "abstain");
  assert.equal(decision.opinions.find(item => item.specialist === "WHALE")?.status, "valid");
  assert.equal(decision.opinions.find(item => item.specialist === "SNIPER")?.statement.includes("Nessun ordine"), true);
  assert.equal(decision.journal.some(line => line.includes("execution none")), true);
});

test("missing tape and meme universe stay no-trade through CHIEF and RISK", () => {
  const absent = runMehyBrain({ tape: null, asOfUtc: "2026-12-31T12:00:00.000Z" });
  assert.equal(absent.action, "NO_TRADE");
  assert.equal(absent.riskVeto, true);
  assert.equal(absent.chiefProposal, "NO_TRADE");

  const tape = buildSyntheticTape();
  const meme = runMehyBrain({
    tape,
    asOfUtc: tape.events[40].timestampUtc,
    context: { universe: "meme_high_risk" }
  });
  assert.equal(meme.action, "NO_TRADE");
  assert.equal(meme.riskReasons.includes("MEME_NON_OPERABILE"), true);
  assert.equal(meme.opinions.find(item => item.specialist === "RUG")?.stance, "oppose");
});

test("unavailable feeds stay stubs and do not invent filings or wallets", () => {
  assert.equal(DEFAULT_MEHY_FEEDS.fundamental.status, "unavailable");
  assert.equal(DEFAULT_MEHY_FEEDS.fundamental.read("BTC-USD", "2026-12-31T12:00:00.000Z"), null);
  assert.equal(DEFAULT_MEHY_FEEDS.chain.read("PEPE-USD", "2026-12-31T12:00:00.000Z"), null);
  const tape = buildSyntheticTape();
  const decision = runMehyBrain({ tape, asOfUtc: tape.events[40].timestampUtc });
  assert.match(decision.opinions.find(item => item.specialist === "WHALE")?.statement ?? "", /wallet/);
  assert.match(decision.opinions.find(item => item.specialist === "FUNDAMENTAL")?.statement ?? "", /filing/);
});
