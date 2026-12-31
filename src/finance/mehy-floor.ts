import { assessTape, type MehyAssessment } from "./assessment.js";
import { runMehyBrain, type MehyBrainDecision } from "./brain.js";
import type { MarketTape } from "./market-tape.js";
import type { MetaPaperOrder } from "./types.js";

export const MEHY_SPECIALISTS = [
  "CHIEF",
  "SCOUT",
  "RISK",
  "WHALE",
  "SHILL",
  "SIGNAL",
  "SNIPER",
  "RUG",
  "EXIT",
  "JOURNAL"
] as const;

export type MehySpecialist = (typeof MEHY_SPECIALISTS)[number];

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

/**
 * The listed repositories are not installed and receive no credentials.
 * A truncated URL is left unresolved instead of being guessed.
 * Anything that can place an order is blocked, not adapted.
 */
export const TOOL_CANDIDATES: readonly ToolCandidate[] = [
  {
    specialist: "CHIEF",
    prefix: "github.com/xai-org/grok-b",
    repository: "xai-org/grok-build",
    admission: "reference_only",
    reason: "Coding harness. It does not coordinate a trading floor and is not called.",
    grants: []
  },
  {
    specialist: "SCOUT",
    prefix: "github.com/xai-org/grok-p",
    repository: "xai-org/grok-prompts",
    admission: "reference_only",
    reason: "Prompt archive. It does not detect liquidity pools and is not called.",
    grants: []
  },
  {
    specialist: "RISK",
    prefix: "github.com/xai-org/xai-co",
    repository: null,
    admission: "unresolved",
    reason: "The prefix does not identify one repository. The veto stays in this module.",
    grants: []
  },
  {
    specialist: "WHALE",
    prefix: "github.com/xai-org/xai-sd",
    repository: null,
    admission: "unresolved",
    reason: "Unresolved prefix. Wallet identity and funding-cluster inference are not implemented.",
    grants: []
  },
  {
    specialist: "SHILL",
    prefix: "github.com/Corki0x/grok-t",
    repository: null,
    admission: "unresolved",
    reason: "Unresolved prefix. No social campaign is scraped or targeted.",
    grants: []
  },
  {
    specialist: "SIGNAL",
    prefix: "github.com/roan-maverick/",
    repository: "roan-maverick/Grok-Bot-Trader",
    admission: "blocked_execution",
    reason: "Multi-agent trading system. Not installed and not allowed to emit orders.",
    grants: []
  },
  {
    specialist: "SNIPER",
    prefix: "github.com/iiiichigo0/awe",
    repository: "iiiichigo0/awesome-grok-trading",
    admission: "blocked_execution",
    reason: "Autonomous trading bots. Not installed. SNIPER abstains.",
    grants: []
  },
  {
    specialist: "RUG",
    prefix: "github.com/icecoldsteve/a",
    repository: null,
    admission: "unresolved",
    reason: "Unresolved prefix. Digital-asset operations stay idle.",
    grants: []
  },
  {
    specialist: "EXIT",
    prefix: "github.com/m4ll0k/hypergr",
    repository: null,
    admission: "unresolved",
    reason: "Unresolved prefix. Exit accounting stays inside the paper ledger.",
    grants: []
  },
  {
    specialist: "JOURNAL",
    prefix: "github.com/51bodila/aweso",
    repository: "51bodila/awesome-grokbot-trading",
    admission: "reference_only",
    reason: "Paper-trading course. Not installed and not scheduled.",
    grants: []
  }
];

export interface FloorInput {
  symbol: string;
  tapePresent: boolean;
  costBreakdownPresent: boolean;
  requestedExecution: boolean;
  tape?: MarketTape | null;
  asOfUtc?: string;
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
  brain: MehyBrainDecision | null;
}

export function runMehyFloor(input: FloorInput = {
  symbol: "NVDA",
  tapePresent: false,
  costBreakdownPresent: false,
  requestedExecution: false
}): MehyFloorResult {
  const tape = input.tape ?? null;
  const tapePresent = Boolean(tape) || input.tapePresent;
  const asOfUtc = input.asOfUtc ?? tape?.events.at(-1)?.timestampUtc ?? "2026-12-31T00:00:00.000Z";
  const assessment = tape ? assessTape(tape, asOfUtc) : null;
  const brain = tape ? runMehyBrain({ tape, asOfUtc }) : null;

  const vetoReasons: string[] = [];
  if (!tapePresent) vetoReasons.push("TAPE_ABSENT");
  if (tape && assessment && !assessment.tape.hasTimestamps) vetoReasons.push("TIMESTAMP_ASSENTE");
  if (tape && assessment && !assessment.tape.hasDepth) vetoReasons.push("PROFONDITA_ASSENTE");
  if (!input.costBreakdownPresent) vetoReasons.push("COSTS_ABSENT");
  if (input.requestedExecution) vetoReasons.push("EXECUTION_REQUESTED");
  vetoReasons.push("NO_LIVE_ORDERS");

  const notes: SpecialistNote[] = [
    {
      specialist: "SCOUT",
      status: assessment?.tape.hasTimestamps && assessment.tape.hasDepth ? "valid" : "review_required",
      statement: assessment?.tape.hasTimestamps && assessment.tape.hasDepth
        ? `Tape ${assessment.instrumentId} carries timestamps and depth ${assessment.tape.executableDepthUsd} USD. This floor still does not treat one venue as the market.`
        : tapePresent
          ? "A tape was declared. This floor still does not treat one venue as the market."
          : "NVDA tape is absent. No pool and no quote was invented."
    },
    {
      specialist: "SIGNAL",
      status: "review_required",
      statement: assessment?.signal.momentum
        ? `Receipt only: momentum ${FROZEN_NVDA_RECEIPT.momentumUsd}, passive ${FROZEN_NVDA_RECEIPT.passiveUsd}, cash ${FROZEN_NVDA_RECEIPT.cashUsd}. Tape ${assessment.experimentId} reading ${assessment.signal.momentum}. Not a validation.`
        : `Receipt only: momentum ${FROZEN_NVDA_RECEIPT.momentumUsd}, passive ${FROZEN_NVDA_RECEIPT.passiveUsd}, cash ${FROZEN_NVDA_RECEIPT.cashUsd}. Not a validation.`
    },
    {
      specialist: "WHALE",
      status: "unavailable",
      statement: "No identity and no unobserved position is inferred."
    },
    {
      specialist: "SHILL",
      status: "unavailable",
      statement: "No news corpus and no account-level campaign target."
    },
    {
      specialist: "RUG",
      status: "unavailable",
      statement: "Digital-asset monitoring is idle in this release."
    },
    {
      specialist: "EXIT",
      status: "valid",
      statement: "Realized and unrealized stay separate. No close order is sent."
    },
    {
      specialist: "RISK",
      status: "valid",
      statement: `Veto active: ${vetoReasons.join(", ")}. Thresholds are not relaxed.`
    },
    {
      specialist: "SNIPER",
      status: "review_required",
      statement: "Abstain. A cleared check list still does not create an order from this floor."
    },
    {
      specialist: "CHIEF",
      status: "review_required",
      statement: "RISK veto stands. CHIEF cannot clear it or authorize a Meta paper order."
    },
    {
      specialist: "JOURNAL",
      status: "valid",
      statement: "Negative receipt, abstention and blocked tools are retained."
    }
  ];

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

/** Compile-time guard: the floor result cannot be passed to the paper ledger. */
export function asMetaPaperOrder(result: MehyFloorResult): MetaPaperOrder | null {
  return result.metaOrder;
}
