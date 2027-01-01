import {
  divideDecimal,
  subtractDecimal
} from "./decimal.js";
import { runMehyBrain } from "./brain.js";
import type { MehyFeeds } from "./feeds.js";
import type { MehyJournalRecord } from "./journal.js";
import type { ClosedLesson } from "./lessons.js";
import {
  snapshotTape,
  tapeWindowBefore,
  type MarketTape,
  type TapeEvent,
  type TapeTrade
} from "./market-tape.js";

export const ASSESSMENT_CONTRACT = "mehy.assessment.v1" as const;
export const MOMENTUM_EXPERIMENT = "signal.momentum.v4" as const;

export { MEHY_SPECIALISTS as ASSESSMENT_SPECIALISTS, type MehySpecialist as AssessmentSpecialist } from "./specialists.js";
import { MEHY_SPECIALISTS as ASSESSMENT_SPECIALISTS, type MehySpecialist as AssessmentSpecialist } from "./specialists.js";

export type AssessmentAction =
  | "NO_TRADE"
  | "HOLD"
  | "PAPER_LONG_CANDIDATE"
  | "PAPER_EXIT_CANDIDATE";

export type UniverseId = "liquid_spot" | "meme_high_risk" | "verification";

export interface AssessmentContext {
  universe: UniverseId;
  paperNotionalUsd: string;
  maxSpread: string;
  minExecutableDepthUsd: string;
  momentumLookbackTrades: number;
  momentumEntry: string;
  momentumExit: string;
  maxQuoteAgeMs: number;
  inPaperPosition: boolean;
  maxDepthShare: string;
  minPaperNotionalUsd: string;
  paperAccountUsd?: string;
  paperDrawdown?: string;
  paperEntryPrice?: string | null;
  paperPeakPrice?: string | null;
  paperStopPrice?: string | null;
}

export const DEFAULT_ASSESSMENT_CONTEXT: AssessmentContext = {
  universe: "liquid_spot",
  paperNotionalUsd: "25.00",
  maxSpread: "0.005",
  minExecutableDepthUsd: "50.00",
  momentumLookbackTrades: 8,
  momentumEntry: "0.008",
  momentumExit: "-0.004",
  maxQuoteAgeMs: 60_000,
  inPaperPosition: false,
  maxDepthShare: "0.05",
  minPaperNotionalUsd: "5.00",
  paperAccountUsd: "500.00",
  paperDrawdown: "0",
  paperEntryPrice: null,
  paperPeakPrice: null
};

export interface SpecialistAssessment {
  specialist: AssessmentSpecialist;
  status: "valid" | "review_required" | "unavailable";
  statement: string;
}

export interface SignalReading {
  experimentId: typeof MOMENTUM_EXPERIMENT;
  lookbackTrades: number;
  momentum: string | null;
  firstTradePrice: string | null;
  lastTradePrice: string | null;
  firstTradeUtc: string | null;
  lastTradeUtc: string | null;
}

export interface RiskReading {
  veto: boolean;
  reasons: string[];
}

export interface MehyAssessment {
  contractVersion: typeof ASSESSMENT_CONTRACT;
  experimentId: typeof MOMENTUM_EXPERIMENT;
  instrumentId: string;
  venue: string;
  asOfUtc: string;
  execution: "none";
  paperOnly: true;
  action: AssessmentAction;
  order: null;
  sizeUsd: "0";
  paperSizeUsd: string;
  specialists: SpecialistAssessment[];
  tape: {
    present: boolean;
    eventCount: number;
    hasTimestamps: boolean;
    hasDepth: boolean;
    spread: string | null;
    executableDepthUsd: string | null;
  };
  signal: SignalReading;
  risk: RiskReading;
  journalId: string;
  journal: MehyJournalRecord;
  positionStopPrice: string | null;
}

function tradesInWindow(events: readonly TapeEvent[]): TapeTrade[] {
  return events.filter((event): event is TapeTrade => event.kind === "trade");
}

export function readMomentum(events: readonly TapeEvent[], lookbackTrades: number): SignalReading {
  const trades = tradesInWindow(events);
  const window = trades.slice(-lookbackTrades);
  if (window.length < lookbackTrades) {
    return {
      experimentId: MOMENTUM_EXPERIMENT,
      lookbackTrades,
      momentum: null,
      firstTradePrice: window[0]?.price ?? null,
      lastTradePrice: window.at(-1)?.price ?? null,
      firstTradeUtc: window[0]?.timestampUtc ?? null,
      lastTradeUtc: window.at(-1)?.timestampUtc ?? null
    };
  }
  const first = window[0];
  const last = window[window.length - 1];
  const change = subtractDecimal(last.price, first.price, 8);
  return {
    experimentId: MOMENTUM_EXPERIMENT,
    lookbackTrades,
    momentum: divideDecimal(change, first.price, 8),
    firstTradePrice: first.price,
    lastTradePrice: last.price,
    firstTradeUtc: first.timestampUtc,
    lastTradeUtc: last.timestampUtc
  };
}

export function assessTape(
  tape: MarketTape | null,
  asOfUtc: string,
  context: AssessmentContext = DEFAULT_ASSESSMENT_CONTEXT,
  feeds?: MehyFeeds,
  extras?: { collaboration?: boolean; priorLessons?: ClosedLesson[]; regime?: import("./regime.js").MarketRegime | null }
): MehyAssessment {
  return assessmentFromBrain(tape, asOfUtc, context, feeds, extras);
}

function assessmentFromBrain(
  tape: MarketTape | null,
  asOfUtc: string,
  context: AssessmentContext,
  feeds?: MehyFeeds,
  extras?: { collaboration?: boolean; priorLessons?: ClosedLesson[]; regime?: import("./regime.js").MarketRegime | null }
): MehyAssessment {
  const brain = runMehyBrain({ tape, asOfUtc, context, feeds, collaboration: extras?.collaboration, priorLessons: extras?.priorLessons, regime: extras?.regime });
  const visible = tape ? tapeWindowBefore(tape, asOfUtc).events : [];
  const snapshot = tape && visible.length ? snapshotTape({ ...tape, events: visible }, asOfUtc) : null;
  const specialists: SpecialistAssessment[] = ASSESSMENT_SPECIALISTS.map(specialist => {
    const item = brain.opinions.find(opinion => opinion.specialist === specialist);
    return {
      specialist,
      status: item?.status ?? "unavailable",
      statement: item?.statement ?? `${specialist} non ha prodotto un parere.`
    };
  });
  return {
    contractVersion: ASSESSMENT_CONTRACT,
    experimentId: MOMENTUM_EXPERIMENT,
    instrumentId: brain.instrumentId,
    venue: brain.venue,
    asOfUtc,
    execution: "none",
    paperOnly: true,
    action: brain.action,
    order: null,
    sizeUsd: "0",
    paperSizeUsd: brain.paperSizeUsd,
    specialists,
    tape: {
      present: Boolean(tape),
      eventCount: snapshot?.eventCount ?? 0,
      hasTimestamps: snapshot?.hasTimestamps ?? false,
      hasDepth: snapshot?.hasDepth ?? false,
      spread: snapshot?.spread ?? null,
      executableDepthUsd: snapshot?.executableDepthUsd ?? null
    },
    signal: brain.signal,
    risk: { veto: brain.riskVeto, reasons: brain.riskReasons },
    journalId: brain.journalId,
    journal: { ...brain.journalRecord, source: "assessment" },
    positionStopPrice: brain.positionStopPrice
  };
}
