import { BRAIN_CONTRACT, runMehyBrain, type MehyBrainDecision } from "./brain.js";
import { decisionAfter } from "./clock.js";
import { selectExecutionAdapter, type ExecutionAdapter, type LiveExecutionGate } from "./execution.js";
import type { LiveRadarTapeResult } from "./live-radar-tape.js";
import { loadLiveRadarTape } from "./live-radar-tape.js";

export const REALTIME_INTERVAL_MS = 5_000;

export interface RealtimeDecisionRecord {
  recordedAtUtc: string;
  instrumentId: string;
  eventKey: string;
  modelVersion: typeof BRAIN_CONTRACT;
  snapshotTimestampUtc: string | null;
  action: MehyBrainDecision["action"];
  riskVeto: boolean;
  execution: "paper" | "none";
  liveOrder: null;
}

export interface RealtimeEngineOptions {
  instruments?: string[];
  intervalMs?: number;
  loadTape?: (instrumentId: string) => Promise<LiveRadarTapeResult>;
  adapter?: ExecutionAdapter;
  gate?: LiveExecutionGate;
  now?: () => string;
}

export interface RealtimeEngine {
  tick(): Promise<RealtimeDecisionRecord[]>;
  records(): readonly RealtimeDecisionRecord[];
}

function eventKey(instrumentId: string, tape: LiveRadarTapeResult): string | null {
  const last = tape.tape?.events.at(-1)?.timestampUtc;
  if (!last) return null;
  return `${instrumentId}|${last}`;
}

export function createRealtimeEngine(options: RealtimeEngineOptions = {}): RealtimeEngine {
  const instruments = options.instruments ?? ["BTC-USD"];
  const loadTape = options.loadTape ?? ((instrumentId: string) => loadLiveRadarTape(instrumentId));
  const adapter = options.adapter ?? selectExecutionAdapter(options.gate ?? {
    optIn: process.env.MEHY_LIVE_EXECUTION,
    apiKey: process.env.MEHY_BROKER_API_KEY,
    apiSecret: process.env.MEHY_BROKER_API_SECRET
  });
  const seen = new Set<string>();
  const records: RealtimeDecisionRecord[] = [];
  let inflight = false;

  return {
    records: () => records,
    async tick() {
      if (inflight) return [];
      inflight = true;
      const emitted: RealtimeDecisionRecord[] = [];
      try {
        for (const instrumentId of instruments) {
          const loaded = await loadTape(instrumentId);
          if (!loaded.tape || loaded.market.status !== "ready") continue;
          const key = eventKey(instrumentId, loaded);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          const asOfUtc = decisionAfter(loaded.tape.events.at(-1)?.timestampUtc ?? loaded.asOfUtc);
          const brain = runMehyBrain({ tape: loaded.tape, asOfUtc });
          const actionable = brain.action === "PAPER_LONG_CANDIDATE" || brain.action === "PAPER_EXIT_CANDIDATE";
          if (!actionable || brain.riskVeto && brain.action !== "PAPER_EXIT_CANDIDATE") continue;
          const result = await adapter.submit({ decision: brain.paperDecision, instrumentId });
          const record: RealtimeDecisionRecord = {
            recordedAtUtc: options.now?.() ?? new Date().toISOString(),
            instrumentId,
            eventKey: key,
            modelVersion: BRAIN_CONTRACT,
            snapshotTimestampUtc: loaded.market.observedAtUtc,
            action: brain.action,
            riskVeto: brain.riskVeto,
            execution: result.mode === "paper" && result.accepted ? "paper" : "none",
            liveOrder: null
          };
          records.push(record);
          emitted.push(record);
        }
      } finally {
        inflight = false;
      }
      return emitted;
    }
  };
}

export async function runRealtimeLoop(options: RealtimeEngineOptions & { cycles?: number } = {}): Promise<void> {
  const engine = createRealtimeEngine(options);
  const intervalMs = options.intervalMs ?? REALTIME_INTERVAL_MS;
  const cycles = options.cycles ?? Number.POSITIVE_INFINITY;
  for (let cycle = 0; cycle < cycles; cycle += 1) {
    const emitted = await engine.tick();
    for (const record of emitted) {
      process.stdout.write(`${JSON.stringify(record)}\n`);
    }
    if (cycle + 1 < cycles) await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
}
