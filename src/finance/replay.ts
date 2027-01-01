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
import { createJournalRecord, type JournalLesson, type MehyJournalRecord } from "./journal.js";
import { scoreLessonBenchmark, type ClosedLesson } from "./lessons.js";
import { setOpenRisk } from "./portfolio-risk.js";
import { runWalkForward, type WalkForwardResult } from "./walkforward.js";
import type { TapeTrade } from "./market-tape.js";
import { decisionAfter } from "./clock.js";
import { applyMinimumSlippagePrice, floorSlippage } from "./costs.js";
import { positionStopPrice } from "./risk.js";
import { tapeWindowBefore } from "./market-tape.js";
import { buildTearSheet, type TearSheet } from "./tearsheet.js";
import { runParameterSweep, type SweepResult } from "./sweep.js";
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
  lesson: JournalLesson | null;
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
  tearSheet: TearSheet;
  sweep: SweepResult;
  walkForward: WalkForwardResult;
  orders: [];
}

export interface ReplayConfig {
  startingCashUsd: string;
  feeBps: string;
  context: AssessmentContext;
  collaboration?: boolean;
  latencyMs?: number;
  allowPartialFills?: boolean;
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
  feeBps: string,
  allowPartial = false
): PaperSimFill | null {
  const quote = lastQuote(tapeWindow(tape, asOfUtc).events);
  if (!quote) return null;
  const fill = walkBook(quote, side, notionalUsd);
  if ((!fill.complete && !allowPartial) || !fill.vwap || !fill.mid || fill.slippage === null) return null;
  if (compareDecimal(fill.filledNotionalUsd, "0") <= 0) return null;
  return {
    side,
    timestampUtc: quote.timestampUtc,
    requestedNotionalUsd: notionalUsd,
    filledNotionalUsd: fill.filledNotionalUsd,
    filledSize: fill.filledSize,
    vwap: fill.vwap,
    mid: fill.mid,
    slippage: floorSlippage(fill.slippage),
    feeUsd: feeOn(fill.filledNotionalUsd, feeBps),
    complete: fill.complete
  };
}

function midAtOrBefore(tape: MarketTape, utc: string): number | null {
  const quote = [...tape.events].reverse().find(event => event.kind === "quote" && event.timestampUtc <= utc);
  if (!quote || quote.kind !== "quote") return null;
  const mid = Number(quoteMid(quote));
  return Number.isFinite(mid) && mid > 0 ? mid : null;
}

function lessonBenchmark(tape: MarketTape, entryUtc: string | null, exitUtc: string, entryPrice: string | null, exitPrice: string | null) {
  const start = entryUtc ? midAtOrBefore(tape, entryUtc) : null;
  const end = midAtOrBefore(tape, exitUtc);
  const entry = entryPrice ? Number(entryPrice) : null;
  const exit = exitPrice ? Number(exitPrice) : null;
  const tradeReturn = entry && exit && entry > 0 ? exit / entry - 1 : null;
  const holdReturn = start && end ? end / start - 1 : null;
  return scoreLessonBenchmark(tradeReturn, holdReturn);
}

function assertNoPeeking(tape: MarketTape, decisionUtc: string): void {
  const visible = tapeWindowBefore(tape, decisionUtc).events;
  for (const event of visible) {
    if (!(Date.parse(event.timestampUtc) < Date.parse(decisionUtc))) {
      throw new Error(`No-peeking guard: event ${event.timestampUtc} is not strictly before ${decisionUtc}`);
    }
  }
  const leaked = tape.events.find(event => Date.parse(event.timestampUtc) >= Date.parse(decisionUtc) && visible.includes(event));
  if (leaked) throw new Error(`No-peeking guard: future event ${leaked.timestampUtc} entered the decision window`);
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
  const equityCurve: string[] = [config.startingCashUsd];
  let barsInPosition = 0;
  let entryPrice: string | null = null;
  let entryUtc: string | null = null;
  let peakPrice: string | null = null;
  let worstPrice: string | null = null;
  let stopPrice: string | null = null;
  const closedLessons: ClosedLesson[] = [];
  const collaboration = config.collaboration !== false;
  setOpenRisk(tape.instrumentId, 0);

  for (const quote of quotes) {
    const decisionUtc = decisionAfter(quote.timestampUtc);
    assertNoPeeking(tape, decisionUtc);
    const inPaperPosition = compareDecimal(positionSize, "0") > 0;
    const assessment = assessTape(tape, decisionUtc, {
      ...config.context,
      inPaperPosition,
      paperAccountUsd: cash,
      paperDrawdown: maxDrawdown,
      paperEntryPrice: entryPrice,
      paperPeakPrice: peakPrice,
      paperStopPrice: stopPrice
    }, feeds, { collaboration, priorLessons: closedLessons });
    assessments.push(assessment);

    let paperFill: PaperSimFill | null = null;
    let note = `${tape.instrumentId} ${assessment.action} at ${quote.timestampUtc}. Momentum ${assessment.signal.momentum ?? "unavailable"}. RISK ${assessment.risk.reasons.join(", ")}. No paper fill.`;

    const paperNotional = compareDecimal(assessment.paperSizeUsd, "0") > 0
      ? assessment.paperSizeUsd
      : config.context.paperNotionalUsd;

    if (!inPaperPosition && assessment.action === "PAPER_LONG_CANDIDATE") {
      const fillUtc = config.latencyMs ? new Date(Date.parse(quote.timestampUtc) + config.latencyMs).toISOString() : quote.timestampUtc;
      paperFill = simulateFill(tape, fillUtc, "buy", paperNotional, config.feeBps, config.allowPartialFills === true);
      if (paperFill) {
        paperFill = { ...paperFill, vwap: applyMinimumSlippagePrice(paperFill.mid, "buy", paperFill.vwap), slippage: floorSlippage(paperFill.slippage) };
        const totalCost = addDecimal(paperFill.filledNotionalUsd, paperFill.feeUsd, 8);
        if (compareDecimal(totalCost, cash) <= 0) {
          cash = subtractDecimal(cash, totalCost, 8);
          positionSize = paperFill.filledSize;
          entryCost = totalCost;
          entryPrice = paperFill.vwap;
          entryUtc = quote.timestampUtc;
          peakPrice = paperFill.vwap;
          worstPrice = paperFill.vwap;
          stopPrice = assessment.positionStopPrice ?? positionStopPrice(paperFill.vwap, null);
          paperEntries += 1;
          setOpenRisk(tape.instrumentId, 0.005);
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
      const fillUtc = config.latencyMs ? new Date(Date.parse(quote.timestampUtc) + config.latencyMs).toISOString() : quote.timestampUtc;
      paperFill = simulateFill(tape, fillUtc, "sell", exitNotional, config.feeBps, config.allowPartialFills === true);
      if (paperFill) {
        paperFill = { ...paperFill, vwap: applyMinimumSlippagePrice(paperFill.mid, "sell", paperFill.vwap), slippage: floorSlippage(paperFill.slippage) };
        const proceeds = subtractDecimal(paperFill.filledNotionalUsd, paperFill.feeUsd, 8);
        cash = addDecimal(cash, proceeds, 8);
        if (paperFill.complete) {
          closedPnls.push(subtractDecimal(proceeds, entryCost, 8));
          positionSize = "0";
          entryCost = "0";
        } else {
          positionSize = subtractDecimal(positionSize, paperFill.filledSize, 8);
        }
        paperExits += 1;
        slippages.push(paperFill.slippage);
        note = `${tape.instrumentId} paper sell ${paperFill.filledSize} at VWAP ${paperFill.vwap}, slippage ${paperFill.slippage}, fee ${paperFill.feeUsd}. Cash ${cash}. No live order.`;
      }
    }

    const mid = quoteMid(quote);
    if (compareDecimal(positionSize, "0") > 0) {
      if (!peakPrice || compareDecimal(mid, peakPrice) > 0) peakPrice = mid;
      if (!worstPrice || compareDecimal(mid, worstPrice) < 0) worstPrice = mid;
    }
    const equity = markEquity(cash, positionSize, mid);
    equityCurve.push(equity);
    if (compareDecimal(positionSize, "0") > 0) barsInPosition += 1;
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
      note,
      lesson: paperFill && entryPrice ? {
        trade: `${paperFill.side} ${paperFill.filledSize}`,
        expectedFill: paperFill.mid,
        actualFill: paperFill.vwap,
        expectedSlippage: "0.001",
        actualSlippage: paperFill.slippage,
        worstPointR: worstPrice && entryPrice && stopPrice ? divideDecimal(subtractDecimal(entryPrice, worstPrice, 8), subtractDecimal(entryPrice, stopPrice, 8), 8) : null,
        context: `${tape.instrumentId} ${assessment.action} stop ${stopPrice ?? "non disponibile"}`,
        ruleFollowed: true,
        lesson: paperFill.side === "buy"
          ? "Ingresso paper registrato con fill, slippage minimo e stop -15%."
          : "Uscita paper registrata: confrontare fill atteso e fill osservato.",
        ...(paperFill.side === "sell"
          ? lessonBenchmark(tape, entryUtc, quote.timestampUtc, entryPrice, paperFill.vwap)
          : { excessVsFlat: null, excessVsHold: null, benchmark: "non disponibile" as const })
      } : null
    });
    const closed = journal.at(-1)?.lesson;
    if (paperFill?.side === "sell" && closed) {
      closedLessons.push({
        instrumentId: tape.instrumentId,
        closedAtUtc: decisionAfter(quote.timestampUtc),
        lesson: closed
      });
    }
    if (paperFill?.side === "sell") {
      entryPrice = null;
      peakPrice = null;
      worstPrice = null;
      stopPrice = null;
      setOpenRisk(tape.instrumentId, 0);
    }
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
      setOpenRisk(tape.instrumentId, 0);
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
        note: "Replay marked the remaining paper position closed on the last quote. No live order.",
        lesson: {
          trade: `sell ${paperFill.filledSize}`,
          expectedFill: paperFill.mid,
          actualFill: paperFill.vwap,
          expectedSlippage: "0.001",
          actualSlippage: paperFill.slippage,
          worstPointR: null,
          context: `${tape.instrumentId} chiusura mark-to-market`,
          ruleFollowed: true,
          lesson: "La posizione paper residua è stata chiusa sull'ultima quota. Nessun ordine live.",
          ...lessonBenchmark(tape, entryUtc, last.timestampUtc, entryPrice, paperFill.vwap)
        }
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
    tearSheet: buildTearSheet({
      equity: equityCurve,
      closedPnls,
      barsInPosition,
      bars: quotes.length,
      maxDrawdown
    }),
    sweep: runParameterSweep(tape, decisionAfter(tape.events[tape.events.length - 1].timestampUtc)),
    walkForward: runWalkForward(tape.events.filter((event): event is TapeTrade => event.kind === "trade")),
    orders: []
  };
}
