import {
  TAPE_CONTRACT,
  serializeTapeCsv,
  validateTape,
  type BookLevel,
  type MarketTape,
  type TapeEvent
} from "./market-tape.js";

export const SYNTHETIC_TAPE_ID = "SYN-BTC";
export const SYNTHETIC_VENUE = "synthetic";
export const SYNTHETIC_START_UTC = "2026-12-31T12:00:00.000Z";

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next ^= next + Math.imul(next ^ (next >>> 7), 61 | next);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function priceText(value: number): string {
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(4);
  if (value >= 0.0001) return value.toFixed(8);
  return value.toFixed(12);
}

function sizeText(value: number, decimals = 4): string {
  const text = value.toFixed(decimals);
  return Number(text) > 0 ? text : value.toPrecision(6);
}

function shiftIso(startUtc: string, seconds: number): string {
  return new Date(Date.parse(startUtc) + seconds * 1000).toISOString();
}

function bookAround(mid: number, random: () => number, scale: number): { bid: string; ask: string; bids: BookLevel[]; asks: BookLevel[] } {
  const halfSpread = (0.04 + random() * 0.03) * scale;
  const step = 0.08 * scale;
  const bid = mid - halfSpread;
  const ask = mid + halfSpread;
  const bids: BookLevel[] = [];
  const asks: BookLevel[] = [];
  for (let level = 0; level < 5; level += 1) {
    const size = (0.35 + random() * 0.8 + level * 0.15) / scale;
    const decimals = scale === 1 ? 4 : 8;
    bids.push({ price: priceText(bid - level * step), size: sizeText(size, decimals) });
    asks.push({ price: priceText(ask + level * step), size: sizeText(size * 0.95, decimals) });
  }
  return { bid: priceText(bid), ask: priceText(ask), bids, asks };
}

/**
 * Deterministic recorded-style tape with timestamps and five-level depth.
 * The path rises, then mean-reverts, so a momentum replay can enter and exit
 * without using future events.
 */
export function buildSyntheticTape(seed = 20261231, instrumentId = SYNTHETIC_TAPE_ID, startMid = 100): MarketTape {
  const random = mulberry32(seed);
  const events: TapeEvent[] = [];
  const scale = startMid / 100;
  let mid = startMid;
  let sequence = 1;

  for (let step = 0; step < 48; step += 1) {
    const drift = (step < 24 ? 0.18 : -0.16) * scale;
    mid = Math.max(startMid * 0.9, mid + drift + (random() - 0.5) * 0.08 * scale);
    const quoteTime = shiftIso(SYNTHETIC_START_UTC, step * 15);
    const book = bookAround(mid, random, scale);
    events.push({
      kind: "quote",
      instrumentId,
      venue: SYNTHETIC_VENUE,
      timestampUtc: quoteTime,
      sequence,
      bid: book.bid,
      ask: book.ask,
      bids: book.bids,
      asks: book.asks
    });
    sequence += 1;

    const tradePrice = step % 2 === 0 ? book.ask : book.bid;
    events.push({
      kind: "trade",
      instrumentId,
      venue: SYNTHETIC_VENUE,
      timestampUtc: shiftIso(SYNTHETIC_START_UTC, step * 15 + 4),
      sequence,
      price: tradePrice,
      size: sizeText((0.02 + random() * 0.05) / scale, scale === 1 ? 4 : 8),
      side: step % 2 === 0 ? "buy" : "sell"
    });
    sequence += 1;
  }

  return validateTape({
    contractVersion: TAPE_CONTRACT,
    instrumentId,
    venue: SYNTHETIC_VENUE,
    currency: "USD",
    source: "synthetic",
    quality: "complete",
    events
  });
}

const RADAR_SYNTHETIC_MARKETS: Record<string, { seed: number; mid: number }> = {
  "BTC-USD": { seed: 20261231, mid: 97240 },
  "ETH-USD": { seed: 20261232, mid: 3418 },
  "SOL-USD": { seed: 20261233, mid: 188.4 },
  "DOGE-USD": { seed: 20261234, mid: 0.1642 },
  "PEPE-USD": { seed: 20261235, mid: 0.0000124 },
  "BONK-USD": { seed: 20261236, mid: 0.0000218 },
  "WIF-USD": { seed: 20261237, mid: 1.84 }
};

export const RADAR_SCREEN_INSTRUMENTS = ["BTC-USD", "ETH-USD", "SOL-USD", "DOGE-USD", "PEPE-USD", "BONK-USD", "WIF-USD"] as const;

export function buildRadarSyntheticTape(instrumentId: string): MarketTape {
  const market = RADAR_SYNTHETIC_MARKETS[instrumentId];
  if (!market) return buildSyntheticTape();
  return buildSyntheticTape(market.seed, instrumentId, market.mid);
}

export function syntheticTapeJson(seed = 20261231): string {
  return `${JSON.stringify(buildSyntheticTape(seed), null, 2)}\n`;
}

export function syntheticTapeCsv(seed = 20261231): string {
  return serializeTapeCsv(buildSyntheticTape(seed));
}
