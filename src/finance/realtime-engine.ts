import { BRAIN_CONTRACT, runMehyBrain, type MehyBrainDecision } from "./brain.js";
import { decisionAfter } from "./clock.js";
import { selectExecutionAdapter, type ExecutionAdapter, type LiveExecutionGate } from "./execution.js";
import type { LiveRadarTapeResult } from "./live-radar-tape.js";
import { loadLiveRadarTape } from "./live-radar-tape.js";
import { compareDecimal, multiplyDecimal } from "./decimal.js";
import {
  appendShadowRecord,
  loadShadowLog,
  resolveShadowLogPath,
  SHADOW_LOG_CONTRACT,
  type ShadowLogRecord
} from "./shadow-log.js";
import {
  applyShadowFill,
  createShadowPaperBook,
  markShadowBook,
  restoreShadowBooks,
  simulateShadowFill,
  snapshotMid,
  type ShadowPaperBook
} from "./shadow-paper.js";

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
  persistLog?: boolean;
  logPath?: string;
}

export interface RealtimeEngine {
  tick(): Promise<RealtimeDecisionRecord[]>;
  records(): readonly RealtimeDecisionRecord[];
  shadowRecords(): readonly ShadowLogRecord[];
}

function eventKey(instrumentId: string, tape: LiveRadarTapeResult): string | null {
  const last = tape.tape?.events.at(-1)?.timestampUtc;
  if (!last) return null;
  return `${instrumentId}|${last}`;
}

function reasonsOf(brain: MehyBrainDecision): string[] {
  const reasons = [...brain.riskReasons];
  if (brain.exitBlockedReason) reasons.push(brain.exitBlockedReason);
  if (brain.dissent.length) reasons.push(...brain.dissent);
  return reasons.length ? reasons : [brain.action];
}

export function createRealtimeEngine(options: RealtimeEngineOptions = {}): RealtimeEngine {
  const instruments = options.instruments ?? ["BTC-USD"];
  const loadTape = options.loadTape ?? ((instrumentId: string) => loadLiveRadarTape(instrumentId));
  const adapter = options.adapter ?? selectExecutionAdapter(options.gate ?? {
    optIn: process.env.MEHY_LIVE_EXECUTION,
    apiKey: process.env.MEHY_BROKER_API_KEY,
    apiSecret: process.env.MEHY_BROKER_API_SECRET
  });
  const persistLog = options.persistLog === true;
  const logPath = persistLog ? resolveShadowLogPath(options.logPath) : null;
  const restored = logPath ? restoreShadowBooks(loadShadowLog(logPath)) : { books: new Map<string, ShadowPaperBook>(), seen: new Set<string>() };
  const seen = restored.seen;
  const books = restored.books;
  const records: RealtimeDecisionRecord[] = [];
  const shadowRecords: ShadowLogRecord[] = logPath ? loadShadowLog(logPath) : [];
  let lastBtcPrice: string | null = [...shadowRecords].reverse().find(record => record.btcPrice)?.btcPrice ?? null;
  let inflight = false;

  return {
    records: () => records,
    shadowRecords: () => shadowRecords,
    async tick() {
      if (inflight) return [];
      inflight = true;
      const emitted: RealtimeDecisionRecord[] = [];
      try {
        if (!instruments.includes("BTC-USD")) {
          const btc = await loadTape("BTC-USD");
          if (btc.tape && btc.market.status === "ready") {
            lastBtcPrice = snapshotMid(btc.tape, btc.tape.events.at(-1)?.timestampUtc ?? btc.asOfUtc) ?? lastBtcPrice;
          }
        }
        for (const instrumentId of instruments) {
          const loaded = await loadTape(instrumentId);
          if (!loaded.tape || loaded.market.status !== "ready") continue;
          const key = eventKey(instrumentId, loaded);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          const asOfUtc = decisionAfter(loaded.tape.events.at(-1)?.timestampUtc ?? loaded.asOfUtc);
          const book = books.get(instrumentId) ?? createShadowPaperBook();
          const snapshotPrice = snapshotMid(loaded.tape, loaded.tape.events.at(-1)?.timestampUtc ?? asOfUtc);
          if (instrumentId === "BTC-USD" && snapshotPrice) lastBtcPrice = snapshotPrice;
          const brain = runMehyBrain({
            tape: loaded.tape,
            asOfUtc,
            context: {
              inPaperPosition: compareDecimal(book.positionSize, "0") > 0,
              paperAccountUsd: book.cashUsd,
              paperDrawdown: book.maxDrawdown,
              paperEntryPrice: book.entryPrice,
              paperPeakPrice: book.peakPrice,
              paperStopPrice: book.stopPrice
            }
          });
          const actionable = brain.action === "PAPER_LONG_CANDIDATE" || brain.action === "PAPER_EXIT_CANDIDATE";
          const blocked = brain.riskVeto && brain.action !== "PAPER_EXIT_CANDIDATE";
          let fill = null as ShadowLogRecord["fill"];
          let nextBook = book;
          let execution: "paper" | "none" = "none";
          if (actionable && !blocked) {
            const result = await adapter.submit({ decision: brain.paperDecision, instrumentId });
            if (result.mode === "paper" && result.accepted && brain.paperDecision.ledgerOrder) {
              const side = brain.paperDecision.ledgerOrder.side;
              const notional = side === "buy"
                ? brain.paperSizeUsd
                : (snapshotPrice ? multiplyDecimal(book.positionSize, snapshotPrice, 8) : "0");
              if (compareDecimal(notional, "0") > 0) {
                fill = simulateShadowFill(loaded.tape, asOfUtc, side, notional);
                if (fill) {
                  nextBook = applyShadowFill(book, fill, brain.positionStopPrice);
                  execution = "paper";
                }
              }
            }
          }
          nextBook = markShadowBook(nextBook, snapshotPrice);
          books.set(instrumentId, nextBook);
          const recordedAtUtc = options.now?.() ?? new Date().toISOString();
          const shadow: ShadowLogRecord = {
            contractVersion: SHADOW_LOG_CONTRACT,
            recordedAtUtc,
            instrumentId,
            eventKey: key,
            modelVersion: BRAIN_CONTRACT,
            snapshotTimestampUtc: loaded.market.observedAtUtc,
            snapshotPrice,
            btcPrice: lastBtcPrice,
            action: brain.action,
            decisionId: brain.paperDecision.decisionId,
            reasons: reasonsOf(brain),
            risk: {
              veto: brain.riskVeto,
              reasons: brain.riskReasons,
              brake: brain.riskBrake,
              paperSizeUsd: brain.paperSizeUsd
            },
            fill,
            stopPrice: brain.positionStopPrice,
            execution,
            liveOrder: null,
            paperOnly: true
          };
          shadowRecords.push(shadow);
          if (logPath) appendShadowRecord(logPath, shadow);
          if (!actionable || blocked) continue;
          const record: RealtimeDecisionRecord = {
            recordedAtUtc,
            instrumentId,
            eventKey: key,
            modelVersion: BRAIN_CONTRACT,
            snapshotTimestampUtc: loaded.market.observedAtUtc,
            action: brain.action,
            riskVeto: brain.riskVeto,
            execution,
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
