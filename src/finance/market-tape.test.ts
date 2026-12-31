import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  loadTapeFile,
  loadTapeFromCsv,
  loadTapeFromJson,
  quoteSpread,
  snapshotTape,
  tapeWindow,
  walkBook
} from "./market-tape.js";
import { buildSyntheticTape, syntheticTapeCsv, syntheticTapeJson } from "./synthetic-tape.js";

test("synthetic tape is deterministic and carries timestamps plus depth", () => {
  const first = buildSyntheticTape();
  const second = buildSyntheticTape();
  assert.deepEqual(first, second);
  assert.equal(first.events.length, 96);
  assert.equal(first.quality, "complete");
  assert.equal(first.events.every(event => event.timestampUtc.endsWith("Z")), true);
  const snapshot = snapshotTape(first);
  assert.equal(snapshot.hasTimestamps, true);
  assert.equal(snapshot.hasDepth, true);
  assert.equal(snapshot.lastQuote?.bids.length, 5);
  assert.equal(snapshot.lastQuote?.asks.length, 5);
  assert.ok(snapshot.executableDepthUsd);
  assert.ok(snapshot.spread);
});

test("JSON and CSV loaders round-trip the synthetic tape", () => {
  const tape = buildSyntheticTape();
  const fromJson = loadTapeFromJson(syntheticTapeJson());
  const fromCsv = loadTapeFromCsv(syntheticTapeCsv(), {
    instrumentId: tape.instrumentId,
    venue: tape.venue,
    source: "synthetic"
  });
  assert.equal(fromJson.events.length, tape.events.length);
  assert.equal(fromCsv.events.length, tape.events.length);
  assert.equal(fromJson.events[0]?.timestampUtc, tape.events[0]?.timestampUtc);
  assert.equal(fromCsv.events.at(-1)?.sequence, tape.events.at(-1)?.sequence);
});

test("file loader reads a recorded JSON tape from disk", () => {
  const directory = mkdtempSync(join(tmpdir(), "mehy-tape-"));
  const path = join(directory, "recorded.json");
  writeFileSync(path, syntheticTapeJson());
  const loaded = loadTapeFile(path);
  assert.equal(loaded.instrumentId, "SYN-BTC");
  assert.equal(loaded.source, "synthetic");
});

test("loader rejects a tape without timestamps or with a crossed book", () => {
  const tape = buildSyntheticTape();
  const missingTime = structuredClone(tape);
  missingTime.events[0] = { ...missingTime.events[0], timestampUtc: "" };
  assert.throws(() => loadTapeFromJson(JSON.stringify(missingTime)), /timestamp/i);

  const crossed = structuredClone(tape);
  const quote = crossed.events[0];
  if (quote.kind !== "quote") throw new Error("expected quote");
  quote.ask = quote.bid;
  quote.asks[0] = { ...quote.asks[0], price: quote.bid };
  assert.throws(() => loadTapeFromJson(JSON.stringify(crossed)), /spread|ask/i);
});

test("windowing never exposes events after asOfUtc", () => {
  const tape = buildSyntheticTape();
  const asOf = tape.events[10].timestampUtc;
  const window = tapeWindow(tape, asOf);
  assert.equal(window.events.length, 11);
  assert.equal(window.events.every(event => event.timestampUtc <= asOf), true);
  assert.equal(window.events.some(event => event.sequence > 11), false);
});

test("walking the book estimates slippage from depth", () => {
  const tape = buildSyntheticTape();
  const quote = tape.events.find(event => event.kind === "quote");
  if (!quote || quote.kind !== "quote") throw new Error("expected quote");
  const small = walkBook(quote, "buy", "20");
  const large = walkBook(quote, "buy", "400");
  assert.equal(small.complete, true);
  assert.ok(small.vwap);
  assert.ok(small.slippage);
  assert.ok(Number(large.levelsConsumed) >= Number(small.levelsConsumed));
  assert.ok(Number(large.slippage) >= Number(small.slippage));
  assert.ok(Number(quoteSpread(quote)) > 0);
});
