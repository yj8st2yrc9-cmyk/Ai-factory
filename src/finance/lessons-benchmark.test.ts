import test from "node:test";
import assert from "node:assert/strict";
import { activeLessons, scoreLessonBenchmark, type ClosedLesson } from "./lessons.js";
import type { JournalLesson } from "./journal.js";

function lesson(benchmark: JournalLesson["benchmark"]): JournalLesson {
  return {
    trade: "sell 1",
    expectedFill: "100",
    actualFill: "101",
    expectedSlippage: "0.001",
    actualSlippage: "0.001",
    worstPointR: "0.1",
    context: "SYN-BTC uscita",
    ruleFollowed: true,
    lesson: "Uscita paper registrata: confrontare fill atteso e fill osservato.",
    excessVsFlat: "0.01000000",
    excessVsHold: benchmark === "beat" ? "0.00400000" : "0.00000000",
    benchmark
  };
}

test("lesson excess is trade return minus flat and hold benchmarks", () => {
  const beat = scoreLessonBenchmark(0.03, 0.01);
  assert.equal(beat.excessVsFlat, "0.03000000");
  assert.equal(beat.excessVsHold, "0.02000000");
  assert.equal(beat.benchmark, "beat");
  const rode = scoreLessonBenchmark(0.02, 0.02);
  assert.equal(rode.excessVsHold, "0.00000000");
  assert.equal(rode.benchmark, "market");
  const missing = scoreLessonBenchmark(0.02, null);
  assert.equal(missing.benchmark, "non disponibile");
});

test("only recurring benchmark-beating lessons closed before the decision become active", () => {
  const closed = (benchmark: JournalLesson["benchmark"], closedAtUtc: string): ClosedLesson => ({
    instrumentId: "SYN-BTC",
    closedAtUtc,
    lesson: lesson(benchmark)
  });
  const market = [1, 2, 3].map(index => closed("market", `2026-12-31T12:0${index}:00.000Z`));
  const beat = [1, 2, 3].map(index => closed("beat", `2026-12-31T12:0${index}:00.000Z`));
  const missing = [1, 2, 3].map(index => closed("non disponibile", `2026-12-31T12:0${index}:00.000Z`));
  assert.equal(activeLessons(market, "SYN-BTC", "2026-12-31T12:10:00.000Z").length, 0);
  assert.equal(activeLessons(missing, "SYN-BTC", "2026-12-31T12:10:00.000Z").length, 0);
  assert.equal(activeLessons(beat, "SYN-BTC", "2026-12-31T12:10:00.000Z").length, 1);
  const future = [...beat, closed("beat", "2026-12-31T12:10:00.000Z")];
  assert.equal(activeLessons(future, "SYN-BTC", "2026-12-31T12:10:00.000Z")[0]?.count, 3);
});
