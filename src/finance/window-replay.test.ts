import test from "node:test";
import assert from "node:assert/strict";
import { compactWindowRecording } from "./tape-archive.js";
import { buildSyntheticTape } from "./synthetic-tape.js";
import { replayRecordedWindow } from "./window-replay.js";
import type { MarketTape } from "./market-tape.js";
import type { KrakenWindowRecording } from "./kraken-tape.js";

function retarget(tape: MarketTape, instrumentId: string): MarketTape {
  return {
    ...tape,
    instrumentId,
    venue: "kraken",
    source: "recorded",
    events: tape.events.map(event => ({ ...event, instrumentId, venue: "kraken" }))
  };
}

test("window replay reports per-instrument paper metrics and no orders", () => {
  const tape = buildSyntheticTape();
  const recording: KrakenWindowRecording = {
    contractVersion: "mehy.tape.window.v1",
    venue: "kraken",
    execution: "none",
    startedAtUtc: tape.events[0].timestampUtc,
    endedAtUtc: tape.events[tape.events.length - 1].timestampUtc,
    snapshotIntervalMs: 15_000,
    instruments: [
      { instrumentId: "BTC-USD", universe: "liquid_spot", tape: retarget(tape, "BTC-USD"), gaps: [] },
      { instrumentId: "PEPE-USD", universe: "meme_high_risk", tape: retarget(tape, "PEPE-USD"), gaps: [] }
    ]
  };
  const compact = compactWindowRecording(recording, 400);
  const report = replayRecordedWindow(compact);
  assert.equal(report.execution, "none");
  assert.deepEqual(report.orders, []);
  assert.match(report.disclaimer, /not evidence of trading edge/);
  const btc = report.instruments.find(item => item.instrumentId === "BTC-USD");
  const pepe = report.instruments.find(item => item.instrumentId === "PEPE-USD");
  assert.ok(btc?.metrics);
  assert.equal(pepe?.latestAction, "NO_TRADE");
  assert.equal(pepe?.metrics?.paperEntries, 0);
  assert.equal(report.instruments.every(item => item.orders.length === 0), true);
});
