import test from "node:test";
import assert from "node:assert/strict";
import { assessTape } from "./assessment.js";
import {
  KRAKEN_TAPE_ADAPTER,
  buildTapeFromKrakenRecording,
  recordKrakenPublicTape,
  unixSecondsToUtc,
  type KrakenDepthPayload,
  type KrakenTradesPayload
} from "./kraken-tape.js";
import { readRadarTab } from "./radar-report.js";
import { replayTape } from "./replay.js";

const depth = (bid: string, ask: string): KrakenDepthPayload => ({
  error: [],
  result: {
    XXBTZUSD: {
      bids: [
        [bid, "1.200", 1798740336],
        ["49000.00000", "0.800", 1798740335]
      ],
      asks: [
        [ask, "1.100", 1798740337],
        ["49100.00000", "0.900", 1798740334]
      ]
    }
  }
});

const trades: KrakenTradesPayload = {
  error: [],
  result: {
    last: "1798740337138386762",
    XXBTZUSD: [
      ["49010.00000", "0.01000000", 1798740300.1, "s", "l", "", 1],
      ["49020.00000", "0.02000000", 1798740310.2, "b", "m", "", 2],
      ["49030.00000", "0.01500000", 1798740320.3, "b", "l", "", 3],
      ["49040.00000", "0.01200000", 1798740330.4, "s", "m", "", 4],
      ["49050.00000", "0.01100000", 1798740335.5, "b", "l", "", 5],
      ["49055.00000", "0.01300000", 1798740338.6, "b", "m", "", 6],
      ["49060.00000", "0.01400000", 1798740340.7, "s", "l", "", 7],
      ["49065.00000", "0.01600000", 1798740342.8, "b", "m", "", 8],
      ["49070.00000", "0.01700000", 1798740344.9, "b", "l", "", 9]
    ]
  }
};

test("converts Kraken public trades and depth into a timestamped tape", () => {
  const tape = buildTapeFromKrakenRecording("BTC-USD", trades, [
    { observedAtUtc: "2026-12-31T18:05:46.000Z", payload: depth("49069.40000", "49069.50000") },
    { observedAtUtc: "2026-12-31T18:05:48.000Z", payload: depth("49070.10000", "49070.20000") }
  ]);
  assert.equal(tape.contractVersion, "mehy.tape.v1");
  assert.equal(tape.source, "recorded");
  assert.equal(tape.venue, "kraken");
  assert.equal(tape.events.filter(event => event.kind === "trade").length, 9);
  assert.equal(tape.events.filter(event => event.kind === "quote").length, 2);
  assert.equal(tape.events.every(event => event.timestampUtc.endsWith("Z")), true);
  assert.equal(tape.events[0]?.timestampUtc, unixSecondsToUtc(1798740300.1));
  const quote = tape.events.find(event => event.kind === "quote");
  assert.equal(quote?.kind, "quote");
  if (quote?.kind === "quote") {
    assert.equal(quote.bids.length, 2);
    assert.equal(quote.asks.length, 2);
    assert.equal(quote.timestampUtc, "2026-12-31T18:05:46.000Z");
  }
});

test("recorder uses injected public fetch and never needs a key", async () => {
  const calls: string[] = [];
  const tape = await recordKrakenPublicTape({
    snapshots: 2,
    intervalMs: 0,
    now: (() => {
      const stamps = ["2026-12-31T18:05:46.000Z", "2026-12-31T18:05:48.000Z"];
      return () => stamps.shift() ?? "2026-12-31T18:05:50.000Z";
    })(),
    fetchImpl: async input => {
      const url = String(input);
      calls.push(url);
      assert.equal(url.includes("api.kraken.com/0/public/"), true);
      assert.equal(/key|secret|token/i.test(url), false);
      const body = url.includes("/Trades") ? trades : depth("49069.40000", "49069.50000");
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(calls.length, 3);
  assert.equal(tape.instrumentId, "BTC-USD");
  assert.equal(KRAKEN_TAPE_ADAPTER.credentials, "none");
  const assessment = assessTape(tape, tape.events[tape.events.length - 1].timestampUtc);
  assert.equal(assessment.tape.hasTimestamps, true);
  assert.equal(assessment.tape.hasDepth, true);
  assert.equal(assessment.order, null);
  const replay = replayTape(tape);
  assert.equal(replay.execution, "none");
  assert.deepEqual(replay.orders, []);
  const radar = readRadarTab(tape);
  assert.equal(radar.tape.instrumentId, "BTC-USD");
  assert.equal(radar.latestAssessment.venue, "kraken");
});

test("rejects a Kraken payload with an error or an empty book", () => {
  assert.throws(
    () => buildTapeFromKrakenRecording("BTC-USD", { error: ["EGeneral:Invalid arguments"], result: {} }, [
      { observedAtUtc: "2026-12-31T18:05:46.000Z", payload: depth("49069.40000", "49069.50000") }
    ]),
    /Kraken trades error/
  );
  assert.throws(
    () => buildTapeFromKrakenRecording("BTC-USD", trades, [
      {
        observedAtUtc: "2026-12-31T18:05:46.000Z",
        payload: { error: [], result: { XXBTZUSD: { asks: [], bids: [] } } }
      }
    ]),
    /empty/
  );
});
