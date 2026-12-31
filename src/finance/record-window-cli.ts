import { recordKrakenPublicWindow } from "./kraken-tape.js";
import { compactWindowRecording, writeGzipJson } from "./tape-archive.js";

const durationMs = Number(process.env.MEHY_RECORD_MS ?? 22 * 60_000);
const out = process.argv[2] ?? "/tmp/mehy-kraken-window.json.gz";

const recording = await recordKrakenPublicWindow({
  durationMs,
  snapshotIntervalMs: 20_000,
  depthCount: 8,
  maxSnapshots: 90
});
const compact = compactWindowRecording(recording);
writeGzipJson(out, compact);
process.stdout.write(`${JSON.stringify({
  out,
  startedAtUtc: compact.startedAtUtc,
  endedAtUtc: compact.endedAtUtc,
  instruments: compact.instruments.map(item => ({
    instrumentId: item.instrumentId,
    events: item.tape?.events.length ?? 0,
    quotes: item.tape?.events.filter(event => event.kind === "quote").length ?? 0,
    trades: item.tape?.events.filter(event => event.kind === "trade").length ?? 0,
    gaps: item.gaps.length,
    quality: item.tape?.quality ?? null
  }))
}, null, 2)}\n`);
