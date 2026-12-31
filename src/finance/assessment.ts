import {
  compareDecimal,
  divideDecimal,
  multiplyDecimal,
  subtractDecimal
} from "./decimal.js";
import {
  lastQuote,
  lastTrade,
  quoteSpread,
  snapshotTape,
  tapeWindow,
  walkBook,
  type MarketTape,
  type TapeEvent,
  type TapeTrade
} from "./market-tape.js";

export const ASSESSMENT_CONTRACT = "mehy.assessment.v1" as const;
export const MOMENTUM_EXPERIMENT = "signal.momentum.v4" as const;

export const ASSESSMENT_SPECIALISTS = [
  "SCOUT",
  "FUNDAMENTAL",
  "MACRO",
  "SHILL",
  "WHALE",
  "RUG",
  "RISK",
  "CHIEF",
  "SIGNAL",
  "SNIPER",
  "EXIT",
  "JOURNAL"
] as const;

export type AssessmentSpecialist = (typeof ASSESSMENT_SPECIALISTS)[number];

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
  minPaperNotionalUsd: "5.00"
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

function quoteAgeMs(asOfUtc: string, quoteUtc: string | undefined): number | null {
  if (!quoteUtc) return null;
  return Date.parse(asOfUtc) - Date.parse(quoteUtc);
}

export function assessTape(
  tape: MarketTape | null,
  asOfUtc: string,
  context: AssessmentContext = DEFAULT_ASSESSMENT_CONTEXT
): MehyAssessment {
  const resolved: AssessmentContext = { ...DEFAULT_ASSESSMENT_CONTEXT, ...context };
  const reasons: string[] = [];
  if (!tape) reasons.push("TAPE_ABSENT");

  const window = tape ? tapeWindow(tape, asOfUtc) : null;
  const snapshot = tape && window ? snapshotTape(tape, asOfUtc) : null;
  const quote = window ? lastQuote(window.events) : null;
  const trade = window ? lastTrade(window.events) : null;
  const signal = window
    ? readMomentum(window.events, resolved.momentumLookbackTrades)
    : readMomentum([], resolved.momentumLookbackTrades);
  let paperSizeUsd = "0";

  if (tape && window && window.events.length === 0) reasons.push("FINESTRA_VUOTA");
  if (snapshot && !snapshot.hasTimestamps) reasons.push("TIMESTAMP_ASSENTE");
  if (snapshot && !snapshot.hasDepth) reasons.push("PROFONDITA_ASSENTE");
  if (!quote) reasons.push("QUOTE_ASSENTE");
  if (!trade) reasons.push("TRADE_ASSENTE");

  if (quote) {
    const spread = quoteSpread(quote);
    if (compareDecimal(spread, resolved.maxSpread) > 0) reasons.push("SPREAD_OLTRE_SOGLIA");
    const age = quoteAgeMs(asOfUtc, quote.timestampUtc);
    if (age !== null && age > resolved.maxQuoteAgeMs) reasons.push("QUOTE_STALE");
    if (snapshot?.executableDepthUsd) {
      const depthCap = multiplyDecimal(snapshot.executableDepthUsd, resolved.maxDepthShare, 8);
      paperSizeUsd = compareDecimal(resolved.paperNotionalUsd, depthCap) <= 0 ? resolved.paperNotionalUsd : depthCap;
      if (compareDecimal(paperSizeUsd, resolved.minPaperNotionalUsd) < 0) reasons.push("SIZE_SOTTO_MINIMO");
      if (compareDecimal(resolved.paperNotionalUsd, depthCap) > 0) reasons.push("SIZE_RIDOTTA_DA_PROFONDITA");
    }
    const sizedNotional = compareDecimal(paperSizeUsd, "0") > 0 ? paperSizeUsd : resolved.paperNotionalUsd;
    const buyFill = walkBook(quote, "buy", sizedNotional);
    const sellFill = walkBook(quote, "sell", sizedNotional);
    if (!buyFill.complete || !sellFill.complete) reasons.push("PROFONDITA_INSUFFICIENTE");
    if (snapshot?.executableDepthUsd && compareDecimal(snapshot.executableDepthUsd, resolved.minExecutableDepthUsd) < 0) {
      reasons.push("PROFONDITA_SOTTO_MINIMO");
    }
  }

  if (resolved.universe === "meme_high_risk") reasons.push("MEME_NON_OPERABILE");
  if (signal.momentum === null) reasons.push("MOMENTUM_INCOMPLETO");

  reasons.push("NO_LIVE_ORDERS");
  const marketReasons = reasons.filter(reason => reason !== "NO_LIVE_ORDERS" && reason !== "SIZE_RIDOTTA_DA_PROFONDITA");
  const veto = marketReasons.length > 0;

  let action: AssessmentAction = "NO_TRADE";
  if (!veto && resolved.inPaperPosition && signal.momentum && compareDecimal(signal.momentum, resolved.momentumExit) <= 0) {
    action = "PAPER_EXIT_CANDIDATE";
  } else if (!veto && resolved.inPaperPosition) {
    action = "HOLD";
  } else if (!veto && signal.momentum && compareDecimal(signal.momentum, resolved.momentumEntry) >= 0) {
    action = "PAPER_LONG_CANDIDATE";
  } else if (!veto) {
    action = "HOLD";
  }

  const specialists: SpecialistAssessment[] = [
    {
      specialist: "SCOUT",
      status: snapshot?.hasTimestamps && snapshot.hasDepth ? "valid" : "review_required",
      statement: snapshot?.hasTimestamps && snapshot.hasDepth
        ? `Tape ${tape?.instrumentId} has ${snapshot.eventCount} events, spread ${snapshot.spread}, executable depth ${snapshot.executableDepthUsd} USD.`
        : "Tape timestamps or order-book depth are missing. No quote was invented."
    },
    {
      specialist: "FUNDAMENTAL",
      status: "unavailable",
      statement: "No filing or statement feed is attached. FUNDAMENTAL abstains."
    },
    {
      specialist: "MACRO",
      status: "unavailable",
      statement: "No macro calendar or rates tape is attached. MACRO abstains."
    },
    {
      specialist: "SHILL",
      status: "unavailable",
      statement: "No social corpus is attached. SHILL does not infer a campaign from prints."
    },
    {
      specialist: "WHALE",
      status: trade ? "review_required" : "unavailable",
      statement: trade
        ? `Last print ${trade.size} at ${trade.price} on ${trade.timestampUtc}. Size is not treated as wallet identity.`
        : "No print is available. WHALE does not infer an unobserved position."
    },
    {
      specialist: "RUG",
      status: resolved.universe === "meme_high_risk" ? "review_required" : "unavailable",
      statement: resolved.universe === "meme_high_risk"
        ? "Meme universe stays blocked: LP lock, developer share and holder cluster are unknown."
        : "Digital-asset rug checks stay idle on this liquid tape."
    },
    {
      specialist: "RISK",
      status: "valid",
      statement: `Veto ${veto ? "active" : "clear for paper candidate only"}: ${reasons.join(", ")}. Paper size ${paperSizeUsd} USD from depth share ${resolved.maxDepthShare}. Thresholds are not relaxed.`
    },
    {
      specialist: "CHIEF",
      status: "review_required",
      statement: "RISK remains the authority. CHIEF cannot clear a veto or authorize a live order."
    },
    {
      specialist: "SIGNAL",
      status: signal.momentum === null ? "review_required" : "valid",
      statement: signal.momentum === null
        ? `${MOMENTUM_EXPERIMENT} needs ${resolved.momentumLookbackTrades} timestamped trades.`
        : `${MOMENTUM_EXPERIMENT} momentum ${signal.momentum} from ${signal.firstTradeUtc} to ${signal.lastTradeUtc}.`
    },
    {
      specialist: "SNIPER",
      status: "review_required",
      statement: "Abstain. A paper candidate still does not create an order."
    },
    {
      specialist: "EXIT",
      status: "valid",
      statement: resolved.inPaperPosition
        ? `Paper position open. Exit candidate uses momentum ${signal.momentum ?? "unavailable"} and does not send a close order.`
        : "No paper position. Realized and unrealized stay separate."
    },
    {
      specialist: "JOURNAL",
      status: "valid",
      statement: `Assessment ${action} on ${tape?.instrumentId ?? "none"} at ${asOfUtc}: momentum ${signal.momentum ?? "unavailable"}, depth ${snapshot?.executableDepthUsd ?? "unavailable"}, paper size ${paperSizeUsd}, reasons ${reasons.join(", ")}. Execution none.`
    }
  ];

  const journalId = `journal.${tape?.instrumentId ?? "none"}.${asOfUtc}.${action}`;

  return {
    contractVersion: ASSESSMENT_CONTRACT,
    experimentId: MOMENTUM_EXPERIMENT,
    instrumentId: tape?.instrumentId ?? "none",
    venue: tape?.venue ?? "none",
    asOfUtc,
    execution: "none",
    paperOnly: true,
    action,
    order: null,
    sizeUsd: "0",
    paperSizeUsd: veto ? "0" : paperSizeUsd,
    specialists,
    tape: {
      present: Boolean(tape),
      eventCount: snapshot?.eventCount ?? 0,
      hasTimestamps: snapshot?.hasTimestamps ?? false,
      hasDepth: snapshot?.hasDepth ?? false,
      spread: snapshot?.spread ?? null,
      executableDepthUsd: snapshot?.executableDepthUsd ?? null
    },
    signal,
    risk: { veto, reasons },
    journalId
  };
}
