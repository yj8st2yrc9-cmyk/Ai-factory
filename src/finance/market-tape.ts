import { readFileSync } from "node:fs";
import {
  addDecimal,
  compareDecimal,
  divideDecimal,
  isPositiveDecimal,
  multiplyDecimal,
  subtractDecimal
} from "./decimal.js";

export const TAPE_CONTRACT = "mehy.tape.v1" as const;

export type TapeSource = "recorded" | "synthetic" | "public_ticker";
export type TapeQuality = "complete" | "partial";
export type TradeSide = "buy" | "sell" | "unknown";
export type BookSide = "bid" | "ask";

export interface BookLevel {
  price: string;
  size: string;
}

export interface TapeQuote {
  kind: "quote";
  instrumentId: string;
  venue: string;
  timestampUtc: string;
  sequence: number;
  bid: string;
  ask: string;
  bids: BookLevel[];
  asks: BookLevel[];
}

export interface TapeTrade {
  kind: "trade";
  instrumentId: string;
  venue: string;
  timestampUtc: string;
  sequence: number;
  price: string;
  size: string;
  side: TradeSide;
}

export type TapeEvent = TapeQuote | TapeTrade;

export interface MarketTape {
  contractVersion: typeof TAPE_CONTRACT;
  instrumentId: string;
  venue: string;
  currency: "USD";
  source: TapeSource;
  quality: TapeQuality;
  events: TapeEvent[];
}

export interface TapeWindow {
  tape: MarketTape;
  asOfUtc: string;
  events: TapeEvent[];
}

export interface DepthFill {
  requestedNotionalUsd: string;
  filledNotionalUsd: string;
  filledSize: string;
  vwap: string | null;
  mid: string | null;
  slippage: string | null;
  complete: boolean;
  levelsConsumed: number;
}

export interface TapeSnapshot {
  instrumentId: string;
  venue: string;
  asOfUtc: string;
  eventCount: number;
  quoteCount: number;
  tradeCount: number;
  hasTimestamps: boolean;
  hasDepth: boolean;
  lastQuote: TapeQuote | null;
  lastTrade: TapeTrade | null;
  spread: string | null;
  mid: string | null;
  bidDepthUsd: string | null;
  askDepthUsd: string | null;
  executableDepthUsd: string | null;
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;

export function isUtcTimestamp(value: string): boolean {
  return ISO_UTC.test(value) && Number.isFinite(Date.parse(value));
}

function requireDecimal(value: string, name: string): void {
  if (!isPositiveDecimal(value)) throw new Error(`${name} must be a positive decimal`);
}

function sortBook(levels: BookLevel[], side: BookSide): BookLevel[] {
  return [...levels].sort((left, right) => {
    const order = compareDecimal(left.price, right.price);
    return side === "bid" ? -order : order;
  });
}

function parseBook(raw: unknown, side: BookSide): BookLevel[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error(`${side} depth is required`);
  const levels = raw.map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Invalid ${side} level ${index}`);
    const level = item as { price?: unknown; size?: unknown };
    if (typeof level.price !== "string" || typeof level.size !== "string") {
      throw new Error(`Invalid ${side} level ${index}`);
    }
    requireDecimal(level.price, `${side} price`);
    requireDecimal(level.size, `${side} size`);
    return { price: level.price, size: level.size };
  });
  return sortBook(levels, side);
}

function parseEvent(raw: unknown, tape: Pick<MarketTape, "instrumentId" | "venue">, index: number): TapeEvent {
  if (!raw || typeof raw !== "object") throw new Error(`Invalid tape event ${index}`);
  const event = raw as Record<string, unknown>;
  if (event.kind !== "quote" && event.kind !== "trade") throw new Error(`Unknown tape event kind at ${index}`);
  if (typeof event.timestampUtc !== "string" || !isUtcTimestamp(event.timestampUtc)) {
    throw new Error(`Tape event ${index} is missing a UTC timestamp`);
  }
  if (typeof event.sequence !== "number" || !Number.isInteger(event.sequence) || event.sequence < 1) {
    throw new Error(`Tape event ${index} needs a positive integer sequence`);
  }
  const instrumentId = typeof event.instrumentId === "string" ? event.instrumentId : tape.instrumentId;
  const venue = typeof event.venue === "string" ? event.venue : tape.venue;
  if (instrumentId !== tape.instrumentId) throw new Error(`Tape event ${index} instrument mismatch`);
  if (venue !== tape.venue) throw new Error(`Tape event ${index} venue mismatch`);

  if (event.kind === "quote") {
    if (typeof event.bid !== "string" || typeof event.ask !== "string") {
      throw new Error(`Quote ${index} needs bid and ask`);
    }
    requireDecimal(event.bid, "bid");
    requireDecimal(event.ask, "ask");
    if (compareDecimal(event.ask, event.bid) <= 0) throw new Error(`Quote ${index} has a non-positive spread`);
    const bids = parseBook(event.bids, "bid");
    const asks = parseBook(event.asks, "ask");
    if (compareDecimal(bids[0].price, event.bid) !== 0) throw new Error(`Quote ${index} best bid does not match depth`);
    if (compareDecimal(asks[0].price, event.ask) !== 0) throw new Error(`Quote ${index} best ask does not match depth`);
    return {
      kind: "quote",
      instrumentId,
      venue,
      timestampUtc: event.timestampUtc,
      sequence: event.sequence,
      bid: event.bid,
      ask: event.ask,
      bids,
      asks
    };
  }

  if (typeof event.price !== "string" || typeof event.size !== "string") {
    throw new Error(`Trade ${index} needs price and size`);
  }
  requireDecimal(event.price, "trade price");
  requireDecimal(event.size, "trade size");
  const side = event.side === "buy" || event.side === "sell" || event.side === "unknown" ? event.side : "unknown";
  return {
    kind: "trade",
    instrumentId,
    venue,
    timestampUtc: event.timestampUtc,
    sequence: event.sequence,
    price: event.price,
    size: event.size,
    side
  };
}

export function validateTape(tape: MarketTape): MarketTape {
  if (tape.contractVersion !== TAPE_CONTRACT) throw new Error("Unsupported tape contract");
  if (!tape.instrumentId.trim() || !tape.venue.trim()) throw new Error("Tape instrument and venue are required");
  if (tape.currency !== "USD") throw new Error("Tape currency must be USD");
  if (!tape.events.length) throw new Error("Tape has no events");

  let previousTime = -Infinity;
  let previousSequence = 0;
  const events = tape.events.map((event, index) => {
    const parsed = parseEvent(event, tape, index);
    const time = Date.parse(parsed.timestampUtc);
    if (time < previousTime) throw new Error(`Tape event ${index} is out of chronological order`);
    if (parsed.sequence <= previousSequence) throw new Error(`Tape event ${index} sequence must increase`);
    previousTime = time;
    previousSequence = parsed.sequence;
    return parsed;
  });

  const hasDepth = events.some(event => event.kind === "quote" && event.bids.length > 0 && event.asks.length > 0);
  return {
    ...tape,
    quality: tape.quality === "complete" && hasDepth ? "complete" : tape.quality,
    events
  };
}

export function loadTapeFromJson(text: string): MarketTape {
  const parsed = JSON.parse(text) as MarketTape;
  return validateTape(parsed);
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (char === "," && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells;
}

function parseDepthCell(cell: string, side: BookSide): BookLevel[] {
  if (!cell.trim()) throw new Error(`${side} depth cell is empty`);
  return sortBook(cell.split("|").map(part => {
    const [price, size] = part.split(":");
    if (!price || !size) throw new Error(`Invalid ${side} depth cell`);
    requireDecimal(price, `${side} price`);
    requireDecimal(size, `${side} size`);
    return { price, size };
  }), side);
}

export function loadTapeFromCsv(text: string, defaults: {
  instrumentId: string;
  venue: string;
  source?: TapeSource;
}): MarketTape {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV tape needs a header and at least one row");
  const header = parseCsvLine(lines[0]).map(cell => cell.trim());
  const required = ["kind", "timestampUtc", "sequence"];
  for (const column of required) {
    if (!header.includes(column)) throw new Error(`CSV tape is missing column ${column}`);
  }
  const events: TapeEvent[] = lines.slice(1).map((line, index) => {
    const cells = parseCsvLine(line);
    const row = Object.fromEntries(header.map((column, columnIndex) => [column, cells[columnIndex] ?? ""]));
    if (row.kind === "quote") {
      const bids = parseDepthCell(row.bids ?? "", "bid");
      const asks = parseDepthCell(row.asks ?? "", "ask");
      return {
        kind: "quote",
        instrumentId: row.instrumentId || defaults.instrumentId,
        venue: row.venue || defaults.venue,
        timestampUtc: row.timestampUtc,
        sequence: Number(row.sequence),
        bid: row.bid || bids[0]?.price,
        ask: row.ask || asks[0]?.price,
        bids,
        asks
      };
    }
    if (row.kind === "trade") {
      const side: TradeSide = row.side === "buy" || row.side === "sell" ? row.side : "unknown";
      return {
        kind: "trade",
        instrumentId: row.instrumentId || defaults.instrumentId,
        venue: row.venue || defaults.venue,
        timestampUtc: row.timestampUtc,
        sequence: Number(row.sequence),
        price: row.price,
        size: row.size,
        side
      };
    }
    throw new Error(`Unknown CSV tape kind at row ${index + 2}`);
  });

  return validateTape({
    contractVersion: TAPE_CONTRACT,
    instrumentId: defaults.instrumentId,
    venue: defaults.venue,
    currency: "USD",
    source: defaults.source ?? "recorded",
    quality: "complete",
    events
  });
}

export function loadTapeFile(path: string, defaults?: { instrumentId: string; venue: string; source?: TapeSource }): MarketTape {
  const text = readFileSync(path, "utf8");
  if (path.endsWith(".csv")) {
    if (!defaults) throw new Error("CSV tape loading requires instrument and venue defaults");
    return loadTapeFromCsv(text, defaults);
  }
  return loadTapeFromJson(text);
}

export function tapeWindow(tape: MarketTape, asOfUtc: string): TapeWindow {
  if (!isUtcTimestamp(asOfUtc)) throw new Error("asOfUtc must be a UTC timestamp");
  const cutoff = Date.parse(asOfUtc);
  return {
    tape,
    asOfUtc,
    events: tape.events.filter(event => Date.parse(event.timestampUtc) <= cutoff)
  };
}

/** Decision window: only events strictly before the decision timestamp. */
export function tapeWindowBefore(tape: MarketTape, decisionUtc: string): TapeWindow {
  if (!isUtcTimestamp(decisionUtc)) throw new Error("decisionUtc must be a UTC timestamp");
  const cutoff = Date.parse(decisionUtc);
  return {
    tape,
    asOfUtc: decisionUtc,
    events: tape.events.filter(event => Date.parse(event.timestampUtc) < cutoff)
  };
}

export function lastQuote(events: readonly TapeEvent[]): TapeQuote | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.kind === "quote") return event;
  }
  return null;
}

export function lastTrade(events: readonly TapeEvent[]): TapeTrade | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.kind === "trade") return event;
  }
  return null;
}

export function quoteMid(quote: TapeQuote): string {
  const sum = addDecimal(quote.bid, quote.ask, 8);
  const mid = divideDecimal(sum, "2", 8);
  if (mid === null) throw new Error("Mid price unavailable");
  return mid;
}

export function quoteSpread(quote: TapeQuote): string {
  const width = subtractDecimal(quote.ask, quote.bid, 8);
  const spread = divideDecimal(width, quoteMid(quote), 8);
  if (spread === null) throw new Error("Spread unavailable");
  return spread;
}

export function bookNotionalUsd(levels: readonly BookLevel[]): string {
  return levels.reduce((sum, level) => addDecimal(sum, multiplyDecimal(level.price, level.size, 8), 8), "0");
}

export function walkBook(quote: TapeQuote, side: "buy" | "sell", notionalUsd: string): DepthFill {
  if (!isPositiveDecimal(notionalUsd)) throw new Error("notionalUsd must be positive");
  const levels = side === "buy" ? quote.asks : quote.bids;
  let remaining = notionalUsd;
  let filledNotional = "0";
  let filledSize = "0";
  let levelsConsumed = 0;

  for (const level of levels) {
    if (compareDecimal(remaining, "0") <= 0) break;
    const levelNotional = multiplyDecimal(level.price, level.size, 8);
    const takeNotional = compareDecimal(levelNotional, remaining) <= 0 ? levelNotional : remaining;
    const takeSize = divideDecimal(takeNotional, level.price, 8);
    if (takeSize === null) throw new Error("Book level price is zero");
    filledNotional = addDecimal(filledNotional, takeNotional, 8);
    filledSize = addDecimal(filledSize, takeSize, 8);
    remaining = subtractDecimal(remaining, takeNotional, 8);
    levelsConsumed += 1;
  }

  const complete = compareDecimal(remaining, "0") <= 0;
  const vwap = compareDecimal(filledSize, "0") > 0 ? divideDecimal(filledNotional, filledSize, 8) : null;
  const mid = quoteMid(quote);
  let slippage: string | null = null;
  if (vwap) {
    const raw = side === "buy" ? subtractDecimal(vwap, mid, 8) : subtractDecimal(mid, vwap, 8);
    slippage = divideDecimal(raw, mid, 8);
  }

  return {
    requestedNotionalUsd: notionalUsd,
    filledNotionalUsd: filledNotional,
    filledSize,
    vwap,
    mid,
    slippage,
    complete,
    levelsConsumed
  };
}

export function snapshotTape(tape: MarketTape, asOfUtc = tape.events[tape.events.length - 1]?.timestampUtc): TapeSnapshot {
  if (!asOfUtc) throw new Error("Tape has no events");
  const window = tapeWindow(tape, asOfUtc);
  const quote = lastQuote(window.events);
  const trade = lastTrade(window.events);
  const bidDepthUsd = quote ? bookNotionalUsd(quote.bids) : null;
  const askDepthUsd = quote ? bookNotionalUsd(quote.asks) : null;
  const executableDepthUsd = bidDepthUsd && askDepthUsd
    ? (compareDecimal(bidDepthUsd, askDepthUsd) <= 0 ? bidDepthUsd : askDepthUsd)
    : null;
  return {
    instrumentId: tape.instrumentId,
    venue: tape.venue,
    asOfUtc,
    eventCount: window.events.length,
    quoteCount: window.events.filter(event => event.kind === "quote").length,
    tradeCount: window.events.filter(event => event.kind === "trade").length,
    hasTimestamps: window.events.every(event => isUtcTimestamp(event.timestampUtc)),
    hasDepth: Boolean(quote && quote.bids.length > 0 && quote.asks.length > 0),
    lastQuote: quote,
    lastTrade: trade,
    spread: quote ? quoteSpread(quote) : null,
    mid: quote ? quoteMid(quote) : null,
    bidDepthUsd,
    askDepthUsd,
    executableDepthUsd
  };
}

export function serializeTapeCsv(tape: MarketTape): string {
  const header = "kind,instrumentId,venue,timestampUtc,sequence,bid,ask,price,size,side,bids,asks";
  const rows = tape.events.map(event => {
    if (event.kind === "quote") {
      const bids = event.bids.map(level => `${level.price}:${level.size}`).join("|");
      const asks = event.asks.map(level => `${level.price}:${level.size}`).join("|");
      return [
        "quote", event.instrumentId, event.venue, event.timestampUtc, String(event.sequence),
        event.bid, event.ask, "", "", "", bids, asks
      ].join(",");
    }
    return [
      "trade", event.instrumentId, event.venue, event.timestampUtc, String(event.sequence),
      "", "", event.price, event.size, event.side, "", ""
    ].join(",");
  });
  return `${[header, ...rows].join("\n")}\n`;
}
