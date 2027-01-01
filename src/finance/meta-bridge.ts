import { runMehyBrain, type MehyBrainDecision } from "./brain.js";
import { readRadarTab } from "./radar-report.js";
import { buildSyntheticTape } from "./synthetic-tape.js";
import type { MehyPaperDecision } from "./paper-decision.js";

const FINANCE_REQUEST = /\b(mehy|radar|wall street|paper trad(?:e|ing)|nastro di mercato|portafoglio paper|investimento|azioni|crypto|bitcoin)\b/i;

export function isMehyFinanceRequest(message: string): boolean {
  return FINANCE_REQUEST.test(message);
}

export interface MehyFinanceBridgeResult {
  execution: "none";
  live: false;
  paperOnly: true;
  brain: MehyBrainDecision;
  paperDecision: MehyPaperDecision;
  summary: string;
}

/** Meta Brain entry for finance requests. Uses the synthetic tape. No live fetch, no live order. */
export function runMehyFinanceRequest(_message: string): MehyFinanceBridgeResult {
  const tape = buildSyntheticTape();
  const brain = runMehyBrain({ tape, asOfUtc: new Date(Date.parse(tape.events[tape.events.length - 1].timestampUtc) + 1).toISOString() });
  const radar = readRadarTab(tape);
  return {
    execution: "none",
    live: false,
    paperOnly: true,
    brain,
    paperDecision: brain.paperDecision,
    summary: [
      `Contratto ${brain.contractVersion}.`,
      `Azione ${brain.action}.`,
      `RISK ${brain.riskVeto ? "veto" : "clear"}.`,
      `Paper decision ${brain.paperDecision.execution}, live=${brain.paperDecision.live}.`,
      `Radar ${radar.contractVersion}.`,
      "Nessun ordine live."
    ].join(" ")
  };
}
