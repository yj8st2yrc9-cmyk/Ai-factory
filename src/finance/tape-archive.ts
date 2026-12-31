import { gunzipSync, gzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { validateTape, type MarketTape, type TapeEvent } from "./market-tape.js";
import type { KrakenWindowRecording } from "./kraken-tape.js";

export interface CompactWindowFixture {
  contractVersion: "mehy.tape.window.v1";
  venue: "kraken";
  execution: "none";
  startedAtUtc: string;
  endedAtUtc: string;
  snapshotIntervalMs: number;
  note: string;
  instruments: Array<{
    instrumentId: string;
    universe: "liquid_spot" | "meme_high_risk";
    gaps: KrakenWindowRecording["instruments"][number]["gaps"];
    tape: MarketTape | null;
  }>;
}

function sampleEvents(events: TapeEvent[], maxTrades: number): TapeEvent[] {
  const quotes = events.filter(event => event.kind === "quote");
  const trades = events.filter(event => event.kind === "trade");
  if (trades.length <= maxTrades) return events;
  const kept = new Set<number>();
  const step = trades.length / maxTrades;
  for (let index = 0; index < maxTrades; index += 1) {
    kept.add(Math.min(trades.length - 1, Math.floor(index * step)));
  }
  kept.add(0);
  kept.add(trades.length - 1);
  const sampledTrades = trades.filter((_, index) => kept.has(index));
  return [...quotes, ...sampledTrades]
    .sort((left, right) => {
      const delta = Date.parse(left.timestampUtc) - Date.parse(right.timestampUtc);
      if (delta !== 0) return delta;
      return left.sequence - right.sequence;
    })
    .map((event, index) => ({ ...event, sequence: index + 1 }));
}

export function compactWindowRecording(
  recording: KrakenWindowRecording,
  maxTradesPerInstrument = 400
): CompactWindowFixture {
  return {
    contractVersion: recording.contractVersion,
    venue: "kraken",
    execution: "none",
    startedAtUtc: recording.startedAtUtc,
    endedAtUtc: recording.endedAtUtc,
    snapshotIntervalMs: recording.snapshotIntervalMs,
    note: "Compact public Kraken recording. Depth snapshots are kept. Trades are sampled if the window is large. This is not evidence of edge.",
    instruments: recording.instruments.map(item => ({
      instrumentId: item.instrumentId,
      universe: item.universe,
      gaps: item.gaps,
      tape: item.tape
        ? validateTape({
          ...item.tape,
          events: sampleEvents(item.tape.events, maxTradesPerInstrument)
        })
        : null
    }))
  };
}

export function writeGzipJson(path: string, value: unknown): void {
  writeFileSync(path, gzipSync(Buffer.from(`${JSON.stringify(value)}\n`, "utf8")));
}

export function readGzipJson<T>(path: string): T {
  return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8")) as T;
}

export function loadCompactWindowFixture(path: string): CompactWindowFixture {
  const fixture = path.endsWith(".gz") ? readGzipJson<CompactWindowFixture>(path) : JSON.parse(readFileSync(path, "utf8")) as CompactWindowFixture;
  if (fixture.contractVersion !== "mehy.tape.window.v1") throw new Error("Unsupported window fixture");
  return {
    ...fixture,
    instruments: fixture.instruments.map(item => ({
      ...item,
      tape: item.tape ? validateTape(item.tape) : null
    }))
  };
}
