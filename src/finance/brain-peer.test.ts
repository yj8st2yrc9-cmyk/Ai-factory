import test from "node:test";
import assert from "node:assert/strict";
import { runMehyBrain } from "./brain.js";
import { decisionAfter } from "./clock.js";
import { activeLessons, LESSON_RECURRENCE_MIN, type ClosedLesson } from "./lessons.js";
import { reviewSealedAssessments } from "./peer-review.js";
import { replayTape, DEFAULT_REPLAY_CONFIG } from "./replay.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

test("peer review never targets the reviewer and rejects unknown sealed ids", () => {
  const tape = buildSyntheticTape();
  const decision = runMehyBrain({ tape, asOfUtc: decisionAfter(tape.events[40].timestampUtc) });
  assert.equal(decision.peerReviews.every(review => review.reviewer !== review.target), true);
  assert.equal(decision.peerReviews.every(review => review.targetId === `sealed.${review.target}`), true);
  const forged = reviewSealedAssessments(decision.opinions.filter(item => item.specialist !== "SIGNAL"));
  assert.equal(forged.some(review => review.target === "SIGNAL"), false);
});

test("a lesson stays inactive until it recurs and ignores trades closed at or after the decision", () => {
  const lesson = {
    trade: "sell 1",
    expectedFill: "100",
    actualFill: "99",
    expectedSlippage: "0.001",
    actualSlippage: "0.002",
    worstPointR: "0.2",
    context: "SYN-BTC uscita",
    ruleFollowed: true,
    lesson: "Uscita paper registrata: confrontare fill atteso e fill osservato.",
    excessVsFlat: "0.01000000",
    excessVsHold: "0.00400000",
    benchmark: "beat" as const
  };
  const closed: ClosedLesson[] = [1, 2, 3].map(index => ({
    instrumentId: "SYN-BTC",
    closedAtUtc: `2026-12-31T12:0${index}:00.000Z`,
    lesson
  }));
  assert.equal(LESSON_RECURRENCE_MIN, 3);
  assert.equal(activeLessons(closed.slice(0, 2), "SYN-BTC", "2026-12-31T12:10:00.000Z").length, 0);
  assert.equal(activeLessons(closed, "SYN-BTC", "2026-12-31T12:10:00.000Z").length, 1);
  assert.equal(activeLessons(closed, "SYN-BTC", "2026-12-31T12:03:00.000Z").length, 0);
  const future = [...closed, { instrumentId: "SYN-BTC", closedAtUtc: "2026-12-31T12:10:00.000Z", lesson }];
  assert.equal(activeLessons(future, "SYN-BTC", "2026-12-31T12:10:00.000Z")[0]?.count, 3);
});

test("RISK veto and dissent stay visible after peer review", () => {
  const decision = runMehyBrain({ tape: null, asOfUtc: "2026-12-31T12:00:00.000Z" });
  assert.equal(decision.riskVeto, true);
  assert.equal(decision.action, "NO_TRADE");
  assert.equal(decision.order, null);
  assert.equal(decision.dissent.length > 0, true);
  assert.equal(decision.journal.some(line => line.startsWith("DISSENSO")), true);
});

test("recorded window replay reports tear sheet with and without collaboration", () => {
  const tape = buildSyntheticTape();
  const before = replayTape(tape, { ...DEFAULT_REPLAY_CONFIG, collaboration: false });
  const after = replayTape(tape, { ...DEFAULT_REPLAY_CONFIG, collaboration: true });
  assert.equal(before.orders.length, 0);
  assert.equal(after.orders.length, 0);
  assert.ok(before.tearSheet.maxDrawdown);
  assert.ok(after.tearSheet.maxDrawdown);
});
