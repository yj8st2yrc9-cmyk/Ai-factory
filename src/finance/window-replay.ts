import { DEFAULT_ASSESSMENT_CONTEXT, type MehyAssessment } from "./assessment.js";
import { RADAR_UNIVERSE } from "./public-radar.js";
import { replayTape, type ReplayMetrics, type ReplayResult } from "./replay.js";
import type { CompactWindowFixture } from "./tape-archive.js";

export interface InstrumentReplayReport {
  instrumentId: string;
  universe: "liquid_spot" | "meme_high_risk";
  tapeEvents: number;
  gaps: number;
  latestAction: MehyAssessment["action"] | null;
  latestMomentum: string | null;
  latestRiskReasons: string[];
  paperFills: number;
  metrics: ReplayMetrics | null;
  orders: [];
}

export interface WindowReplayReport {
  contractVersion: "mehy.replay.window.v1";
  execution: "none";
  paperOnly: true;
  startedAtUtc: string;
  endedAtUtc: string;
  disclaimer: string;
  instruments: InstrumentReplayReport[];
  orders: [];
}

export function replayRecordedWindow(fixture: CompactWindowFixture): WindowReplayReport {
  return {
    contractVersion: "mehy.replay.window.v1",
    execution: "none",
    paperOnly: true,
    startedAtUtc: fixture.startedAtUtc,
    endedAtUtc: fixture.endedAtUtc,
    disclaimer: "A short public window is a recorder and pipeline check. It is not evidence of trading edge.",
    instruments: fixture.instruments.map(item => {
      const universe = RADAR_UNIVERSE.find(row => row.instrumentId === item.instrumentId)?.universe ?? item.universe;
      if (!item.tape) {
        return {
          instrumentId: item.instrumentId,
          universe,
          tapeEvents: 0,
          gaps: item.gaps.length,
          latestAction: null,
          latestMomentum: null,
          latestRiskReasons: ["TAPE_ABSENT"],
          paperFills: 0,
          metrics: null,
          orders: []
        };
      }
      const replay: ReplayResult = replayTape(item.tape, {
        startingCashUsd: "500.00",
        feeBps: "10",
        context: {
          ...DEFAULT_ASSESSMENT_CONTEXT,
          universe: universe === "meme_high_risk" ? "meme_high_risk" : "liquid_spot"
        }
      });
      const latest = replay.assessments.at(-1) ?? null;
      return {
        instrumentId: item.instrumentId,
        universe,
        tapeEvents: item.tape.events.length,
        gaps: item.gaps.length,
        latestAction: latest?.action ?? null,
        latestMomentum: latest?.signal.momentum ?? null,
        latestRiskReasons: latest?.risk.reasons ?? [],
        paperFills: replay.journal.filter(entry => entry.paperFill).length,
        metrics: replay.metrics,
        orders: []
      };
    }),
    orders: []
  };
}
