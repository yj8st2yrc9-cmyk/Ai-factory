import type { AssessmentSpecialist } from "./assessment.js";
import type { SpecialistOpinion } from "./brain.js";
import type { ActiveLesson } from "./lessons.js";

export type ReviewFinding = "agrees" | "flags_missing_evidence" | "adds_context";

export interface FinancePeerReview {
  id: string;
  reviewer: AssessmentSpecialist;
  target: AssessmentSpecialist;
  targetId: string;
  finding: ReviewFinding;
  reason: string;
}

export interface SpecialistRevision {
  specialist: AssessmentSpecialist;
  fromStance: SpecialistOpinion["stance"];
  toStance: SpecialistOpinion["stance"];
  reviewIds: string[];
  lessonKeys: string[];
  statement: string;
}

const REVIEW_TARGETS: Partial<Record<AssessmentSpecialist, AssessmentSpecialist[]>> = {
  SCOUT: ["SNIPER", "RUG"],
  FUNDAMENTAL: ["SIGNAL"],
  MACRO: ["SIGNAL"],
  SHILL: ["RUG"],
  WHALE: ["SIGNAL"],
  RUG: ["SNIPER", "SCOUT"],
  CHIEF: ["SIGNAL", "RUG", "SCOUT"],
  SIGNAL: ["WHALE", "EXIT"],
  SNIPER: ["SCOUT", "RUG"],
  EXIT: ["SIGNAL", "SNIPER"],
  RISK: ["SNIPER", "RUG"],
  SKEPTIC: ["SIGNAL"]
};

export function sealedId(specialist: AssessmentSpecialist): string {
  return `sealed.${specialist}`;
}

const REQUIRED_FACTS: Partial<Record<AssessmentSpecialist, string[]>> = {
  SCOUT: ["spread", "executableDepthUsd"],
  SIGNAL: ["momentum"],
  SNIPER: ["ready"],
  RUG: ["bookImbalance"],
  EXIT: ["exitNow"]
};

function missingEvidence(target: SpecialistOpinion): boolean {
  if (target.stance !== "support") return false;
  const required = REQUIRED_FACTS[target.specialist] ?? [];
  return required.some(key => target.facts[key] == null);
}

/** Structured reviews of sealed assessments. Self-review and unknown targets are dropped. */
export function reviewSealedAssessments(sealed: readonly SpecialistOpinion[]): FinancePeerReview[] {
  const byName = new Map(sealed.map(item => [item.specialist, item]));
  const allowed = new Set(sealed.map(item => sealedId(item.specialist)));
  const reviews: FinancePeerReview[] = [];
  for (const reviewer of sealed) {
    const targets = REVIEW_TARGETS[reviewer.specialist] ?? [];
    for (const targetName of targets) {
      if (targetName === reviewer.specialist) continue;
      const target = byName.get(targetName);
      const targetId = sealedId(targetName);
      if (!target || !allowed.has(targetId)) continue;
      let finding: ReviewFinding = "agrees";
      let reason = `${reviewer.specialist} concorda con ${targetName}.`;
      if (missingEvidence(target) || (target.stance === "support" && reviewer.stance === "oppose")) {
        finding = target.stance === "support" && reviewer.status !== "unavailable" && reviewer.stance === "oppose"
          ? "adds_context"
          : "flags_missing_evidence";
        reason = finding === "adds_context"
          ? `${reviewer.specialist} aggiunge contesto contrario a ${targetName}: ${reviewer.statement}`
          : `${reviewer.specialist} segnala evidenza mancante in ${targetName}.`;
      } else if (reviewer.status === "unavailable") {
        finding = "adds_context";
        reason = `${reviewer.specialist} è non disponibile e non conferma ${targetName}.`;
      }
      reviews.push({
        id: `review.${reviewer.specialist}.${targetName}`,
        reviewer: reviewer.specialist,
        target: targetName,
        targetId,
        finding,
        reason
      });
    }
  }
  return reviews.filter(review => review.reviewer !== review.target && allowed.has(review.targetId));
}

function tightened(stance: SpecialistOpinion["stance"]): SpecialistOpinion["stance"] {
  if (stance === "support") return "review";
  return stance;
}

/** One bounded revision per specialist. Revisions may tighten, never clear an oppose or a RISK veto. */
export function reviseAfterReview(
  sealed: readonly SpecialistOpinion[],
  reviews: readonly FinancePeerReview[],
  lessons: readonly ActiveLesson[]
): { opinions: SpecialistOpinion[]; revisions: SpecialistRevision[] } {
  const revisions: SpecialistRevision[] = [];
  const opinions = sealed.map(item => {
    if (item.specialist === "RISK" || item.specialist === "JOURNAL") return item;
    const received = reviews.filter(review => review.target === item.specialist && review.reviewer !== item.specialist);
    const flags = received.filter(review => review.finding === "flags_missing_evidence");
    const lessonHits = lessons.filter(lesson => lesson.domain === item.specialist);
    if (!flags.length && !lessonHits.length) return item;
    const toStance = item.stance === "oppose" ? "oppose" : tightened(item.stance);
    const reviewIds = flags.map(review => review.id);
    const lessonKeys = lessonHits.map(lesson => lesson.key);
    const statement = `${item.statement} Revisione dopo ${reviewIds.join(", ") || "nessuna review"}${lessonKeys.length ? `; lezioni ${lessonKeys.join(", ")}` : ""}.`;
    revisions.push({
      specialist: item.specialist,
      fromStance: item.stance,
      toStance,
      reviewIds,
      lessonKeys,
      statement
    });
    return {
      ...item,
      stance: toStance,
      status: toStance === "review" ? "review_required" : item.status,
      statement,
      facts: { ...item.facts, revised: "yes" }
    };
  });
  return { opinions, revisions };
}

export function visibleDissent(opinions: readonly SpecialistOpinion[], action: string): string[] {
  if (action !== "PAPER_LONG_CANDIDATE" && action !== "HOLD") return opinions.filter(item => item.stance === "oppose").map(item => item.specialist);
  return opinions.filter(item => item.stance === "oppose").map(item => `${item.specialist}: ${item.statement}`);
}
