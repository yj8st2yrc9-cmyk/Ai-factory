import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { BRAIN_CONTRACT } from "./brain.js";
import { createPaperExecutionAdapter } from "./execution.js";
import { createRealtimeEngine } from "./realtime-engine.js";
import {
  appendShadowRecord,
  DEFAULT_SHADOW_LOG_PATH,
  isEphemeralLogPath,
  loadShadowLog,
  resolveShadowLogPath,
  SHADOW_LOG_CONTRACT,
  type ShadowLogRecord
} from "./shadow-log.js";
import {
  SCORECARD_MIN_CLOSED_TRADES,
  buildShadowScorecard,
  formatShadowScorecardItalian
} from "./shadow-scorecard.js";
import type { LiveRadarTapeResult } from "./live-radar-tape.js";
import { buildRadarSyntheticTape } from "./synthetic-tape.js";

function record(overrides: Partial<ShadowLogRecord> & Pick<ShadowLogRecord, "recordedAtUtc" | "instrumentId" | "eventKey">): ShadowLogRecord {
  return {
    contractVersion: SHADOW_LOG_CONTRACT,
    modelVersion: BRAIN_CONTRACT,
    snapshotTimestampUtc: overrides.recordedAtUtc,
    snapshotPrice: "100",
    btcPrice: "100",
    action: "HOLD",
    decisionId: `paper.${overrides.eventKey}`,
    reasons: ["HOLD"],
    risk: { veto: false, reasons: [], brake: "1", paperSizeUsd: "0" },
    fill: null,
    stopPrice: null,
    execution: "none",
    liveOrder: null,
    paperOnly: true,
    ...overrides
  };
}

function durableTestLog(): string {
  const dir = join(process.cwd(), "data/mehy", `test-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  mkdirSync(dir, { recursive: true });
  return join(dir, "shadow-decisions.jsonl");
}

function readyTape(instrumentId: string): LiveRadarTapeResult {
  const tape = buildRadarSyntheticTape(instrumentId);
  return {
    instrumentId,
    tape: { ...tape, venue: "kraken", source: "recorded" },
    asOfUtc: "2026-12-31T12:20:00.000Z",
    market: {
      status: "ready",
      source: "Kraken pubblico: trade e book",
      sourceUrl: "https://api.kraken.com/0/public/",
      observedAtUtc: tape.events.at(-1)?.timestampUtc ?? null,
      reason: null
    }
  };
}

test("shadow log appends and reloads from a durable path", () => {
  assert.equal(DEFAULT_SHADOW_LOG_PATH, "data/mehy/shadow-decisions.jsonl");
  assert.equal(isEphemeralLogPath(resolveShadowLogPath()), false);
  assert.equal(isEphemeralLogPath("/tmp/shadow.jsonl"), true);
  const path = durableTestLog();
  const first = record({ recordedAtUtc: "2026-12-31T12:00:00.000Z", instrumentId: "BTC-USD", eventKey: "BTC-USD|1" });
  const second = record({ recordedAtUtc: "2026-12-31T12:01:00.000Z", instrumentId: "ETH-USD", eventKey: "ETH-USD|1" });
  appendShadowRecord(path, first);
  appendShadowRecord(path, second);
  const loaded = loadShadowLog(path);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0]?.eventKey, "BTC-USD|1");
  assert.equal(loaded[1]?.instrumentId, "ETH-USD");
  assert.equal(loaded.every(item => item.liveOrder === null && item.modelVersion === BRAIN_CONTRACT), true);
  rmSync(join(path, ".."), { recursive: true, force: true });
});

test("scorecard excess is paper return minus flat and hold-BTC at equal exposure", () => {
  const records: ShadowLogRecord[] = [
    record({
      recordedAtUtc: "2026-12-31T12:00:00.000Z",
      instrumentId: "BTC-USD",
      eventKey: "BTC-USD|1",
      snapshotPrice: "100",
      btcPrice: "100",
      action: "PAPER_LONG_CANDIDATE",
      fill: {
        side: "buy",
        timestampUtc: "2026-12-31T12:00:00.000Z",
        filledNotionalUsd: "100",
        filledSize: "1",
        vwap: "100",
        feeUsd: "0",
        complete: true
      },
      execution: "paper"
    }),
    record({
      recordedAtUtc: "2026-12-31T13:00:00.000Z",
      instrumentId: "BTC-USD",
      eventKey: "BTC-USD|2",
      snapshotPrice: "110",
      btcPrice: "104",
      action: "PAPER_EXIT_CANDIDATE",
      fill: {
        side: "sell",
        timestampUtc: "2026-12-31T13:00:00.000Z",
        filledNotionalUsd: "110",
        filledSize: "1",
        vwap: "110",
        feeUsd: "0",
        complete: true
      },
      execution: "paper"
    })
  ];
  const scorecard = buildShadowScorecard({
    records,
    from: "2026-12-31",
    to: "2026-12-31",
    logPath: "data/mehy/shadow-decisions.jsonl"
  });
  const slice = scorecard.instruments[0]!;
  assert.equal(slice.returnRate, "0.02000000");
  assert.equal(slice.excessVsFlat, "0.02000000");
  assert.equal(slice.holdBtcReturn, "0.04000000");
  assert.equal(slice.exposure, "0.50000000");
  assert.equal(slice.holdBtcEqualExposure, "0.02000000");
  assert.equal(slice.excessVsHoldBtc, "0.00000000");
});

test("too few closed trades hide noisy ratios and say so in Italian", () => {
  const records: ShadowLogRecord[] = [];
  for (let index = 0; index < 4; index += 1) {
    const buyAt = `2026-12-31T12:0${index}:00.000Z`;
    const sellAt = `2026-12-31T12:1${index}:00.000Z`;
    records.push(record({
      recordedAtUtc: buyAt,
      instrumentId: "BTC-USD",
      eventKey: `BTC-USD|b${index}`,
      snapshotPrice: "100",
      btcPrice: "100",
      fill: {
        side: "buy",
        timestampUtc: buyAt,
        filledNotionalUsd: "50",
        filledSize: "0.5",
        vwap: "100",
        feeUsd: "0",
        complete: true
      },
      execution: "paper",
      action: "PAPER_LONG_CANDIDATE"
    }));
    records.push(record({
      recordedAtUtc: sellAt,
      instrumentId: "BTC-USD",
      eventKey: `BTC-USD|s${index}`,
      snapshotPrice: "101",
      btcPrice: "101",
      fill: {
        side: "sell",
        timestampUtc: sellAt,
        filledNotionalUsd: "50.5",
        filledSize: "0.5",
        vwap: "101",
        feeUsd: "0",
        complete: true
      },
      execution: "paper",
      action: "PAPER_EXIT_CANDIDATE"
    }));
  }
  assert.equal(records.filter(item => item.fill?.side === "sell").length < SCORECARD_MIN_CLOSED_TRADES, true);
  const scorecard = buildShadowScorecard({
    records,
    from: "2026-12-31",
    to: "2026-12-31",
    logPath: "data/mehy/shadow-decisions.jsonl"
  });
  assert.equal(scorecard.overall.insufficientSample, true);
  assert.equal(scorecard.overall.tearSheet.sharpe, null);
  assert.equal(scorecard.overall.tearSheet.sortino, null);
  assert.equal(scorecard.overall.tearSheet.calmar, null);
  assert.equal(scorecard.overall.tearSheet.winRate, null);
  assert.equal(scorecard.overall.tearSheet.profitFactor, null);
  assert.match(formatShadowScorecardItalian(scorecard), /Campione insufficiente/);
  assert.match(formatShadowScorecardItalian(scorecard), /non disponibili/);
});

test("realtime loop persists every paper decision and reloads the same log", async () => {
  const path = durableTestLog();
  const engine = createRealtimeEngine({
    instruments: ["BTC-USD"],
    loadTape: async () => readyTape("BTC-USD"),
    adapter: createPaperExecutionAdapter(),
    persistLog: true,
    logPath: path,
    now: () => "2026-12-31T12:20:01.000Z"
  });
  await engine.tick();
  const first = loadShadowLog(path);
  assert.equal(first.length, 1);
  assert.equal(first[0]?.modelVersion, BRAIN_CONTRACT);
  assert.ok(first[0]?.snapshotPrice);
  assert.equal(first[0]?.liveOrder, null);
  const resumed = createRealtimeEngine({
    instruments: ["BTC-USD"],
    loadTape: async () => readyTape("BTC-USD"),
    adapter: createPaperExecutionAdapter(),
    persistLog: true,
    logPath: path,
    now: () => "2026-12-31T12:20:02.000Z"
  });
  const again = await resumed.tick();
  assert.equal(again.length, 0);
  assert.equal(loadShadowLog(path).length, 1);
  rmSync(join(path, ".."), { recursive: true, force: true });
});
