import type { MehyBrainDecision } from "./brain.js";
import { lastQuote, quoteMid, snapshotTape, type MarketTape } from "./market-tape.js";
import { createPaperBook, executeMetaPaperOrder } from "./paper-ledger.js";
import type { MetaPaperOrder, PaperBook, SleeveAllocation } from "./types.js";

export const PAPER_DECISION_CONTRACT = "mehy.paper.decision.v1" as const;

export interface MehyPaperDecision {
  contractVersion: typeof PAPER_DECISION_CONTRACT;
  authority: "meta";
  mode: "paper";
  live: false;
  execution: "paper" | "none";
  decisionId: string;
  action: MehyBrainDecision["action"];
  ledgerOrder: MetaPaperOrder | null;
  liveOrder: null;
}

export function buildPaperDecision(brain: MehyBrainDecision, tape: MarketTape | null): MehyPaperDecision {
  const decisionId = `paper.${brain.journalId}`;
  const exitAllowed = brain.action === "PAPER_EXIT_CANDIDATE" && !brain.exitBlockedReason;
  if (!tape || (!exitAllowed && brain.riskVeto) || (brain.action !== "PAPER_LONG_CANDIDATE" && brain.action !== "PAPER_EXIT_CANDIDATE")) {
    return {
      contractVersion: PAPER_DECISION_CONTRACT,
      authority: "meta",
      mode: "paper",
      live: false,
      execution: "none",
      decisionId,
      action: brain.action,
      ledgerOrder: null,
      liveOrder: null
    };
  }

  const snapshot = snapshotTape(tape, brain.asOfUtc);
  const quote = snapshot.lastQuote ?? lastQuote(tape.events);
  if (!quote || !snapshot.mid) {
    return {
      contractVersion: PAPER_DECISION_CONTRACT,
      authority: "meta",
      mode: "paper",
      live: false,
      execution: "none",
      decisionId,
      action: brain.action,
      ledgerOrder: null,
      liveOrder: null
    };
  }

  const price = Number(brain.action === "PAPER_LONG_CANDIDATE" ? quote.ask : quote.bid);
  const notional = Number(brain.paperSizeUsd);
  const quantity = price > 0 ? notional / price : 0;
  if (!(quantity > 0) || !(price > 0)) {
    return {
      contractVersion: PAPER_DECISION_CONTRACT,
      authority: "meta",
      mode: "paper",
      live: false,
      execution: "none",
      decisionId,
      action: brain.action,
      ledgerOrder: null,
      liveOrder: null
    };
  }

  return {
    contractVersion: PAPER_DECISION_CONTRACT,
    authority: "meta",
    mode: "paper",
    live: false,
    execution: "paper",
    decisionId,
    action: brain.action,
    ledgerOrder: {
      authority: "meta",
      decisionId,
      sleeveId: "sleeve-crypto",
      symbol: tape.instrumentId.replace(/[^A-Z0-9._:/-]/gi, "").slice(0, 32).toUpperCase() || "SYN",
      side: brain.action === "PAPER_LONG_CANDIDATE" ? "buy" : "sell",
      quantity,
      referencePrice: price,
      feeBps: 10,
      timestamp: brain.asOfUtc
    },
    liveOrder: null
  };
}

export function createMehyPaperBook(initialCapital = 500): PaperBook {
  const allocations: SleeveAllocation[] = [
    { id: "sleeve-crypto", label: "Crypto paper", market: "crypto", weight: 1 }
  ];
  return createPaperBook(initialCapital, allocations, "USD");
}

/** Records a paper-only Meta decision. There is no live broker path. */
export function recordPaperDecision(book: PaperBook, decision: MehyPaperDecision): PaperBook {
  if (decision.live !== false || decision.liveOrder !== null || decision.mode !== "paper") {
    throw new Error("Live execution is impossible");
  }
  if (!decision.ledgerOrder) return book;
  if (decision.ledgerOrder.authority !== "meta") throw new Error("Only Meta Brain may authorize paper ledger records");
  return executeMetaPaperOrder(book, decision.ledgerOrder);
}

export function paperDecisionMid(tape: MarketTape, asOfUtc: string): string | null {
  const quote = snapshotTape(tape, asOfUtc).lastQuote;
  return quote ? quoteMid(quote) : null;
}
