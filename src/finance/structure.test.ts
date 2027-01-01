import test from "node:test";
import assert from "node:assert/strict";
import { assessTape } from "./assessment.js";
import { runMehyBrain } from "./brain.js";
import { leadFactsFromTape } from "./belt.js";
import { isMehyFinanceRequest, runMehyFinanceRequest } from "./meta-bridge.js";
import { createMehyPaperBook, recordPaperDecision } from "./paper-decision.js";
import { readRadarTab } from "./radar-report.js";
import { evaluateRisk } from "./risk.js";
import { MEHY_SPECIALISTS } from "./specialists.js";
import { buildSyntheticTape } from "./synthetic-tape.js";
import { runMehyFloor } from "./mehy-floor.js";

test("floor, assessment and Radar share one brain pipeline and one specialist list", () => {
  const tape = buildSyntheticTape();
  const asOf = tape.events[40].timestampUtc;
  const brain = runMehyBrain({ tape, asOfUtc: asOf });
  const assessment = assessTape(tape, asOf);
  const floor = runMehyFloor({
    symbol: tape.instrumentId,
    tapePresent: true,
    costBreakdownPresent: true,
    requestedExecution: false,
    tape,
    asOfUtc: asOf
  });
  const radar = readRadarTab(tape);
  assert.deepEqual(brain.opinions.map(item => item.specialist), [...MEHY_SPECIALISTS]);
  assert.deepEqual(assessment.specialists.map(item => item.specialist), [...MEHY_SPECIALISTS]);
  assert.deepEqual(floor.notes.map(item => item.specialist), [...MEHY_SPECIALISTS]);
  assert.equal(assessment.action, brain.action);
  assert.equal(floor.brain.action, brain.action);
  assert.equal(radar.brain.contractVersion, "mehy.brain.v1");
  assert.equal(assessment.journal.contractVersion, "mehy.journal.v1");
  assert.equal(radar.replay.lastJournal?.record.contractVersion, "mehy.journal.v1");
});

test("RISK is the single authority and missing feeds stay unknown", () => {
  const facts = leadFactsFromTape(buildSyntheticTape(), "liquid_spot");
  assert.equal(facts.lpLocked, null);
  assert.equal(facts.devSupplyShare, null);
  assert.equal(facts.topHolderCluster, null);
  assert.equal(facts.socialPosts, null);
  const risk = evaluateRisk({
    tapePresent: false,
    windowEmpty: false,
    hasTimestamps: false,
    hasDepth: false,
    quotePresent: false,
    tradePresent: false,
    spread: null,
    maxSpread: "0.005",
    quoteAgeMs: null,
    maxQuoteAgeMs: 60_000,
    executableDepthUsd: null,
    minExecutableDepthUsd: "50.00",
    paperNotionalUsd: "25.00",
    maxDepthShare: "0.05",
    minPaperNotionalUsd: "5.00",
    buyFillComplete: null,
    sellFillComplete: null,
    universe: "liquid_spot",
    momentumComplete: false,
    sniperReady: null,
    rugOppose: false,
    shillCampaign: false,
    currencyUsd: true,
    qualityComplete: false,
    lpLocked: null,
    devSupplyShare: null,
    topHolderCluster: null,
    socialPosts: null,
    requestedLiveExecution: true
  });
  assert.equal(risk.contractVersion, "mehy.risk.v1");
  assert.equal(risk.veto, true);
  assert.equal(risk.liveOrder, null);
  assert.equal(risk.reasons.includes("EXECUTION_REQUESTED"), true);
});

test("paper Meta decision can be recorded only on the paper ledger", () => {
  const tape = buildSyntheticTape();
  const brain = runMehyBrain({ tape, asOfUtc: tape.events[40].timestampUtc });
  assert.equal(brain.paperDecision.live, false);
  assert.equal(brain.paperDecision.liveOrder, null);
  const book = createMehyPaperBook(500);
  if (brain.paperDecision.ledgerOrder) {
    const next = recordPaperDecision(book, brain.paperDecision);
    assert.equal(next.mode, "paper");
    assert.equal(next.events.length, 1);
    assert.equal(book.events.length, 0);
  } else {
    assert.equal(recordPaperDecision(book, brain.paperDecision).events.length, 0);
  }
  assert.throws(
    () => recordPaperDecision(book, { ...brain.paperDecision, live: true as false }),
    /Live execution is impossible/
  );
});

test("Meta finance bridge calls the brain and stays paper-only", async () => {
  assert.equal(isMehyFinanceRequest("Implement and verify a TypeScript feature"), false);
  assert.equal(isMehyFinanceRequest("Analizza il Radar Mehy in paper trading"), true);
  const result = await runMehyFinanceRequest("Radar Mehy", { liveFeeds: false });
  assert.equal(result.live, false);
  assert.equal(result.paperOnly, true);
  assert.equal(result.brain.order, null);
  assert.equal(result.paperDecision.liveOrder, null);
});
