import { assessTape, type MehyAssessment } from "./assessment.js";
import { runMehyBrain, type MehyBrainDecision } from "./brain.js";
import type { MehyFeeds } from "./feeds.js";
import type { MarketTape } from "./market-tape.js";
import { decisionAfter } from "./clock.js";
import { MEHY_SPECIALISTS, type MehySpecialist } from "./specialists.js";
import type { MetaPaperOrder } from "./types.js";

export { MEHY_SPECIALISTS, type MehySpecialist };

/** Transcribed CP195 receipt. This module does not recompute it. */
export const FROZEN_NVDA_RECEIPT = {
  receiptId: "replay.nvda.dec-28-31.unspecified-year",
  symbol: "NVDA",
  windowYear: null,
  momentumUsd: "-1.12",
  confirmationUsd: "-1.17",
  passiveUsd: "-1.68",
  cashUsd: "0.00",
  costsUsd: null,
  recomputed: false
} as const;

export type ToolAdmission = "reference_only" | "unresolved" | "blocked_execution";

export interface ToolCandidate {
  specialist: MehySpecialist;
  prefix: string;
  repository: string | null;
  admission: ToolAdmission;
  reason: string;
  grants: [];
}

export const TOOL_CANDIDATES: readonly ToolCandidate[] = [
  { specialist: "SCOUT", prefix: "github.com/xai-org/grok-p", repository: "xai-org/grok-prompts", admission: "reference_only", reason: "Prompt archive. It does not detect liquidity pools and is not called.", grants: [] },
  { specialist: "FUNDAMENTAL", prefix: "finance/fundamental-feed", repository: null, admission: "unresolved", reason: "Filing feed adapter is defined and remains unavailable.", grants: [] },
  { specialist: "MACRO", prefix: "finance/macro-feed", repository: null, admission: "unresolved", reason: "Macro feed adapter is defined and remains unavailable.", grants: [] },
  { specialist: "SHILL", prefix: "github.com/Corki0x/grok-t", repository: null, admission: "unresolved", reason: "Unresolved prefix. No social campaign is scraped or targeted.", grants: [] },
  { specialist: "WHALE", prefix: "github.com/xai-org/xai-sd", repository: null, admission: "unresolved", reason: "Unresolved prefix. Wallet identity and funding-cluster inference are not implemented.", grants: [] },
  { specialist: "RUG", prefix: "github.com/icecoldsteve/a", repository: null, admission: "unresolved", reason: "Unresolved prefix. Digital-asset operations stay idle.", grants: [] },
  { specialist: "CHIEF", prefix: "github.com/xai-org/grok-b", repository: "xai-org/grok-build", admission: "reference_only", reason: "Coding harness. It does not coordinate a trading floor and is not called.", grants: [] },
  { specialist: "SIGNAL", prefix: "github.com/roan-maverick/", repository: "roan-maverick/Grok-Bot-Trader", admission: "blocked_execution", reason: "Multi-agent trading system. Not installed and not allowed to emit orders.", grants: [] },
  { specialist: "SNIPER", prefix: "github.com/iiiichigo0/awe", repository: "iiiichigo0/awesome-grok-trading", admission: "blocked_execution", reason: "Autonomous trading bots. Not installed. SNIPER abstains.", grants: [] },
  { specialist: "EXIT", prefix: "github.com/m4ll0k/hypergr", repository: null, admission: "unresolved", reason: "Unresolved prefix. Exit accounting stays inside the paper ledger.", grants: [] },
  { specialist: "RISK", prefix: "github.com/xai-org/xai-co", repository: null, admission: "unresolved", reason: "The prefix does not identify one repository. The veto stays in this module.", grants: [] },
  { specialist: "SKEPTIC", prefix: "github.com/maxdeg0/opus-5.6", repository: "maxdeg0/opus-5.6", admission: "reference_only", reason: "Luck-bar review. Read-only. Does not promote a live strategy.", grants: [] },
  { specialist: "JOURNAL", prefix: "github.com/51bodila/aweso", repository: "51bodila/awesome-grokbot-trading", admission: "reference_only", reason: "Paper-trading course. Not installed and not scheduled.", grants: [] }
];

export interface FloorInput {
  symbol: string;
  tapePresent: boolean;
  costBreakdownPresent: boolean;
  requestedExecution: boolean;
  tape?: MarketTape | null;
  asOfUtc?: string;
  feeds?: MehyFeeds;
}

export interface SpecialistNote {
  specialist: MehySpecialist;
  status: "valid" | "review_required" | "unavailable";
  statement: string;
}

export interface MehyFloorResult {
  contractVersion: "mehy.floor.v1";
  execution: "none";
  veto: true;
  chiefOverride: false;
  sniper: "abstain";
  metaOrder: null;
  notes: SpecialistNote[];
  receipt: typeof FROZEN_NVDA_RECEIPT;
  assessment: MehyAssessment | null;
  brain: MehyBrainDecision;
}

export function runMehyFloor(input: FloorInput = {
  symbol: "NVDA",
  tapePresent: false,
  costBreakdownPresent: false,
  requestedExecution: false
}): MehyFloorResult {
  const tape = input.tape ?? null;
  const lastEventUtc = tape?.events.at(-1)?.timestampUtc;
  const asOfUtc = input.asOfUtc ?? (lastEventUtc ? decisionAfter(lastEventUtc) : "2026-12-31T00:00:00.000Z");
  const brain = runMehyBrain({
    tape,
    asOfUtc,
    feeds: input.feeds,
    requestedLiveExecution: input.requestedExecution
  });
  const assessment = assessTape(tape, asOfUtc, undefined, input.feeds);

  const notes: SpecialistNote[] = brain.opinions.map(item => ({
    specialist: item.specialist,
    status: item.status,
    statement: item.specialist === "RISK" && !input.costBreakdownPresent
      ? `${item.statement} COSTS_ABSENT.`
      : item.statement
  }));

  return {
    contractVersion: "mehy.floor.v1",
    execution: "none",
    veto: true,
    chiefOverride: false,
    sniper: "abstain",
    metaOrder: null,
    notes,
    receipt: FROZEN_NVDA_RECEIPT,
    assessment,
    brain
  };
}

/** Live path stays impossible. Paper ledger uses brain.paperDecision instead. */
export function asMetaPaperOrder(result: MehyFloorResult): MetaPaperOrder | null {
  return result.metaOrder;
}
