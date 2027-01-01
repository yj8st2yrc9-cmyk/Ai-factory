export const JOURNAL_CONTRACT = "mehy.journal.v1" as const;

export interface MehyJournalRecord {
  contractVersion: typeof JOURNAL_CONTRACT;
  id: string;
  asOfUtc: string;
  source: "brain" | "assessment" | "replay";
  instrumentId: string;
  action: string;
  lines: string[];
  paperFillNote: string | null;
  lesson: JournalLesson | null;
}

export interface JournalLesson {
  trade: string;
  expectedFill: string | null;
  actualFill: string | null;
  expectedSlippage: string | null;
  actualSlippage: string | null;
  worstPointR: string | null;
  context: string;
  ruleFollowed: boolean;
  lesson: string;
  excessVsFlat: string | null;
  excessVsHold: string | null;
  benchmark: "beat" | "market" | "non disponibile";
}

export function createJournalRecord(input: {
  id: string;
  asOfUtc: string;
  source: MehyJournalRecord["source"];
  instrumentId: string;
  action: string;
  lines: string[];
  paperFillNote?: string | null;
  lesson?: JournalLesson | null;
}): MehyJournalRecord {
  return {
    contractVersion: JOURNAL_CONTRACT,
    id: input.id,
    asOfUtc: input.asOfUtc,
    source: input.source,
    instrumentId: input.instrumentId,
    action: input.action,
    lines: [...input.lines],
    paperFillNote: input.paperFillNote ?? null,
    lesson: input.lesson ?? null
  };
}
