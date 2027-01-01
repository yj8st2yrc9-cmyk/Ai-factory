import { assessTape, DEFAULT_ASSESSMENT_CONTEXT, type MehyAssessment } from "./assessment.js";
import { runMehyBrain, type MehyBrainDecision } from "./brain.js";
import { leadFactsFromTape, runBelt, type LeadFacts } from "./belt.js";
import { snapshotTape, type MarketTape, type TapeSnapshot } from "./market-tape.js";
import {
  EQUITY_ADAPTER,
  RADAR_UNIVERSE,
  TRADING212_ADAPTER
} from "./public-radar.js";
import { DEFAULT_REPLAY_CONFIG, replayTape, type JournalEntry, type ReplayMetrics, type ReplayResult } from "./replay.js";
import { buildRadarSyntheticTape, buildSyntheticTape, RADAR_SCREEN_INSTRUMENTS } from "./synthetic-tape.js";
import { DEFAULT_MEHY_FEEDS, type ChainIntegritySnapshot, type FundamentalSnapshot, type MacroSnapshot, type MehyFeeds, type SocialSnapshot } from "./feeds.js";
import { LIVE_RADAR_SOURCE_IT, type LiveRadarMarketMeta, type LiveRadarTapeStatus } from "./live-radar-tape.js";
import { decisionAfter } from "./clock.js";

export interface RadarMarketView {
  status: LiveRadarTapeStatus;
  source: string;
  sourceUrl: string | null;
  observedAtUtc: string | null;
  reason: string | null;
}

export interface RadarTabReport {
  tab: "Radar";
  contractVersion: "mehy.radar.v1";
  execution: "none";
  paperOnly: true;
  trading212: typeof TRADING212_ADAPTER;
  equities: typeof EQUITY_ADAPTER;
  tapeSource: "synthetic" | "recorded" | "public_ticker" | "unavailable";
  tape: TapeSnapshot;
  latestAssessment: MehyAssessment;
  brain: MehyBrainDecision;
  belt: ReturnType<typeof runBelt>;
  replay: {
    contractVersion: ReplayResult["contractVersion"];
    metrics: ReplayMetrics;
    journalCount: number;
    lastJournal: JournalEntry | null;
    journal: Array<{
      id: string;
      asOfUtc: string;
      action: string;
      note: string;
    }>;
    tearSheet: ReplayResult["tearSheet"] | null;
    sweepTrials: number;
  };
  instruments: string[];
  recentPrices: string[];
  feedMode: "synthetic" | "live";
  market: RadarMarketView;
  feeds: {
    fundamental: FundamentalSnapshot | null;
    macro: MacroSnapshot | null;
    social: SocialSnapshot | null;
    chain: ChainIntegritySnapshot | null;
  };
  orders: [];
}

export interface ReadRadarTabOptions {
  asOfUtc?: string;
  market?: LiveRadarMarketMeta;
  leverage?: import("./leverage.js").LeverageReading | null;
  correlation?: number | null;
  institutional?: import("./sec-13f.js").InstitutionalReading | null;
}

function emptySnapshot(instrumentId: string, venue: string, asOfUtc: string): TapeSnapshot {
  return {
    instrumentId,
    venue,
    asOfUtc,
    eventCount: 0,
    quoteCount: 0,
    tradeCount: 0,
    hasTimestamps: false,
    hasDepth: false,
    lastQuote: null,
    lastTrade: null,
    spread: null,
    mid: null,
    bidDepthUsd: null,
    askDepthUsd: null,
    executableDepthUsd: null
  };
}

function emptyReplay(): RadarTabReport["replay"] {
  return {
    contractVersion: "mehy.replay.v1",
    metrics: {
      assessments: 0,
      paperEntries: 0,
      paperExits: 0,
      closedTrades: 0,
      winningTrades: 0,
      hitRate: null,
      maxDrawdown: "0",
      averageSlippage: null,
      startingEquityUsd: DEFAULT_REPLAY_CONFIG.startingCashUsd,
      endingEquityUsd: DEFAULT_REPLAY_CONFIG.startingCashUsd,
      endingCashUsd: DEFAULT_REPLAY_CONFIG.startingCashUsd
    },
    journalCount: 0,
    lastJournal: null,
    journal: [],
    tearSheet: null,
    sweepTrials: 0
  };
}

function missingLead(instrumentId: string, universe: LeadFacts["universe"]): LeadFacts {
  return {
    instrumentId,
    universe,
    currency: "USD",
    eventTimestampUtc: null,
    executableDepthUsd: null,
    quality: "partial",
    spread: null,
    lpLocked: null,
    devSupplyShare: null,
    topHolderCluster: null,
    socialPosts: null,
    sessionMove: null
  };
}

function lastDataTimestamp(tape: MarketTape): string | null {
  const quote = [...tape.events].reverse().find(event => event.kind === "quote");
  const trade = [...tape.events].reverse().find(event => event.kind === "trade");
  return quote?.timestampUtc ?? trade?.timestampUtc ?? null;
}

function resolveTape(
  tape: MarketTape | null | undefined,
  feedMode: "synthetic" | "live",
  instrumentId?: string
): MarketTape | null {
  if (tape) return tape;
  if (tape === null || feedMode === "live") return null;
  return instrumentId ? buildRadarSyntheticTape(instrumentId) : buildSyntheticTape();
}

function marketFromTape(
  tape: MarketTape | null,
  feedMode: "synthetic" | "live",
  asOfUtc: string,
  override?: LiveRadarMarketMeta
): RadarMarketView {
  if (override) {
    if (!tape) {
      return {
        status: override.status === "ready" ? "unavailable" : override.status,
        source: override.source,
        sourceUrl: override.sourceUrl,
        observedAtUtc: override.observedAtUtc,
        reason: override.reason ?? "Dato di mercato non disponibile"
      };
    }
    return override;
  }
  if (!tape) {
    return {
      status: "unavailable",
      source: feedMode === "live" ? LIVE_RADAR_SOURCE_IT : "nastro sintetico paper",
      sourceUrl: feedMode === "live" ? "https://api.kraken.com/0/public/" : null,
      observedAtUtc: null,
      reason: "Dato di mercato non disponibile"
    };
  }
  const observedAtUtc = lastDataTimestamp(tape) ?? asOfUtc;
  const age = Date.parse(asOfUtc) - Date.parse(observedAtUtc);
  const stale = feedMode === "live" && tape.source !== "synthetic" && Number.isFinite(age) && age > DEFAULT_ASSESSMENT_CONTEXT.maxQuoteAgeMs;
  return {
    status: stale ? "stale" : "ready",
    source: tape.source === "synthetic" ? "nastro sintetico paper" : LIVE_RADAR_SOURCE_IT,
    sourceUrl: tape.source === "synthetic" ? null : "https://api.kraken.com/0/public/",
    observedAtUtc,
    reason: stale ? "Il nastro di mercato è stantio" : null
  };
}

/**
 * Payload the Radar tab reads. Offline mode stays on the synthetic tape.
 * Live mode never substitutes synthetic prices when the public tape is missing.
 */
export function readRadarTab(
  tape?: MarketTape | null,
  feeds: MehyFeeds | undefined = DEFAULT_MEHY_FEEDS,
  feedMode: "synthetic" | "live" = "synthetic",
  instrumentId?: string,
  options: ReadRadarTabOptions = {}
): RadarTabReport {
  const resolvedFeeds = feeds ?? DEFAULT_MEHY_FEEDS;
  const resolvedTape = resolveTape(tape, feedMode, instrumentId);
  const resolvedInstrument = resolvedTape?.instrumentId ?? instrumentId ?? (feedMode === "live" ? "BTC-USD" : "SYN-BTC");
  const universe = RADAR_UNIVERSE.find(item => item.instrumentId === resolvedInstrument)?.universe
    ?? (resolvedInstrument === "SYN-BTC" ? "verification" : "liquid_spot");
  const context = { ...DEFAULT_ASSESSMENT_CONTEXT, universe: universe === "meme_high_risk" ? "meme_high_risk" as const : DEFAULT_ASSESSMENT_CONTEXT.universe };
  const lastTapeUtc = resolvedTape?.events[resolvedTape.events.length - 1]?.timestampUtc;
  const fallbackAsOf = lastTapeUtc ? decisionAfter(lastTapeUtc) : new Date().toISOString();
  const requestedAsOf = options.asOfUtc ?? (feedMode === "live" ? new Date().toISOString() : fallbackAsOf);
  const lastEventUtc = resolvedTape?.events[resolvedTape.events.length - 1]?.timestampUtc;
  const asOfUtc = feedMode === "live" && lastEventUtc && Date.parse(lastEventUtc) > Date.parse(requestedAsOf)
    ? decisionAfter(lastEventUtc)
    : requestedAsOf;
  const snapshot = resolvedTape ? snapshotTape(resolvedTape, asOfUtc) : emptySnapshot(resolvedInstrument, feedMode === "live" ? "kraken" : "none", asOfUtc);
  const brain = runMehyBrain({ tape: resolvedTape, asOfUtc, feeds: resolvedFeeds, context, leverage: options.leverage, correlation: options.correlation, institutional: options.institutional });
  const latestAssessment = assessTape(resolvedTape, asOfUtc, context, resolvedFeeds);
  const replay = resolvedTape
    ? replayTape(resolvedTape, { ...DEFAULT_REPLAY_CONFIG, context }, resolvedFeeds)
    : null;
  const market = marketFromTape(resolvedTape, feedMode, asOfUtc, options.market);
  return {
    tab: "Radar",
    contractVersion: "mehy.radar.v1",
    execution: "none",
    paperOnly: true,
    trading212: TRADING212_ADAPTER,
    equities: EQUITY_ADAPTER,
    tapeSource: resolvedTape?.source ?? "unavailable",
    tape: snapshot,
    latestAssessment,
    brain,
    belt: runBelt([resolvedTape ? leadFactsFromTape(resolvedTape, universe) : missingLead(resolvedInstrument, universe)]),
    replay: replay
      ? {
          contractVersion: replay.contractVersion,
          metrics: replay.metrics,
          journalCount: replay.journal.length,
          lastJournal: replay.journal.at(-1) ?? null,
          journal: replay.journal.slice(-24).map(entry => ({
            id: entry.id,
            asOfUtc: entry.asOfUtc,
            action: entry.action,
            note: entry.lesson ? `${entry.note} Lezione: ${entry.lesson.lesson}` : entry.note
          })),
          tearSheet: replay.tearSheet,
          sweepTrials: replay.sweep.trialsAdded
        }
      : emptyReplay(),
    instruments: [...RADAR_SCREEN_INSTRUMENTS],
    recentPrices: resolvedTape ? resolvedTape.events.filter(event => event.kind === "trade").slice(-32).map(event => event.price) : [],
    feedMode,
    market,
    feeds: {
      fundamental: resolvedFeeds.fundamental.read(resolvedInstrument, asOfUtc)
        ?? resolvedFeeds.fundamental.read("AAPL", asOfUtc),
      macro: resolvedFeeds.macro.read(asOfUtc),
      social: resolvedFeeds.social.read(resolvedInstrument, asOfUtc),
      chain: resolvedFeeds.chain.read(resolvedInstrument, asOfUtc)
    },
    orders: []
  };
}
