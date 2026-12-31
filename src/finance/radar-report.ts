import { assessTape, type MehyAssessment } from "./assessment.js";
import { runMehyBrain, type MehyBrainDecision } from "./brain.js";
import { leadFactsFromTape, runBelt } from "./belt.js";
import { snapshotTape, type TapeSnapshot } from "./market-tape.js";
import {
  EQUITY_ADAPTER,
  TRADING212_ADAPTER
} from "./public-radar.js";
import { replayTape, type JournalEntry, type ReplayMetrics, type ReplayResult } from "./replay.js";
import { buildSyntheticTape } from "./synthetic-tape.js";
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
  feeds: MehyFeeds = DEFAULT_MEHY_FEEDS,
  feedMode: "synthetic" | "live" = "synthetic"
): RadarTabReport {
  const resolvedTape = tape ?? buildSyntheticTape();
  const snapshot = snapshotTape(resolvedTape);
  const brain = runMehyBrain({ tape: resolvedTape, asOfUtc: snapshot.asOfUtc, feeds });
  const latestAssessment = assessTape(resolvedTape, snapshot.asOfUtc, undefined, feeds);
  const replay = replayTape(resolvedTape);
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
    belt: runBelt([leadFactsFromTape(resolvedTape, resolvedTape.instrumentId === "SYN-BTC" ? "verification" : "liquid_spot")]),
    replay: {
      contractVersion: replay.contractVersion,
      metrics: replay.metrics,
      journalCount: replay.journal.length,
      lastJournal: replay.journal.at(-1) ?? null,
      journal: replay.journal.slice(-12).map(entry => ({
        id: entry.id,
        asOfUtc: entry.asOfUtc,
        action: entry.action,
        note: entry.note
      }))
    },
    feedMode,
    feeds: {
      fundamental: feeds.fundamental.read(resolvedTape.instrumentId, snapshot.asOfUtc)
        ?? feeds.fundamental.read("AAPL", snapshot.asOfUtc),
      macro: feeds.macro.read(snapshot.asOfUtc),
      social: feeds.social.read(resolvedTape.instrumentId, snapshot.asOfUtc),
      chain: feeds.chain.read(resolvedTape.instrumentId, snapshot.asOfUtc)
    },
    orders: []
  };
}
