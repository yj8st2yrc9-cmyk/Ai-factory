import {
  addDecimal,
  compareDecimal,
  divideDecimal,
  multiplyDecimal,
  subtractDecimal
} from "./decimal.js";
import {
  DEFAULT_ASSESSMENT_CONTEXT,
  assessTape,
  type AssessmentContext,
  type MehyAssessment
} from "./assessment.js";
import { createJournalRecord, type MehyJournalRecord } from "./journal.js";
import type { MehyFeeds } from "./feeds.js";
import {
  lastQuote,
  quoteMid,
  tapeWindow,
  walkBook,
  type MarketTape
} from "./market-tape.js";

export const REPLAY_CONTRACT = "mehy.replay.v1" as const;

export interface PaperSimFill {
  side: "buy" | "sell";
  timestampUtc: string;
  requestedNotionalUsd: string;
  filledNotionalUsd: string;
  filledSize: string;
  vwap: string;
  mid: string;
  slippage: string;
  feeUsd: string;
  complete: boolean;
}

export interface JournalEntry {
  id: string;
  asOfUtc: string;
  action: MehyAssessment["action"];
  assessment: MehyAssessment;
  record: MehyJournalRecord;
  paperFill: PaperSimFill | null;
  cashUsd: string;
  positionSize: string;
  equityUsd: string;
  note: string;
}

export interface ReplayMetrics {
  assessments: number;
  paperEntries: number;
  paperExits: number;
  closedTrades: number;
  winningTrades: number;
  hitRate: string | null;
  maxDrawdown: string;
  averageSlippage: string | null;
  startingEquityUsd: string;
  endingEquityUsd: string;
  endingCashUsd: string;
}

export interface ReplayResult {
  contractVersion: typeof REPLAY_CONTRACT;
  execution: "none";
  paperOnly: true;
  instrumentId: string;
  venue: string;
  tapeEvents: number;
  assessments: MehyAssessment[];
  journal: JournalEntry[];
  metrics: ReplayMetrics;
  orders: [];
}

export interface ReplayConfig {
  startingCashUsd: string;
  feeBps: string;
  context: AssessmentContext;
}

export const DEFAULT_REPLAY_CONFIG: ReplayConfig = {
  startingCashUsd: "500.00",
  feeBps: "10",
  context: DEFAULT_ASSESSMENT_CONTEXT
};

function feeOn(notional: string, feeBps: string): string {
  const raw = multiplyDecimal(notional, feeBps, 8);
  const fee = divideDecimal(raw, "10000", 8);
  if (fee === null) throw new Error("Fee unavailable");
  return fee;
}

function markEquity(cash: string, positionSize: string, mid: string | null): string {
  if (!mid || compareDecimal(positionSize, "0") <= 0) return cash;
  return addDecimal(cash, multiplyDecimal(positionSize, mid, 8), 8);
}

function simulateFill(
  tape: MarketTape,
  asOfUtc: string,
  side: "buy" | "sell",
  notionalUsd: string,
  feeBps: string
): PaperSimFill | null {
  const quote = lastQuote(tapeWindow(tape, asOfUtc).events);
  if (!quote) return null;
  const fill = walkBook(quote, side, notionalUsd);
  if (!fill.complete || !fill.vwap || !fill.mid || fill.slippage === null) return null;
  return {
    side,
    timestampUtc: quote.timestampUtc,
    requestedNotionalUsd: notionalUsd,
    filledNotionalUsd: fill.filledNotionalUsd,
    filledSize: fill.filledSize,
    vwap: fill.vwap,
    mid: fill.mid,
    slippage: fill.slippage,
    feeUsd: feeOn(fill.filledNotionalUsd, feeBps),
    complete: fill.complete
  };
}

/**
 * Chronological paper replay. Assessments see only events at or before asOfUtc.
 * Simulated fills walk the recorded book. No broker, wallet or live order exists.
 */
export function replayTape(tape: MarketTape, config: ReplayConfig = DEFAULT_REPLAY_CONFIG, feeds?: MehyFeeds): ReplayResult {
  const quotes = tape.events.filter(event => event.kind === "quote");
  const assessments: MehyAssessment[] = [];
  const journal: JournalEntry[] = [];
  const slippages: string[] = [];
  const closedPnls: string[] = [];

  let cash = config.startingCashUsd;
  let positionSize = "0";
  let entryCost = "0";
  let peak = config.startingCashUsd;
  let maxDrawdown = "0";
  let paperEntries = 0;
  let paperExits = 0;

  for (const quote of quotes) {
    const inPaperPosition = compareDecimal(positionSize, "0") > 0;
    const assessment = assessTape(tape, quote.timestampUtc, {
      ...config.context,
      inPaperPosition
    }, feeds);
    assessments.push(assessment);

    let paperFill: PaperSimFill | null = null;
    let note = `${tape.instrumentId} ${assessment.action} at ${quote.timestampUtc}. Momentum ${assessment.signal.momentum ?? "unavailable"}. RISK ${assessment.risk.reasons.join(", ")}. No paper fill.`;

    const paperNotional = compareDecimal(assessment.paperSizeUsd, "0") > 0
      ? assessment.paperSizeUsd
      : config.context.paperNotionalUsd;

    if (!inPaperPosition && assessment.action === "PAPER_LONG_CANDIDATE") {
      paperFill = simulateFill(tape, quote.timestampUtc, "buy", paperNotional, config.feeBps);
      if (paperFill) {
        const totalCost = addDecimal(paperFill.filledNotionalUsd, paperFill.feeUsd, 8);
        if (compareDecimal(totalCost, cash) <= 0) {
          cash = subtractDecimal(cash, totalCost, 8);
          positionSize = paperFill.filledSize;
          entryCost = totalCost;
          paperEntries += 1;
          slippages.push(paperFill.slippage);
          note = `${tape.instrumentId} paper buy ${paperFill.filledSize} at VWAP ${paperFill.vwap}, slippage ${paperFill.slippage}, fee ${paperFill.feeUsd}. Size from depth ${paperNotional} USD. No live order.`;
        } else {
          paperFill = null;
          note = "Paper cash was insufficient. No fill.";
        }
      }
    } else if (inPaperPosition && assessment.action === "PAPER_EXIT_CANDIDATE") {
      const mid = quoteMid(quote);
      const exitNotional = multiplyDecimal(positionSize, mid, 8);
      paperFill = simulateFill(tape, quote.timestampUtc, "sell", exitNotional, config.feeBps);
      if (paperFill) {
        const proceeds = subtractDecimal(paperFill.filledNotionalUsd, paperFill.feeUsd, 8);
        cash = addDecimal(cash, proceeds, 8);
        closedPnls.push(subtractDecimal(proceeds, entryCost, 8));
        positionSize = "0";
        entryCost = "0";
        paperExits += 1;
        slippages.push(paperFill.slippage);
        note = `${tape.instrumentId} paper sell ${paperFill.filledSize} at VWAP ${paperFill.vwap}, slippage ${paperFill.slippage}, fee ${paperFill.feeUsd}. Cash ${cash}. No live order.`;
      }
    }

    const mid = quoteMid(quote);
    const equity = markEquity(cash, positionSize, mid);
    if (compareDecimal(equity, peak) > 0) peak = equity;
    const drawdown = peak === "0" ? "0" : (divideDecimal(subtractDecimal(peak, equity, 8), peak, 8) ?? "0");
    if (compareDecimal(drawdown, maxDrawdown) > 0) maxDrawdown = drawdown;

    journal.push({
      id: assessment.journalId,
      asOfUtc: quote.timestampUtc,
      action: assessment.action,
      assessment,
      record: createJournalRecord({
        id: assessment.journalId,
        asOfUtc: quote.timestampUtc,
        source: "replay",
        instrumentId: tape.instrumentId,
        action: assessment.action,
        lines: assessment.journal.lines,
        paperFillNote: paperFill ? note : null
      }),
      paperFill,
      cashUsd: cash,
      positionSize,
      equityUsd: equity,
      note
    });
  }

  if (compareDecimal(positionSize, "0") > 0) {
    const last = quotes[quotes.length - 1];
    const mid = quoteMid(last);
    const exitNotional = multiplyDecimal(positionSize, mid, 8);
    const paperFill = simulateFill(tape, last.timestampUtc, "sell", exitNotional, config.feeBps);
    if (paperFill) {
      const proceeds = subtractDecimal(paperFill.filledNotionalUsd, paperFill.feeUsd, 8);
      cash = addDecimal(cash, proceeds, 8);
      closedPnls.push(subtractDecimal(proceeds, entryCost, 8));
      positionSize = "0";
      paperExits += 1;
      slippages.push(paperFill.slippage);
      journal.push({
        id: `journal.${tape.instrumentId}.${last.timestampUtc}.REPLAY_MARK_CLOSE`,
        asOfUtc: last.timestampUtc,
        action: "PAPER_EXIT_CANDIDATE",
        assessment: assessments[assessments.length - 1],
        record: createJournalRecord({
          id: `journal.${tape.instrumentId}.${last.timestampUtc}.REPLAY_MARK_CLOSE`,
          asOfUtc: last.timestampUtc,
          source: "replay",
          instrumentId: tape.instrumentId,
          action: "PAPER_EXIT_CANDIDATE",
          lines: assessments[assessments.length - 1].journal.lines,
          paperFillNote: paperFill ? "Replay marked the remaining paper position closed on the last quote. No live order." : null
        }),
        paperFill,
        cashUsd: cash,
        positionSize,
        equityUsd: cash,
        note: "Replay marked the remaining paper position closed on the last quote. No live order."
      });
    }
  }

  const winningTrades = closedPnls.filter(pnl => compareDecimal(pnl, "0") > 0).length;
  const hitRate = closedPnls.length === 0 ? null : divideDecimal(String(winningTrades), String(closedPnls.length), 8);
  const averageSlippage = slippages.length === 0
    ? null
    : divideDecimal(slippages.reduce((sum, value) => addDecimal(sum, value, 8), "0"), String(slippages.length), 8);

  return {
    contractVersion: REPLAY_CONTRACT,
    execution: "none",
    paperOnly: true,
    instrumentId: tape.instrumentId,
    venue: tape.venue,
    tapeEvents: tape.events.length,
    assessments,
    journal,
    metrics: {
      assessments: assessments.length,
      paperEntries,
      paperExits,
      closedTrades: closedPnls.length,
      winningTrades,
      hitRate,
      maxDrawdown,
      averageSlippage,
      startingEquityUsd: config.startingCashUsd,
      endingEquityUsd: cash,
      endingCashUsd: cash
    },
    orders: []
  };
}
