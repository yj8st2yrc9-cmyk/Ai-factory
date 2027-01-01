import { runMehyBrain, type MehyBrainDecision } from "./brain.js";
import { DEFAULT_MEHY_FEEDS, type MehyFeeds } from "./feeds.js";
import { parseFinanceInstrument } from "./instrument-request.js";
import { loadLiveMehyFeeds } from "./live-feeds.js";
import { LIVE_RADAR_SOURCE_IT, loadLiveRadarTape, type LiveRadarTapeResult } from "./live-radar-tape.js";
import { loadLiveRiskContext } from "./live-risk-feeds.js";
import { readRadarTab } from "./radar-report.js";
import { buildRadarSyntheticTape, buildSyntheticTape } from "./synthetic-tape.js";
import type { MehyPaperDecision } from "./paper-decision.js";

const FINANCE_REQUEST = /\b(mehy|radar|wall street|paper trad(?:e|ing)|nastro di mercato|portafoglio paper|investimento|azioni|crypto|bitcoin|ethereum|solana|dogecoin)\b/i;

export function isMehyFinanceRequest(message: string): boolean {
  return FINANCE_REQUEST.test(message);
}

export interface MehyFinanceBridgeResult {
  execution: "none";
  live: false;
  paperOnly: true;
  instrumentId: string;
  dataSource: string;
  dataTimestampUtc: string | null;
  blocked: boolean;
  brain: MehyBrainDecision;
  paperDecision: MehyPaperDecision;
  summary: string;
}

export interface MehyFinanceRequestOptions {
  liveFeeds?: boolean;
  loadLiveTape?: (instrumentId: string) => Promise<LiveRadarTapeResult>;
  loadFeeds?: () => Promise<MehyFeeds>;
}

function italianAction(action: string): string {
  if (action === "PAPER_LONG_CANDIDATE") return "candidato long paper";
  if (action === "PAPER_EXIT_CANDIDATE") return "uscita paper";
  if (action === "HOLD") return "attesa";
  return "nessun trade";
}

function summaryOf(input: {
  instrumentId: string;
  source: string;
  timestampUtc: string | null;
  blocked: boolean;
  blockReason: string | null;
  brain: MehyBrainDecision;
}): string {
  const decision = input.blocked
    ? `Decisione bloccata: ${input.blockReason ?? "dato di mercato non disponibile"}.`
    : `Decisione ${italianAction(input.brain.action)}. Motivi: CHIEF ${input.brain.chiefProposal}, SIGNAL ${input.brain.signal.momentum ?? "non disponibile"}.`;
  return [
    `Strumento ${input.instrumentId}.`,
    `Fonte: ${input.source}.`,
    `Timestamp dato: ${input.timestampUtc ?? "non disponibile"}.`,
    decision,
    `RISK ${input.brain.riskVeto ? "veto" : "clear"}: ${input.brain.riskReasons.join(", ")}.`,
    input.brain.revisions?.length
      ? `Revisioni: ${input.brain.revisions.map(item => item.specialist).join(", ")}.`
      : "Revisioni: nessuna.",
    input.brain.activeLessons?.length
      ? `Lezioni attive: ${input.brain.activeLessons.map(item => `${item.domain} ×${item.count}, ha battuto il mercato`).join(", ")}.`
      : "Lezioni attive: non disponibile.",
    input.brain.dissent?.length ? `Dissenso: ${input.brain.dissent.length} pareri contrari.` : "Dissenso: nessuno.",
    input.brain.institutional?.status === "ready"
      ? `Istituzionali 13F: ${input.brain.institutional.moves.map(move => `${move.filer} ${move.change}`).join(", ") || "nessun movimento"}. ${input.brain.institutional.freshness}. ${input.brain.institutional.lagLabel}.`
      : "Istituzionali 13F: non disponibile.",
    input.brain.regime && input.brain.regime !== "neutral" ? `Regime: ${input.brain.regime}.` : "Regime: non disponibile.",
    "Nessun ordine live."
  ].join(" ");
}

function blockedResult(instrumentId: string, source: string, reason: string, asOfUtc: string): MehyFinanceBridgeResult {
  const brain = runMehyBrain({ tape: null, asOfUtc, feeds: DEFAULT_MEHY_FEEDS });
  return {
    execution: "none",
    live: false,
    paperOnly: true,
    instrumentId,
    dataSource: source,
    dataTimestampUtc: null,
    blocked: true,
    brain,
    paperDecision: brain.paperDecision,
    summary: summaryOf({
      instrumentId,
      source,
      timestampUtc: null,
      blocked: true,
      blockReason: reason,
      brain
    })
  };
}

/** Meta Brain entry for finance requests. Live mode uses the same public Kraken path as the Radar. */
export async function runMehyFinanceRequest(
  message: string,
  options: MehyFinanceRequestOptions = {}
): Promise<MehyFinanceBridgeResult> {
  const liveFeeds = options.liveFeeds ?? process.env.MEHY_LIVE_FEEDS === "true";
  const fallback = liveFeeds ? "BTC-USD" : "SYN-BTC";
  const parsed = parseFinanceInstrument(message, fallback);
  const asOfUtc = new Date().toISOString();

  if (parsed.status === "unsupported") {
    return blockedResult(parsed.requested, liveFeeds ? LIVE_RADAR_SOURCE_IT : "nastro sintetico paper", `Strumento non supportato: ${parsed.requested}`, asOfUtc);
  }
  if (parsed.status === "ambiguous") {
    return blockedResult(parsed.requested.join(", "), liveFeeds ? LIVE_RADAR_SOURCE_IT : "nastro sintetico paper", `Richiesta ambigua: ${parsed.requested.join(", ")}`, asOfUtc);
  }

  const instrumentId = parsed.instrumentId;

  if (!liveFeeds) {
    const tape = instrumentId === "SYN-BTC" ? buildSyntheticTape() : buildRadarSyntheticTape(instrumentId);
    const radar = readRadarTab(tape, DEFAULT_MEHY_FEEDS, "synthetic", instrumentId);
    const timestampUtc = radar.market.observedAtUtc;
    return {
      execution: "none",
      live: false,
      paperOnly: true,
      instrumentId: tape.instrumentId,
      dataSource: "nastro sintetico paper",
      dataTimestampUtc: timestampUtc,
      blocked: false,
      brain: radar.brain,
      paperDecision: radar.brain.paperDecision,
      summary: summaryOf({
        instrumentId: tape.instrumentId,
        source: "nastro sintetico paper",
        timestampUtc,
        blocked: false,
        blockReason: null,
        brain: radar.brain
      })
    };
  }

  const [feeds, liveTape] = await Promise.all([
    (options.loadFeeds ?? loadLiveMehyFeeds)(),
    (options.loadLiveTape ?? loadLiveRadarTape)(instrumentId)
  ]);
  if (!liveTape.tape || liveTape.market.status !== "ready") {
    const reason = liveTape.market.reason
      ?? (liveTape.market.status === "stale" ? "Il nastro di mercato è stantio" : "Dato di mercato non disponibile");
    return blockedResult(instrumentId, liveTape.market.source || LIVE_RADAR_SOURCE_IT, reason, liveTape.asOfUtc);
  }

  const riskContext = options.loadLiveTape
    ? null
    : await loadLiveRiskContext(instrumentId, liveTape.asOfUtc);
  const radar = readRadarTab(liveTape.tape, feeds, "live", instrumentId, {
    asOfUtc: liveTape.asOfUtc,
    market: liveTape.market,
    leverage: riskContext?.leverage ?? null,
    correlation: riskContext?.correlation ?? null
  });
  return {
    execution: "none",
    live: false,
    paperOnly: true,
    instrumentId,
    dataSource: liveTape.market.source,
    dataTimestampUtc: liveTape.market.observedAtUtc,
    blocked: false,
    brain: radar.brain,
    paperDecision: radar.brain.paperDecision,
    summary: summaryOf({
      instrumentId,
      source: liveTape.market.source,
      timestampUtc: liveTape.market.observedAtUtc,
      blocked: false,
      blockReason: null,
      brain: radar.brain
    })
  };
}
