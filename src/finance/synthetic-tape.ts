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
  return value.toFixed(2);
}

function sizeText(value: number): string {
  return value.toFixed(4);
}

function shiftIso(startUtc: string, seconds: number): string {
  return new Date(Date.parse(startUtc) + seconds * 1000).toISOString();
}

function bookAround(mid: number, random: () => number): { bid: string; ask: string; bids: BookLevel[]; asks: BookLevel[] } {
  const halfSpread = 0.04 + random() * 0.03;
  const bid = mid - halfSpread;
  const ask = mid + halfSpread;
  const bids: BookLevel[] = [];
  const asks: BookLevel[] = [];
  for (let level = 0; level < 5; level += 1) {
    const size = 0.35 + random() * 0.8 + level * 0.15;
    bids.push({ price: priceText(bid - level * 0.08), size: sizeText(size) });
    asks.push({ price: priceText(ask + level * 0.08), size: sizeText(size * 0.95) });
  }
  return { bid: priceText(bid), ask: priceText(ask), bids, asks };
}

/**
 * Deterministic recorded-style tape with timestamps and five-level depth.
 * The path rises, then mean-reverts, so a momentum replay can enter and exit
 * without using future events.
 */
export function buildSyntheticTape(seed = 20261231): MarketTape {
  const random = mulberry32(seed);
  const events: TapeEvent[] = [];
  let mid = 100;
  let sequence = 1;

  for (let step = 0; step < 48; step += 1) {
    const drift = step < 24 ? 0.18 : -0.16;
    mid = Math.max(90, mid + drift + (random() - 0.5) * 0.08);
    const quoteTime = shiftIso(SYNTHETIC_START_UTC, step * 15);
    const book = bookAround(mid, random);
    events.push({
      kind: "quote",
      instrumentId: SYNTHETIC_TAPE_ID,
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
      instrumentId: SYNTHETIC_TAPE_ID,
      venue: SYNTHETIC_VENUE,
      timestampUtc: shiftIso(SYNTHETIC_START_UTC, step * 15 + 4),
      sequence,
      price: tradePrice,
      size: sizeText(0.02 + random() * 0.05),
      side: step % 2 === 0 ? "buy" : "sell"
    });
    sequence += 1;
  }

  return validateTape({
    contractVersion: TAPE_CONTRACT,
    instrumentId: SYNTHETIC_TAPE_ID,
    venue: SYNTHETIC_VENUE,
    currency: "USD",
    source: "synthetic",
    quality: "complete",
    events
  });
}

export function syntheticTapeJson(seed = 20261231): string {
  return `${JSON.stringify(buildSyntheticTape(seed), null, 2)}\n`;
}

export function syntheticTapeCsv(seed = 20261231): string {
  return serializeTapeCsv(buildSyntheticTape(seed));
}
