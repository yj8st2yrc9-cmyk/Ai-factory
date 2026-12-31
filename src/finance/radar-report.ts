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
import { DEFAULT_MEHY_FEEDS, type MehyFeeds } from "./feeds.js";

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
  };
  orders: [];
}

/**
 * Payload the Radar tab reads. Uses the recorded-style synthetic tape so the
 * report stays deterministic and does not need a wallet, broker or API key.
 */
export function readRadarTab(tape = buildSyntheticTape(), feeds: MehyFeeds = DEFAULT_MEHY_FEEDS): RadarTabReport {
  const snapshot = snapshotTape(tape);
  const brain = runMehyBrain({ tape, asOfUtc: snapshot.asOfUtc, feeds });
  const latestAssessment = assessTape(tape, snapshot.asOfUtc, undefined, feeds);
  const replay = replayTape(tape);
  return {
    tab: "Radar",
    contractVersion: "mehy.radar.v1",
    execution: "none",
    paperOnly: true,
    trading212: TRADING212_ADAPTER,
    equities: EQUITY_ADAPTER,
    tapeSource: tape.source,
    tape: snapshot,
    latestAssessment,
    brain,
    belt: runBelt([leadFactsFromTape(tape, tape.instrumentId === "SYN-BTC" ? "verification" : "liquid_spot")]),
    replay: {
      contractVersion: replay.contractVersion,
      metrics: replay.metrics,
      journalCount: replay.journal.length,
      lastJournal: replay.journal.at(-1) ?? null
    },
    orders: []
  };
}
