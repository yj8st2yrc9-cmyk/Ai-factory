import { DEFAULT_ASSESSMENT_CONTEXT } from "./assessment.js";
import {
  KRAKEN_TAPE_ADAPTER,
  recordKrakenPublicTape,
  type RecordKrakenTapeOptions
} from "./kraken-tape.js";
import type { MarketTape } from "./market-tape.js";
import { RADAR_UNIVERSE } from "./public-radar.js";

export const LIVE_RADAR_TAPE_CACHE_TTL_MS = 12_000;
export const LIVE_RADAR_SOURCE_IT = "Kraken pubblico: trade e book";

export type LiveRadarTapeStatus = "ready" | "unavailable" | "stale";

export interface LiveRadarMarketMeta {
  status: LiveRadarTapeStatus;
  source: string;
  sourceUrl: string | null;
  observedAtUtc: string | null;
  reason: string | null;
}

export interface LiveRadarTapeResult {
  instrumentId: string;
  tape: MarketTape | null;
  asOfUtc: string;
  market: LiveRadarMarketMeta;
}

export interface LoadLiveRadarTapeOptions extends RecordKrakenTapeOptions {
  cacheTtlMs?: number;
  maxQuoteAgeMs?: number;
  nowMs?: () => number;
  skipCache?: boolean;
}

interface CacheEntry {
  expiresAtMs: number;
  result: LiveRadarTapeResult;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<LiveRadarTapeResult>>();

export function clearLiveRadarTapeCache(): void {
  cache.clear();
  inflight.clear();
}

function isSupportedInstrument(instrumentId: string): boolean {
  return RADAR_UNIVERSE.some(item => item.instrumentId === instrumentId);
}

function lastObservedAtUtc(tape: MarketTape): string | null {
  const quote = [...tape.events].reverse().find(event => event.kind === "quote");
  const trade = [...tape.events].reverse().find(event => event.kind === "trade");
  return quote?.timestampUtc ?? trade?.timestampUtc ?? tape.events.at(-1)?.timestampUtc ?? null;
}

function quoteAgeMs(tape: MarketTape, asOfUtc: string): number | null {
  const observedAtUtc = lastObservedAtUtc(tape);
  if (!observedAtUtc) return null;
  const age = Date.parse(asOfUtc) - Date.parse(observedAtUtc);
  return Number.isFinite(age) ? age : null;
}

function unavailable(instrumentId: string, asOfUtc: string, reason: string): LiveRadarTapeResult {
  return {
    instrumentId,
    tape: null,
    asOfUtc,
    market: {
      status: "unavailable",
      source: LIVE_RADAR_SOURCE_IT,
      sourceUrl: "https://api.kraken.com/0/public/",
      observedAtUtc: null,
      reason
    }
  };
}

function withFreshness(
  result: LiveRadarTapeResult,
  asOfUtc: string,
  maxQuoteAgeMs: number
): LiveRadarTapeResult {
  if (!result.tape) return { ...result, asOfUtc };
  const age = quoteAgeMs(result.tape, asOfUtc);
  if (age === null || age > maxQuoteAgeMs) {
    return {
      ...result,
      asOfUtc,
      market: {
        ...result.market,
        status: "stale",
        observedAtUtc: lastObservedAtUtc(result.tape),
        reason: "Il nastro Kraken è stantio"
      }
    };
  }
  return {
    ...result,
    asOfUtc,
    market: {
      ...result.market,
      status: "ready",
      observedAtUtc: lastObservedAtUtc(result.tape),
      reason: null
    }
  };
}

async function fetchLiveRadarTape(
  instrumentId: string,
  options: LoadLiveRadarTapeOptions
): Promise<LiveRadarTapeResult> {
  const nowMs = options.nowMs ?? (() => Date.now());
  const asOfUtc = options.now?.() ?? new Date(nowMs()).toISOString();
  if (!isSupportedInstrument(instrumentId)) {
    return unavailable(instrumentId, asOfUtc, `Strumento non supportato: ${instrumentId}`);
  }

  try {
    const tape = await recordKrakenPublicTape({
      instrumentId,
      snapshots: 1,
      depthCount: options.depthCount ?? 10,
      intervalMs: 0,
      fetchImpl: options.fetchImpl,
      now: options.now ?? (() => new Date(nowMs()).toISOString()),
      sleep: options.sleep,
      retries: options.retries,
      minGapMs: options.minGapMs
    });
    if (tape.events.filter(event => event.kind === "trade").length === 0) {
      return unavailable(instrumentId, asOfUtc, "Kraken non ha restituito trade pubblici");
    }
    if (tape.events.filter(event => event.kind === "quote").length === 0) {
      return unavailable(instrumentId, asOfUtc, "Kraken non ha restituito la profondità del book");
    }
    return withFreshness({
      instrumentId,
      tape,
      asOfUtc,
      market: {
        status: "ready",
        source: LIVE_RADAR_SOURCE_IT,
        sourceUrl: "https://api.kraken.com/0/public/",
        observedAtUtc: lastObservedAtUtc(tape),
        reason: null
      }
    }, asOfUtc, options.maxQuoteAgeMs ?? DEFAULT_ASSESSMENT_CONTEXT.maxQuoteAgeMs);
  } catch (error) {
    return unavailable(
      instrumentId,
      asOfUtc,
      error instanceof Error ? error.message : "Feed Kraken non disponibile"
    );
  }
}

/**
 * Loads a paper-only Radar tape from public Kraken trades and depth.
 * Missing, failed or stale books stay unavailable. No synthetic fallback.
 */
export async function loadLiveRadarTape(
  instrumentId: string,
  options: LoadLiveRadarTapeOptions = {}
): Promise<LiveRadarTapeResult> {
  const nowMs = options.nowMs ?? (() => Date.now());
  const cacheTtlMs = options.cacheTtlMs ?? LIVE_RADAR_TAPE_CACHE_TTL_MS;
  const maxQuoteAgeMs = options.maxQuoteAgeMs ?? DEFAULT_ASSESSMENT_CONTEXT.maxQuoteAgeMs;
  const asOfUtc = options.now?.() ?? new Date(nowMs()).toISOString();

  if (!options.skipCache) {
    const cached = cache.get(instrumentId);
    if (cached && cached.expiresAtMs > nowMs()) {
      return withFreshness(cached.result, asOfUtc, maxQuoteAgeMs);
    }
    const pending = inflight.get(instrumentId);
    if (pending) return pending.then(result => withFreshness(result, asOfUtc, maxQuoteAgeMs));
  }

  const pending = fetchLiveRadarTape(instrumentId, options).then(result => {
    cache.set(instrumentId, { expiresAtMs: nowMs() + cacheTtlMs, result });
    return result;
  }).finally(() => {
    inflight.delete(instrumentId);
  });
  inflight.set(instrumentId, pending);
  return pending;
}

export { KRAKEN_TAPE_ADAPTER };
