import { snapshotTape, type MarketTape } from "./market-tape.js";
import { evaluateRisk } from "./risk.js";

export const BELT_RULES_V1 = {
  id: "mehy.belt.v1",
  maxSpread: "0.005",
  sizeWhenClearedUsd: "0",
  execution: "none"
} as const;

export interface LeadFacts {
  instrumentId: string;
  universe: "liquid_spot" | "meme_high_risk" | "verification";
  currency: "USD" | "USDT" | "unknown";
  eventTimestampUtc: string | null;
  executableDepthUsd: string | null;
  quality: "partial" | "complete";
  spread: string | null;
  lpLocked: boolean | null;
  devSupplyShare: string | null;
  topHolderCluster: string | null;
  socialPosts: number | null;
  sessionMove: string | null;
}

export interface ClosedAnswer {
  question: string;
  answer: "yes" | "no" | "missing";
}

export interface BeltVerdict {
  instrumentId: string;
  decision: "NO" | "CHECKS_CLEARED_NO_ORDER";
  order: null;
  sizeUsd: "0";
  reasons: string[];
  judge: ClosedAnswer[];
}

export const KRAKEN_LEADS: readonly LeadFacts[] = [
  lead("BTC-USD", "liquid_spot", "0.00001017", "-0.01604283"),
  lead("ETH-USD", "liquid_spot", "0.00003163", "-0.00844746"),
  lead("SOL-USD", "liquid_spot", "0.00084310", "-0.01706710"),
  lead("DOGE-USD", "meme_high_risk", "0.00038150", "-0.02470061"),
  lead("PEPE-USD", "meme_high_risk", "0.00268889", "-0.06582914"),
  lead("BONK-USD", "meme_high_risk", "0.00533903", "-0.03901436"),
  lead("WIF-USD", "meme_high_risk", "0.01316367", "-0.03634826")
];

function lead(instrumentId: string, universe: LeadFacts["universe"], spread: string, sessionMove: string): LeadFacts {
  return {
    instrumentId,
    universe,
    currency: "USD",
    eventTimestampUtc: null,
    executableDepthUsd: null,
    quality: "partial",
    spread,
    lpLocked: null,
    devSupplyShare: null,
    topHolderCluster: null,
    socialPosts: null,
    sessionMove
  };
}

function spreadTooWide(spread: string | null): boolean | null {
  if (spread === null) return null;
  const value = Number(spread);
  const limit = Number(BELT_RULES_V1.maxSpread);
  if (!Number.isFinite(value) || !Number.isFinite(limit)) return null;
  return value > limit;
}

export function judgeLead(facts: LeadFacts): BeltVerdict {
  const wide = spreadTooWide(facts.spread);
  const risk = evaluateRisk({
    tapePresent: true,
    windowEmpty: false,
    hasTimestamps: Boolean(facts.eventTimestampUtc),
    hasDepth: Boolean(facts.executableDepthUsd),
    quotePresent: Boolean(facts.eventTimestampUtc),
    tradePresent: true,
    spread: facts.spread,
    maxSpread: BELT_RULES_V1.maxSpread,
    quoteAgeMs: 0,
    maxQuoteAgeMs: 60_000,
    executableDepthUsd: facts.executableDepthUsd,
    minExecutableDepthUsd: "0.01",
    paperNotionalUsd: "25.00",
    maxDepthShare: "0.05",
    minPaperNotionalUsd: "5.00",
    buyFillComplete: facts.executableDepthUsd ? true : null,
    sellFillComplete: facts.executableDepthUsd ? true : null,
    universe: facts.universe,
    momentumComplete: true,
    sniperReady: null,
    rugOppose: false,
    shillCampaign: false,
    currencyUsd: facts.currency === "USD",
    qualityComplete: facts.quality === "complete",
    lpLocked: facts.lpLocked,
    devSupplyShare: facts.devSupplyShare,
    topHolderCluster: facts.topHolderCluster,
    socialPosts: facts.socialPosts,
    requestedLiveExecution: false
  });
  const judge: ClosedAnswer[] = [
    { question: "event_time_present", answer: facts.eventTimestampUtc ? "yes" : "missing" },
    { question: "executable_depth_present", answer: facts.executableDepthUsd ? "yes" : "missing" },
    { question: "spread_within_limit", answer: wide === null ? "missing" : wide ? "no" : "yes" },
    {
      question: "integrity_fields_present",
      answer: facts.universe === "liquid_spot"
        ? "yes"
        : facts.lpLocked === null || facts.devSupplyShare === null || facts.topHolderCluster === null || facts.socialPosts === null ? "missing" : "yes"
    }
  ];
  const reasons = risk.reasons.filter(reason => reason !== "NO_LIVE_ORDERS");
  const cleared = !risk.veto && judge.every(item => item.answer === "yes");
  return {
    instrumentId: facts.instrumentId,
    decision: cleared ? "CHECKS_CLEARED_NO_ORDER" : "NO",
    order: null,
    sizeUsd: "0",
    reasons,
    judge
  };
}

export function runBelt(leads: readonly LeadFacts[]) {
  const verdicts = leads.map(judgeLead);
  const clearedWithoutOrder = verdicts.filter(item => item.decision === "CHECKS_CLEARED_NO_ORDER").length;
  return {
    rules: BELT_RULES_V1,
    execution: "none" as const,
    scanned: verdicts.length,
    rejected: verdicts.length - clearedWithoutOrder,
    clearedWithoutOrder,
    orders: [] as [],
    verdicts
  };
}

export function runPublicBelt() {
  return runBelt(KRAKEN_LEADS);
}

/** Map a recorded tape onto belt facts. Missing feeds stay unknown. */
export function leadFactsFromTape(
  tape: MarketTape,
  universe: LeadFacts["universe"] = "verification"
): LeadFacts {
  const snapshot = snapshotTape(tape);
  return {
    instrumentId: tape.instrumentId,
    universe,
    currency: tape.currency,
    eventTimestampUtc: snapshot.lastQuote?.timestampUtc ?? snapshot.lastTrade?.timestampUtc ?? null,
    executableDepthUsd: snapshot.executableDepthUsd,
    quality: tape.quality === "complete" && snapshot.hasDepth && snapshot.hasTimestamps ? "complete" : "partial",
    spread: snapshot.spread,
    lpLocked: null,
    devSupplyShare: null,
    topHolderCluster: null,
    socialPosts: null,
    sessionMove: null
  };
}
