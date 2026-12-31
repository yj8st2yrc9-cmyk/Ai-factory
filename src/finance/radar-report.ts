import { assessTape, DEFAULT_ASSESSMENT_CONTEXT, type MehyAssessment } from "./assessment.js";
import { runMehyBrain, type MehyBrainDecision } from "./brain.js";
import { leadFactsFromTape, runBelt } from "./belt.js";
import { snapshotTape, type TapeSnapshot } from "./market-tape.js";
import {
  EQUITY_ADAPTER,
  RADAR_UNIVERSE,
  TRADING212_ADAPTER
} from "./public-radar.js";
import { DEFAULT_REPLAY_CONFIG, replayTape, type JournalEntry, type ReplayMetrics, type ReplayResult } from "./replay.js";
import { buildRadarSyntheticTape, buildSyntheticTape, RADAR_SCREEN_INSTRUMENTS } from "./synthetic-tape.js";
import { DEFAULT_MEHY_FEEDS, type ChainIntegritySnapshot, type FundamentalSnapshot, type MacroSnapshot, type MehyFeeds, type SocialSnapshot } from "./feeds.js";

export interface RadarTabReport {
  tab: "Radar";
  contractVersion: "mehy.radar.v1";
  execution: "none";
  paperOnly: true;
  trading212: typeof TRADING212_ADAPTER;
  equities: typeof EQUITY_ADAPTER;
  tapeSource: "synthetic" | "recorded" | "public_ticker";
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
  };
  instruments: string[];
  recentPrices: string[];
  feedMode: "synthetic" | "live";
  feeds: {
    fundamental: FundamentalSnapshot | null;
    macro: MacroSnapshot | null;
    social: SocialSnapshot | null;
    chain: ChainIntegritySnapshot | null;
  };
  orders: [];
}

/**
 * Payload the Radar tab reads. Uses the recorded-style synthetic tape so the
 * report stays deterministic and does not need a wallet, broker or API key.
 */
export function readRadarTab(
  tape?: Parameters<typeof snapshotTape>[0],
  feeds: MehyFeeds | undefined = DEFAULT_MEHY_FEEDS,
  feedMode: "synthetic" | "live" = "synthetic",
  instrumentId?: string
): RadarTabReport {
  const resolvedFeeds = feeds ?? DEFAULT_MEHY_FEEDS;
  const resolvedTape = tape ?? (instrumentId ? buildRadarSyntheticTape(instrumentId) : buildSyntheticTape());
  const universe = RADAR_UNIVERSE.find(item => item.instrumentId === resolvedTape.instrumentId)?.universe
    ?? (resolvedTape.instrumentId === "SYN-BTC" ? "verification" : "liquid_spot");
  const context = { ...DEFAULT_ASSESSMENT_CONTEXT, universe: universe === "meme_high_risk" ? "meme_high_risk" as const : DEFAULT_ASSESSMENT_CONTEXT.universe };
  const snapshot = snapshotTape(resolvedTape);
  const brain = runMehyBrain({ tape: resolvedTape, asOfUtc: snapshot.asOfUtc, feeds: resolvedFeeds, context });
  const latestAssessment = assessTape(resolvedTape, snapshot.asOfUtc, context, resolvedFeeds);
  const replay = replayTape(resolvedTape, { ...DEFAULT_REPLAY_CONFIG, context }, resolvedFeeds);
  return {
    tab: "Radar",
    contractVersion: "mehy.radar.v1",
    execution: "none",
    paperOnly: true,
    trading212: TRADING212_ADAPTER,
    equities: EQUITY_ADAPTER,
    tapeSource: resolvedTape.source,
    tape: snapshot,
    latestAssessment,
    brain,
    belt: runBelt([leadFactsFromTape(resolvedTape, universe)]),
    replay: {
      contractVersion: replay.contractVersion,
      metrics: replay.metrics,
      journalCount: replay.journal.length,
      lastJournal: replay.journal.at(-1) ?? null,
      journal: replay.journal.slice(-24).map(entry => ({
        id: entry.id,
        asOfUtc: entry.asOfUtc,
        action: entry.action,
        note: entry.note
      }))
    },
    instruments: [...RADAR_SCREEN_INSTRUMENTS],
    recentPrices: resolvedTape.events.filter(event => event.kind === "trade").slice(-32).map(event => event.price),
    feedMode,
    feeds: {
      fundamental: resolvedFeeds.fundamental.read(resolvedTape.instrumentId, snapshot.asOfUtc)
        ?? resolvedFeeds.fundamental.read("AAPL", snapshot.asOfUtc),
      macro: resolvedFeeds.macro.read(snapshot.asOfUtc),
      social: resolvedFeeds.social.read(resolvedTape.instrumentId, snapshot.asOfUtc),
      chain: resolvedFeeds.chain.read(resolvedTape.instrumentId, snapshot.asOfUtc)
    },
    orders: []
  };
}
