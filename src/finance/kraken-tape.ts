import { compareDecimal } from "./decimal.js";
import {
  TAPE_CONTRACT,
  validateTape,
  type BookLevel,
  type MarketTape,
  type TapeEvent,
  type TapeQuote,
  type TapeTrade,
  type TradeSide
} from "./market-tape.js";
import {
  createKrakenFetchState,
  fetchKrakenPublicJson,
  type KrakenFetchOptions,
  type KrakenFetchState
} from "./kraken-fetch.js";
import { RADAR_UNIVERSE, type RadarInstrument } from "./public-radar.js";

export const KRAKEN_TAPE_ADAPTER = {
  provider: "kraken_public_depth_trades",
  execution: "none" as const,
  credentials: "none" as const,
  reason: "Public Kraken Depth and Trades endpoints need no API key and cannot place an order."
};

export interface KrakenDepthLevel extends Array<string | number> {
  0: string;
  1: string;
  2: number;
}

export interface KrakenDepthPayload {
  error: string[];
  result: Record<string, { asks: KrakenDepthLevel[]; bids: KrakenDepthLevel[] }>;
}

export interface KrakenTradeRow extends Array<string | number> {
  0: string;
  1: string;
  2: number;
  3: string;
}

export interface KrakenTradesPayload {
  error: string[];
  result: Record<string, KrakenTradeRow[] | string>;
}

export interface DepthSnapshot {
  observedAtUtc: string;
  payload: KrakenDepthPayload;
}

export interface RecordKrakenTapeOptions {
  instrumentId?: string;
  depthCount?: number;
  snapshots?: number;
  intervalMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => string;
  sleep?: (ms: number) => Promise<void>;
  retries?: number;
  minGapMs?: number;
}

export interface RecordingGap {
  instrumentId: string;
  observedAtUtc: string;
  kind: "depth" | "trades" | "late_snapshot";
  reason: string;
}

export interface RecordedInstrumentTape {
  instrumentId: string;
  universe: RadarInstrument["universe"];
  tape: MarketTape | null;
  gaps: RecordingGap[];
}

export interface KrakenWindowRecording {
  contractVersion: "mehy.tape.window.v1";
  venue: "kraken";
  execution: "none";
  startedAtUtc: string;
  endedAtUtc: string;
  snapshotIntervalMs: number;
  instruments: RecordedInstrumentTape[];
}

export interface RecordKrakenWindowOptions extends RecordKrakenTapeOptions {
  instrumentIds?: string[];
  durationMs?: number;
  snapshotIntervalMs?: number;
  maxSnapshots?: number;
}

function instrumentById(instrumentId: string): RadarInstrument {
  const instrument = RADAR_UNIVERSE.find(item => item.instrumentId === instrumentId);
  if (!instrument) throw new Error(`Unknown radar instrument ${instrumentId}`);
  return instrument;
}

function resultBook(payload: KrakenDepthPayload, pair: string): { asks: KrakenDepthLevel[]; bids: KrakenDepthLevel[] } {
  if (payload.error.length > 0) throw new Error(`Kraken depth error: ${payload.error.join(", ")}`);
  const book = payload.result[pair] ?? Object.values(payload.result)[0];
  if (!book || !Array.isArray(book.asks) || !Array.isArray(book.bids)) {
    throw new Error(`Kraken depth is missing pair ${pair}`);
  }
  if (book.asks.length === 0 || book.bids.length === 0) throw new Error(`Kraken depth book is empty for ${pair}`);
  return book;
}

function resultTrades(payload: KrakenTradesPayload, pair: string): KrakenTradeRow[] {
  if (payload.error.length > 0) throw new Error(`Kraken trades error: ${payload.error.join(", ")}`);
  const rows = payload.result[pair] ?? Object.entries(payload.result).find(([key]) => key !== "last")?.[1];
  if (!Array.isArray(rows)) throw new Error(`Kraken trades are missing pair ${pair}`);
  return rows;
}

export function unixSecondsToUtc(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("Kraken timestamp must be a positive unix time");
  const millis = Math.round(seconds * 1000);
  const iso = new Date(millis).toISOString();
  if (!iso.endsWith("Z")) throw new Error("Failed to convert Kraken timestamp");
  return iso;
}

function parseLevel(row: KrakenDepthLevel, side: "bid" | "ask"): BookLevel {
  if (!Array.isArray(row) || typeof row[0] !== "string" || typeof row[1] !== "string") {
    throw new Error(`Invalid Kraken ${side} level`);
  }
  return { price: row[0], size: row[1] };
}

function parseTradeSide(value: string): TradeSide {
  if (value === "b") return "buy";
  if (value === "s") return "sell";
  return "unknown";
}

export function quoteFromKrakenDepth(
  payload: KrakenDepthPayload,
  instrument: RadarInstrument,
  observedAtUtc: string
): Omit<TapeQuote, "sequence"> {
  const book = resultBook(payload, instrument.krakenPair);
  const bids = book.bids.map(row => parseLevel(row, "bid"))
    .sort((left, right) => compareDecimal(right.price, left.price));
  const asks = book.asks.map(row => parseLevel(row, "ask"))
    .sort((left, right) => compareDecimal(left.price, right.price));
  return {
    kind: "quote",
    instrumentId: instrument.instrumentId,
    venue: "kraken",
    timestampUtc: observedAtUtc,
    bid: bids[0].price,
    ask: asks[0].price,
    bids,
    asks
  };
}

export function tradesFromKraken(
  payload: KrakenTradesPayload,
  instrument: RadarInstrument
): Array<Omit<TapeTrade, "sequence">> {
  return resultTrades(payload, instrument.krakenPair).map((row, index) => {
    if (!Array.isArray(row) || typeof row[0] !== "string" || typeof row[1] !== "string" || typeof row[2] !== "number") {
      throw new Error(`Invalid Kraken trade ${index}`);
    }
    return {
      kind: "trade" as const,
      instrumentId: instrument.instrumentId,
      venue: "kraken",
      timestampUtc: unixSecondsToUtc(row[2]),
      price: row[0],
      size: row[1],
      side: parseTradeSide(String(row[3] ?? ""))
    };
  });
}

export function krakenTradesLastId(payload: KrakenTradesPayload): string | null {
  const last = payload.result.last;
  return typeof last === "string" && last.trim() ? last : null;
}

function tradeKey(trade: Omit<TapeTrade, "sequence">): string {
  return `${trade.timestampUtc}|${trade.price}|${trade.size}|${trade.side}`;
}

export function mergeTradeLists(
  batches: Array<Array<Omit<TapeTrade, "sequence">>>
): Array<Omit<TapeTrade, "sequence">> {
  const seen = new Set<string>();
  const merged: Array<Omit<TapeTrade, "sequence">> = [];
  for (const trade of batches.flat()) {
    const key = tradeKey(trade);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(trade);
  }
  return merged;
}

function sortEvents(events: Array<Omit<TapeQuote, "sequence"> | Omit<TapeTrade, "sequence">>): TapeEvent[] {
  return [...events]
    .sort((left, right) => {
      const delta = Date.parse(left.timestampUtc) - Date.parse(right.timestampUtc);
      if (delta !== 0) return delta;
      if (left.kind === right.kind) return 0;
      return left.kind === "trade" ? -1 : 1;
    })
    .map((event, index) => ({ ...event, sequence: index + 1 }));
}

export function buildTapeFromKrakenRecording(
  instrumentId: string,
  trades: KrakenTradesPayload,
  depths: readonly DepthSnapshot[]
): MarketTape {
  if (depths.length === 0) throw new Error("At least one Kraken depth snapshot is required");
  const instrument = instrumentById(instrumentId);
  const events: Array<Omit<TapeQuote, "sequence"> | Omit<TapeTrade, "sequence">> = [
    ...tradesFromKraken(trades, instrument),
    ...depths.map(snapshot => quoteFromKrakenDepth(snapshot.payload, instrument, snapshot.observedAtUtc))
  ];
  return validateTape({
    contractVersion: TAPE_CONTRACT,
    instrumentId: instrument.instrumentId,
    venue: "kraken",
    currency: "USD",
    source: "recorded",
    quality: "complete",
    events: sortEvents(events)
  });
}

async function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise(resolve => setTimeout(resolve, ms));
}

function fetchOptions(options: RecordKrakenTapeOptions): KrakenFetchOptions {
  return {
    fetchImpl: options.fetchImpl,
    sleep: options.sleep ?? defaultSleep,
    retries: options.retries,
    minGapMs: options.minGapMs
  };
}

/**
 * Records a public Kraken tape. Depth snapshots are stamped with the local
 * observation time because the order-book payload has no snapshot clock.
 * Trade rows keep the exchange timestamps. No API key is read.
 */
export async function recordKrakenPublicTape(options: RecordKrakenTapeOptions = {}): Promise<MarketTape> {
  const instrument = instrumentById(options.instrumentId ?? "BTC-USD");
  const depthCount = options.depthCount ?? 10;
  const snapshots = options.snapshots ?? 3;
  const intervalMs = options.intervalMs ?? 1000;
  const now = options.now ?? (() => new Date().toISOString());
  const sleep = options.sleep ?? defaultSleep;

  if (!Number.isInteger(depthCount) || depthCount < 1 || depthCount > 500) {
    throw new Error("depthCount must be an integer from 1 to 500");
  }
  if (!Number.isInteger(snapshots) || snapshots < 1 || snapshots > 12) {
    throw new Error("snapshots must be an integer from 1 to 12");
  }

  const state = createKrakenFetchState();
  const trades = await fetchKrakenPublicJson<KrakenTradesPayload>(
    `https://api.kraken.com/0/public/Trades?pair=${instrument.krakenPair}`,
    state,
    fetchOptions(options)
  );

  const depths: DepthSnapshot[] = [];
  for (let index = 0; index < snapshots; index += 1) {
    const payload = await fetchKrakenPublicJson<KrakenDepthPayload>(
      `https://api.kraken.com/0/public/Depth?pair=${instrument.krakenPair}&count=${depthCount}`,
      state,
      fetchOptions(options)
    );
    depths.push({
      observedAtUtc: now(),
      payload
    });
    if (index < snapshots - 1) await sleep(intervalMs);
  }

  return buildTapeFromKrakenRecording(instrument.instrumentId, trades, depths);
}

function instrumentsFor(ids?: string[]): RadarInstrument[] {
  if (!ids || ids.length === 0) return [...RADAR_UNIVERSE];
  return ids.map(instrumentById);
}

/**
 * Records a public window across Radar instruments. Failed depth or trade
 * calls become gaps instead of invented quotes. No API key is read.
 */
export async function recordKrakenPublicWindow(
  options: RecordKrakenWindowOptions = {}
): Promise<KrakenWindowRecording> {
  const instruments = instrumentsFor(options.instrumentIds);
  const depthCount = options.depthCount ?? 8;
  const snapshotIntervalMs = options.snapshotIntervalMs ?? 20_000;
  const durationMs = options.durationMs ?? 22 * 60_000;
  const maxSnapshots = options.maxSnapshots ?? 90;
  const now = options.now ?? (() => new Date().toISOString());
  const sleep = options.sleep ?? defaultSleep;
  const startedAtUtc = now();
  const startedMs = Date.parse(startedAtUtc);
  const state: KrakenFetchState = createKrakenFetchState();
  const fetchOpts = fetchOptions(options);

  if (!Number.isInteger(depthCount) || depthCount < 1 || depthCount > 50) {
    throw new Error("depthCount must be an integer from 1 to 50");
  }
  if (!Number.isInteger(maxSnapshots) || maxSnapshots < 1 || maxSnapshots > 120) {
    throw new Error("maxSnapshots must be an integer from 1 to 120");
  }

  const depths = new Map<string, DepthSnapshot[]>();
  const tradeBatches = new Map<string, Array<Array<Omit<TapeTrade, "sequence">>>>();
  const lastIds = new Map<string, string>();
  const gaps: RecordingGap[] = [];
  for (const instrument of instruments) {
    depths.set(instrument.instrumentId, []);
    tradeBatches.set(instrument.instrumentId, []);
  }

  let snapshots = 0;
  while (snapshots < maxSnapshots) {
    const roundStarted = Date.now();
    const observedAtUtc = now();
    for (const instrument of instruments) {
      try {
        const payload = await fetchKrakenPublicJson<KrakenDepthPayload>(
          `https://api.kraken.com/0/public/Depth?pair=${instrument.krakenPair}&count=${depthCount}`,
          state,
          fetchOpts
        );
        depths.get(instrument.instrumentId)?.push({ observedAtUtc: now(), payload });
      } catch (error) {
        gaps.push({
          instrumentId: instrument.instrumentId,
          observedAtUtc,
          kind: "depth",
          reason: error instanceof Error ? error.message : "depth fetch failed"
        });
      }

      try {
        const since = lastIds.get(instrument.instrumentId);
        const url = since
          ? `https://api.kraken.com/0/public/Trades?pair=${instrument.krakenPair}&since=${since}`
          : `https://api.kraken.com/0/public/Trades?pair=${instrument.krakenPair}`;
        const payload = await fetchKrakenPublicJson<KrakenTradesPayload>(url, state, fetchOpts);
        tradeBatches.get(instrument.instrumentId)?.push(tradesFromKraken(payload, instrument));
        const last = krakenTradesLastId(payload);
        if (last) lastIds.set(instrument.instrumentId, last);
      } catch (error) {
        gaps.push({
          instrumentId: instrument.instrumentId,
          observedAtUtc,
          kind: "trades",
          reason: error instanceof Error ? error.message : "trades fetch failed"
        });
      }
    }

    snapshots += 1;
    const elapsed = Date.now() - startedMs;
    if (elapsed >= durationMs) break;
    const spent = Date.now() - roundStarted;
    if (spent > snapshotIntervalMs * 1.5) {
      gaps.push({
        instrumentId: "*",
        observedAtUtc: now(),
        kind: "late_snapshot",
        reason: `Snapshot round took ${spent}ms`
      });
    }
    await sleep(Math.max(0, snapshotIntervalMs - spent));
  }

  const endedAtUtc = now();
  return {
    contractVersion: "mehy.tape.window.v1",
    venue: "kraken",
    execution: "none",
    startedAtUtc,
    endedAtUtc,
    snapshotIntervalMs,
    instruments: instruments.map(instrument => {
      const instrumentGaps = gaps.filter(gap => gap.instrumentId === instrument.instrumentId || gap.instrumentId === "*");
      const instrumentDepths = depths.get(instrument.instrumentId) ?? [];
      const trades = mergeTradeLists(tradeBatches.get(instrument.instrumentId) ?? []);
      if (instrumentDepths.length === 0 || trades.length === 0) {
        return {
          instrumentId: instrument.instrumentId,
          universe: instrument.universe,
          tape: null,
          gaps: instrumentGaps
        };
      }
      const tape = validateTape({
        contractVersion: TAPE_CONTRACT,
        instrumentId: instrument.instrumentId,
        venue: "kraken",
        currency: "USD",
        source: "recorded",
        quality: instrumentGaps.length === 0 ? "complete" : "partial",
        events: sortEvents([...trades, ...instrumentDepths.map(snapshot =>
          quoteFromKrakenDepth(snapshot.payload, instrument, snapshot.observedAtUtc)
        )])
      });
      return {
        instrumentId: instrument.instrumentId,
        universe: instrument.universe,
        tape,
        gaps: instrumentGaps
      };
    })
  };
}
