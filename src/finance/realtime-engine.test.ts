import test from "node:test";
import assert from "node:assert/strict";
import { BRAIN_CONTRACT } from "./brain.js";
import { createLiveExecutionAdapter, createPaperExecutionAdapter, selectExecutionAdapter } from "./execution.js";
import { createRealtimeEngine } from "./realtime-engine.js";
import type { LiveRadarTapeResult } from "./live-radar-tape.js";
import { buildRadarSyntheticTape } from "./synthetic-tape.js";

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

test("paper execution is the default and the live adapter refuses without opt-in and credentials", async () => {
  assert.equal(selectExecutionAdapter().mode, "paper");
  const paper = createPaperExecutionAdapter();
  const live = createLiveExecutionAdapter();
  await assert.rejects(() => live.submit({
    instrumentId: "BTC-USD",
    decision: {
      contractVersion: "mehy.paper.decision.v1",
      authority: "meta",
      mode: "paper",
      live: false,
      execution: "none",
      decisionId: "paper.test",
      action: "NO_TRADE",
      ledgerOrder: null,
      liveOrder: null
    }
  }), /MEHY_LIVE_EXECUTION/);
  await assert.rejects(() => createLiveExecutionAdapter({ optIn: "true" }).submit({
    instrumentId: "BTC-USD",
    decision: {
      contractVersion: "mehy.paper.decision.v1",
      authority: "meta",
      mode: "paper",
      live: false,
      execution: "none",
      decisionId: "paper.test",
      action: "NO_TRADE",
      ledgerOrder: null,
      liveOrder: null
    }
  }), /credentials/);
  await assert.rejects(() => createLiveExecutionAdapter({ optIn: "true", apiKey: "x", apiSecret: "y" }).submit({
    instrumentId: "BTC-USD",
    decision: {
      contractVersion: "mehy.paper.decision.v1",
      authority: "meta",
      mode: "paper",
      live: false,
      execution: "none",
      decisionId: "paper.test",
      action: "NO_TRADE",
      ledgerOrder: null,
      liveOrder: null
    }
  }), /not implemented/);
  assert.equal(paper.mode, "paper");
});

test("realtime loop skips stale data, dedups the same event and records the model version", async () => {
  let loads = 0;
  const engine = createRealtimeEngine({
    instruments: ["BTC-USD"],
    loadTape: async () => {
      loads += 1;
      if (loads === 1) {
        return {
          ...readyTape("BTC-USD"),
          tape: null,
          market: {
            status: "stale",
            source: "Kraken pubblico: trade e book",
            sourceUrl: "https://api.kraken.com/0/public/",
            observedAtUtc: "2026-12-31T12:00:00.000Z",
            reason: "Il nastro Kraken è stantio"
          }
        };
      }
      return readyTape("BTC-USD");
    },
    adapter: createPaperExecutionAdapter(),
    now: () => "2026-12-31T12:20:01.000Z"
  });
  const stale = await engine.tick();
  assert.equal(stale.length, 0);
  const first = await engine.tick();
  const second = await engine.tick();
  assert.equal(second.length, 0);
  assert.equal(engine.records().every(record => record.modelVersion === BRAIN_CONTRACT), true);
  assert.equal(engine.records().every(record => record.liveOrder === null), true);
  if (first.length) assert.equal(first[0]?.eventKey.startsWith("BTC-USD|"), true);
});
