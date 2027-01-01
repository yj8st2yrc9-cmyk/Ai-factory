import {
  addDecimal,
  compareDecimal,
  divideDecimal,
  multiplyDecimal,
  subtractDecimal
} from "./decimal.js";
import { applyMinimumSlippagePrice, floorSlippage } from "./costs.js";
import { lastQuote, quoteMid, tapeWindow, walkBook, type MarketTape } from "./market-tape.js";
import {
  SHADOW_FEE_BPS,
  SHADOW_STARTING_CASH_USD,
  type ShadowFillRecord,
  type ShadowLogRecord
} from "./shadow-log.js";

export interface ShadowPaperBook {
  cashUsd: string;
  positionSize: string;
  entryCostUsd: string;
  entryPrice: string | null;
  peakPrice: string | null;
  stopPrice: string | null;
  maxDrawdown: string;
  peakEquityUsd: string;
}

export function createShadowPaperBook(startingCashUsd = SHADOW_STARTING_CASH_USD): ShadowPaperBook {
  return {
    cashUsd: startingCashUsd,
    positionSize: "0",
    entryCostUsd: "0",
    entryPrice: null,
    peakPrice: null,
    stopPrice: null,
    maxDrawdown: "0",
    peakEquityUsd: startingCashUsd
  };
}

function feeOn(notional: string, feeBps: string): string {
  const raw = multiplyDecimal(notional, feeBps, 8);
  const fee = divideDecimal(raw, "10000", 8);
  if (fee === null) throw new Error("Fee unavailable");
  return fee;
}

export function markShadowEquity(book: ShadowPaperBook, mid: string | null): string {
  if (!mid || compareDecimal(book.positionSize, "0") <= 0) return book.cashUsd;
  return addDecimal(book.cashUsd, multiplyDecimal(book.positionSize, mid, 8), 8);
}

export function simulateShadowFill(
  tape: MarketTape,
  asOfUtc: string,
  side: "buy" | "sell",
  notionalUsd: string,
  feeBps = SHADOW_FEE_BPS
): ShadowFillRecord | null {
  const quote = lastQuote(tapeWindow(tape, asOfUtc).events);
  if (!quote) return null;
  const fill = walkBook(quote, side, notionalUsd);
  if (!fill.complete || !fill.vwap || !fill.mid || fill.slippage === null) return null;
  if (compareDecimal(fill.filledNotionalUsd, "0") <= 0) return null;
  const vwap = applyMinimumSlippagePrice(fill.mid, side, fill.vwap);
  floorSlippage(fill.slippage);
  return {
    side,
    timestampUtc: quote.timestampUtc,
    filledNotionalUsd: fill.filledNotionalUsd,
    filledSize: fill.filledSize,
    vwap,
    feeUsd: feeOn(fill.filledNotionalUsd, feeBps),
    complete: fill.complete
  };
}

export function applyShadowFill(book: ShadowPaperBook, fill: ShadowFillRecord, stopPrice: string | null): ShadowPaperBook {
  const next = { ...book };
  if (fill.side === "buy") {
    const totalCost = addDecimal(fill.filledNotionalUsd, fill.feeUsd, 8);
    if (compareDecimal(totalCost, next.cashUsd) > 0) return book;
    next.cashUsd = subtractDecimal(next.cashUsd, totalCost, 8);
    next.positionSize = fill.filledSize;
    next.entryCostUsd = totalCost;
    next.entryPrice = fill.vwap;
    next.peakPrice = fill.vwap;
    next.stopPrice = stopPrice;
    return next;
  }
  if (compareDecimal(next.positionSize, "0") <= 0) return book;
  const proceeds = subtractDecimal(fill.filledNotionalUsd, fill.feeUsd, 8);
  next.cashUsd = addDecimal(next.cashUsd, proceeds, 8);
  if (fill.complete) {
    next.positionSize = "0";
    next.entryCostUsd = "0";
    next.entryPrice = null;
    next.peakPrice = null;
    next.stopPrice = null;
  } else {
    next.positionSize = subtractDecimal(next.positionSize, fill.filledSize, 8);
  }
  return next;
}

export function markShadowBook(book: ShadowPaperBook, mid: string | null): ShadowPaperBook {
  const next = { ...book };
  if (mid && compareDecimal(next.positionSize, "0") > 0) {
    if (!next.peakPrice || compareDecimal(mid, next.peakPrice) > 0) next.peakPrice = mid;
  }
  const equity = markShadowEquity(next, mid);
  if (compareDecimal(equity, next.peakEquityUsd) > 0) next.peakEquityUsd = equity;
  const drawdown = next.peakEquityUsd === "0"
    ? "0"
    : (divideDecimal(subtractDecimal(next.peakEquityUsd, equity, 8), next.peakEquityUsd, 8) ?? "0");
  if (compareDecimal(drawdown, next.maxDrawdown) > 0) next.maxDrawdown = drawdown;
  return next;
}

export function restoreShadowBooks(records: readonly ShadowLogRecord[]): {
  books: Map<string, ShadowPaperBook>;
  seen: Set<string>;
} {
  const books = new Map<string, ShadowPaperBook>();
  const seen = new Set<string>();
  for (const record of records) {
    seen.add(record.eventKey);
    const book = books.get(record.instrumentId) ?? createShadowPaperBook();
    const filled = record.fill ? applyShadowFill(book, record.fill, record.stopPrice) : book;
    books.set(record.instrumentId, markShadowBook(filled, record.snapshotPrice));
  }
  return { books, seen };
}

export function closedTradePnl(entryCostUsd: string, fill: ShadowFillRecord): string | null {
  if (fill.side !== "sell" || !fill.complete) return null;
  const proceeds = subtractDecimal(fill.filledNotionalUsd, fill.feeUsd, 8);
  return subtractDecimal(proceeds, entryCostUsd, 8);
}

export function snapshotMid(tape: MarketTape, asOfUtc: string): string | null {
  const quote = lastQuote(tapeWindow(tape, asOfUtc).events);
  return quote ? quoteMid(quote) : null;
}
