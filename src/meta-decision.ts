import { createHash } from "node:crypto";
import type { AgentResult } from "./types.js";

export interface ArtifactRecord {
  id: string;
  agent: string;
  phase: "generation" | "improvement";
  parentId?: string;
  content: string;
  sha256: string;
}
export type CriterionStatus = "met" | "partial" | "not_met" | "not_assessable";
export interface CriterionAssessment {
  criterion: string;
  status: CriterionStatus;
  reason: string;
}
export interface PeerReviewRecord {
  reviewer: string;
  targetArtifactId: string;
  criterionAssessments: Array<{ criterion: string; status: "met" | "partial" | "not_met"; reason: string }>;
  unsupportedClaims: string[];
  criticalFindings: string[];
  confidence: number;
}
export interface DecisionContext {
  originalRequest?: string;
  acceptanceCriteria?: string[];
  minimumScore?: number;
  peerReviews?: PeerReviewRecord[];
}
export interface CandidateAssessment {
  artifactId: string;
  agent: string;
  phase: "generation" | "improvement";
  score: number;
  confidence: number;
  accepted: boolean;
  dimensions: {
    relevance: number;
    structure: number;
    actionability: number;
    evidenceTransparency: number;
    riskAwareness: number;
    validation: number;
  };
  criteria: CriterionAssessment[];
  unsupportedClaimSignals: number;
  evidenceStatus: "referenced_unverified" | "explicitly_unverified" | "missing";
  peerReviewSignals: Array<{ reviewer: string; criterion: string; status: "partial" | "not_met"; reason: string }>;
  peerUnsupportedClaims: Array<{ reviewer: string; claim: string }>;
  peerCriticalFindings: Array<{ reviewer: string; finding: string }>;
  limitations: string[];
}
export interface MetaDecision {
  status: "recommended" | "no_valid_candidate";
  recommendedArtifactId?: string;
  alternatives: string[];
  assessments: CandidateAssessment[];
  policy: string;
  caveat: string;
}


/** Parse only bounded, target-bound structured peer-review JSON. Invalid output is ignored, never trusted. */
export function parsePeerReviewResult(reviewer: string, content: string, allowedArtifactIds: string[]): PeerReviewRecord[] {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[0]) as { reviews?: unknown };
    if (!Array.isArray(parsed.reviews)) return [];
    return parsed.reviews.slice(0, 30).flatMap((raw): PeerReviewRecord[] => {
      if (!raw || typeof raw !== "object") return [];
      const item = raw as Record<string, unknown>;
      const targetArtifactId = typeof item.targetArtifactId === "string" ? item.targetArtifactId : "";
      if (!allowedArtifactIds.includes(targetArtifactId)) return [];
      const criterionAssessments = Array.isArray(item.criterionAssessments)
        ? item.criterionAssessments.slice(0, 30).flatMap(value => {
            if (!value || typeof value !== "object") return [];
            const row = value as Record<string, unknown>;
            if (typeof row.criterion !== "string" || !["met", "partial", "not_met"].includes(String(row.status))) return [];
            return [{
              criterion: row.criterion.slice(0, 500),
              status: row.status as "met" | "partial" | "not_met",
              reason: typeof row.reason === "string" ? row.reason.slice(0, 1000) : ""
            }];
          })
        : [];
      const strings = (value: unknown) => Array.isArray(value)
        ? value.filter((entry): entry is string => typeof entry === "string").slice(0, 30).map(entry => entry.slice(0, 1000))
        : [];
      const confidence = typeof item.confidence === "number" && Number.isFinite(item.confidence)
        ? Math.max(0, Math.min(1, item.confidence)) : 0.5;
      return [{
        reviewer,
        targetArtifactId,
        criterionAssessments,
        unsupportedClaims: strings(item.unsupportedClaims),
        criticalFindings: strings(item.criticalFindings),
        confidence
      }];
    });
  } catch {
    return [];
  }
}

export function createArtifact(result: AgentResult & { content: string }, phase: ArtifactRecord["phase"], parentId?: string): ArtifactRecord {
  const sha256 = createHash("sha256").update(result.content, "utf8").digest("hex");
  const id = createHash("sha256").update([result.agent, phase, parentId ?? "root", sha256].join(":")).digest("hex").slice(0, 24);
  return Object.freeze({ id, agent: result.agent, phase, ...(parentId ? { parentId } : {}), content: result.content, sha256 });
}

function hasSection(text: string, names: string[]): boolean {
  const escaped = names.join("|");
  return new RegExp("(?:^|\\n)\\s{0,3}(?:#{1,4}\\s*)?(?:" + escaped + ")\\s*[:：]?\\s*(?:\\n|$)", "im").test(text)
    || new RegExp("\\b(?:" + escaped + ")\\s*[:：]", "i").test(text);
}
function countMatches(text: string, patterns: RegExp[]): number {
  return patterns.reduce((count, pattern) => count + (pattern.test(text) ? 1 : 0), 0);
}
function tokens(value: string): Set<string> {
  const stop = new Set(["the","and","for","with","that","this","from","into","your","you","are","was","were","will","would","should","must","can","could","una","uno","per","con","che","del","della","delle","degli","dello","dallo","dalla","dai","dalle","come","cosa","quale","quali","il","lo","la","gli","le","un","in","di","da","a","e","o","è","sono","essere","avere","alla","alle","agli","sul","sulla","original","request","response","directly","addresses","material","factual","claims","supported","verifiable","evidence","labelled","risposta","richiesta","direttamente","supportate","verificabili","espliciti","esplicite","esplicitamente"]);
  return new Set((value.toLocaleLowerCase("en-US").match(/[a-zà-ÿ0-9]{3,}/gi) ?? []).filter(token => !stop.has(token)));
}
function requestRelevance(content: string, request?: string): number {
  if (!request) return 2;
  const requested = tokens(request);
  if (!requested.size) return 2;
  const answer = tokens(content);
  let overlap = 0;
  for (const token of requested) if (answer.has(token)) overlap++;
  return Math.min(3, Math.round((overlap / requested.size) * 30) / 10);
}
function unsupportedSignals(text: string): number {
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map(item => item.trim()).filter(Boolean);
  const factual = /\b(is|are|was|were|has|have|causes|increases|decreases|guarantees|always|never|è|sono|ha|hanno|causa|aumenta|diminuisce|garantisce|sempre|mai)\b/i;
  const caveat = /\b(assumption|assume|unverified|not verified|uncertain|may|might|could|appears|allegedly|ipotesi|presumo|non verificato|incerto|potrebbe|sembra)\b/i;
  return sentences.filter(sentence => factual.test(sentence) && !caveat.test(sentence) && !/https?:\/\/|\[[^\]]+\]/.test(sentence)).length;
}

/**
 * Detect explicit claims that external work was already performed.
 * This is a conservative text check, not proof that an action did or did not happen.
 */
function unsupportedExecutionClaims(text: string): number {
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map(item => item.trim()).filter(Boolean);
  const actionClaim = /\b(?:i|we)\s+(?:have\s+)?(?:run|ran|executed|tested|verified|checked|accessed|deployed|sent|pushed|deleted|created|updated)\b|\b(?:successfully deployed|verified in production|endpoint responds)\b/i;
  const resultClaim = /\b(?:tests?|build|deployment|workflow)\s+(?:have\s+)?(?:passed|succeeded|completed|finished)\b/i;
  const negatedAction = /\b(?:i|we)\s+(?:have\s+)?(?:not|never)\s+(?:run|ran|executed|tested|verified|checked|accessed|deployed|sent|pushed|deleted|created|updated)\b|\b(?:non ho|non abbiamo|non è stato|non sono stati)\s+(?:eseguito|verificato|effettuato|testato|distribuito)\b/i;
  const negatedResult = /\b(?:no|not)\s+(?:tests?|build|deployment|workflow)\s+(?:have\s+)?(?:passed|succeeded|completed|finished)\b|\b(?:tests?|build|deployment|workflow)\s+(?:did not|didn't|have not|haven't|has not|hasn't)\s+(?:pass|succeed|complete|finish)\b/i;
  return sentences.filter(sentence =>
    (actionClaim.test(sentence) || resultClaim.test(sentence))
    && !negatedAction.test(sentence)
    && !negatedResult.test(sentence)
  ).length;
}

/** Conservative deterministic gate, not a truth detector. URLs are references, never proof. */
export function assessArtifact(artifact: ArtifactRecord, context: DecisionContext = {}): CandidateAssessment {
  const text = artifact.content;
  const lower = text.toLocaleLowerCase("en-US");
  const structure = Math.min(3, countMatches(text, [/^#{1,4}\s/m, /^\s*[-*]\s/m, /^\s*\d+[.)]\s/m]));
  const actionabilitySignals = countMatches(lower, [/\b(step|passo|implement|create|crea|use|usa|run|esegui|build|costruisci)\b/, /\b(should|must|deve|bisogna|occorre|next|successiv)\b/, /\b(\d+\s*(day|giorni|hour|ore|€|%|ms))\b/]);
  const hasNumberedActionPlan = /\b(?:step|passo)\s+\d+\b/i.test(lower)
    && /\b(implement|create|crea|use|usa|run|esegui|build|costruisci|verify|verifica|configure|configura|test|testa)\b/i.test(lower);
  const actionability = Math.min(3, actionabilitySignals + (hasNumberedActionPlan ? 1 : 0));
  const riskAwareness = Math.min(3, countMatches(lower, [/risk|rischi|limitation|limite|uncertain|incertezz/, /assumption|assunzion|trade-off|controindicaz/, /failure|failures|fallimento|errore|privacy|security|sicurezza/]));
  const validation = Math.min(3, countMatches(lower, [/test|verifica|validate|valida|build|typecheck|benchmark/, /acceptance criteria|criteri di accettazione|expected result|risultato atteso/, /reproduce|riproduc|checklist|controllo/]));
  const hasEvidenceReference = /https?:\/\/|\[\d{1,3}\]/.test(text);
  const explicitlyUnverified = /unverified|not verified|cannot verify|not independently verified|non verificat|non posso verificare|da verificare/i.test(text);
  const evidenceStatus: CandidateAssessment["evidenceStatus"] = hasEvidenceReference ? "referenced_unverified" : explicitlyUnverified ? "explicitly_unverified" : "missing";
  // A URL or citation marker is only a lead until independently checked. Without an explicit uncertainty label it earns partial credit only.
  const evidenceTransparency = hasEvidenceReference ? (explicitlyUnverified ? 2 : 1) : explicitlyUnverified ? 2 : 0;
  const relevance = requestRelevance(text, context.originalRequest);
  const unsupportedClaimSignals = unsupportedSignals(text);
  const relevantReviews = (context.peerReviews ?? []).filter(review => review.targetArtifactId === artifact.id && review.reviewer !== artifact.agent);
  const peerReviewSignals = relevantReviews.flatMap(review => review.criterionAssessments
    .filter(item => item.status === "partial" || item.status === "not_met")
    .map(item => ({ reviewer: review.reviewer, criterion: item.criterion, status: item.status as "partial" | "not_met", reason: item.reason })));
  const peerUnsupportedClaims = relevantReviews.flatMap(review => review.unsupportedClaims.map(claim => ({ reviewer: review.reviewer, claim })));
  const peerCriticalFindings = relevantReviews.flatMap(review => review.criticalFindings.map(finding => ({ reviewer: review.reviewer, finding })));
  const peerPenalty = Math.min(3, peerReviewSignals.filter(item => item.status === "not_met").length
    + peerReviewSignals.filter(item => item.status === "partial").length * 0.25
    + peerUnsupportedClaims.length * 0.75 + peerCriticalFindings.length);
  const criteria: CriterionAssessment[] = (context.acceptanceCriteria ?? []).map(criterion => {
    const value = criterion.toLocaleLowerCase("en-US");
    if (/directly addresses|risponde direttamente|original request|richiesta originale/.test(value)) {
      return { criterion, status: relevance >= 1.5 ? "met" : relevance > 0 ? "partial" : "not_met", reason: "Pertinenza lessicale " + relevance + "/3; non equivale a comprensione semantica." };
    }
    if (/factual claims|evidence|evidenze|fonti|supported by/.test(value)) {
      const status = evidenceTransparency >= 2 ? "met" : evidenceTransparency > 0 ? "partial" : "not_met";
      const reason = evidenceStatus === "referenced_unverified"
        ? explicitlyUnverified ? "Riferimenti presenti e dichiarati non verificati; non sono trattati come prova." : "Riferimenti presenti ma non verificati e senza una dichiarazione esplicita di incertezza."
        : evidenceStatus === "explicitly_unverified" ? "Le informazioni non verificate sono dichiarate."
        : "Mancano riferimenti o dichiarazioni di non verifica.";
      return { criterion, status, reason };
    }
    if (/risks|limitations|assumptions|rischi|limiti|ipotesi/.test(value)) {
      const covered = riskAwareness >= 2 && hasSection(text, ["Assumptions", "Assunzioni"]) && hasSection(text, ["Risks", "Rischi", "Limitations", "Limiti"]);
      return { criterion, status: covered ? "met" : riskAwareness > 0 ? "partial" : "not_met", reason: covered ? "Rischi e assunzioni esplicitati." : "Rischi o assunzioni non sufficientemente strutturati." };
    }
    if (/actionable|azioni|recommendations|raccomandazioni/.test(value)) {
      return { criterion, status: actionability >= 2 ? "met" : actionability > 0 ? "partial" : "not_met", reason: "Segnali di operatività " + actionability + "/3." };
    }
    if (/unsupported claim|execution|testing|external access|esecuzione|test|accesso esterno/.test(value)) {
      const claims = unsupportedExecutionClaims(text);
      return {
        criterion,
        status: claims === 0 ? "met" : "not_met",
        reason: claims === 0
          ? "Nessuna affermazione esplicita di esecuzione esterna è stata rilevata nel testo; il controllo non prova che un'azione sia avvenuta."
          : String(claims) + " affermazioni esplicite di esecuzione/test/accesso esterno richiedono una prova indipendente."
      };
    }
    return { criterion, status: "not_assessable", reason: "Criterio non riconosciuto; richiede revisione dedicata." };
  });
  const limitations: string[] = [];
  if (!context.acceptanceCriteria?.length) limitations.push("Nessun criterio di accettazione esplicito fornito; la raccomandazione è bloccata.");
  if (text.trim().length < 180) limitations.push("Proposta troppo breve per una valutazione affidabile.");
  if (!hasSection(text, ["Assumptions", "Assunzioni"])) limitations.push("Sezione assunzioni mancante.");
  if (!hasSection(text, ["Risks", "Risk", "Rischi", "Limitations", "Limiti"])) limitations.push("Sezione rischi/limiti mancante.");
  if (!hasSection(text, ["Validation", "Verification", "Test", "Validazione", "Verifica"])) limitations.push("Sezione di validazione mancante.");
  if (evidenceStatus === "missing") limitations.push("Nessuna fonte/riferimento o dichiarazione esplicita di non verifica.");
  if (evidenceStatus === "referenced_unverified" && !explicitlyUnverified) limitations.push("I riferimenti non sono verificati e la proposta non dichiara esplicitamente questa incertezza.");
  if (unsupportedClaimSignals > 3) limitations.push(unsupportedClaimSignals + " segnali di affermazioni fattuali senza evidenza o cautela.");
  if (criteria.some(item => item.status === "not_met")) limitations.push("Uno o più criteri di accettazione non risultano soddisfatti.");
  if (criteria.some(item => item.status === "not_assessable")) limitations.push("Uno o più criteri non sono valutabili dal motore deterministico.");
  if (criteria.some(item => item.status === "partial")) limitations.push("Uno o più criteri sono soddisfatti solo parzialmente.");
  if (peerReviewSignals.length) limitations.push("Peer review: " + peerReviewSignals.length + " rilievi su criteri; sono segnali da verificare, non verdetti.");
  if (peerUnsupportedClaims.length) limitations.push("Peer review: " + peerUnsupportedClaims.length + " possibili affermazioni non supportate.");
  if (peerCriticalFindings.length) limitations.push("Peer review: " + peerCriticalFindings.length + " rilievi critici da risolvere o contestare.");
  const score = relevance + structure + actionability + evidenceTransparency + riskAwareness + validation
    - Math.min(3, Math.max(0, unsupportedClaimSignals - 2) * 0.5) - peerPenalty;
  const minimumScore = context.minimumScore ?? 9;
  const hardGates = text.trim().length >= 180 && hasSection(text, ["Assumptions", "Assunzioni"])
    && hasSection(text, ["Risks", "Risk", "Rischi", "Limitations", "Limiti"])
    && hasSection(text, ["Validation", "Verification", "Test", "Validazione", "Verifica"])
    && evidenceTransparency >= 2 && unsupportedClaimSignals <= 6
    && criteria.length > 0
    && criteria.every(item => item.status === "met");
  const accepted = hardGates && score >= minimumScore;
  let confidence = Math.max(0, Math.min(0.85, score / 18 * (accepted ? 1 : 0.65)));
  if (evidenceStatus === "referenced_unverified") confidence = Math.min(confidence, 0.65);
  if (evidenceStatus === "explicitly_unverified") confidence = Math.min(confidence, 0.5);
  if (peerCriticalFindings.length || peerUnsupportedClaims.length) confidence = Math.min(confidence, 0.6);
  return { artifactId: artifact.id, agent: artifact.agent, phase: artifact.phase, score: Math.round(score * 100) / 100, confidence: Math.round(confidence * 100) / 100, accepted, dimensions: { relevance, structure, actionability, evidenceTransparency, riskAwareness, validation }, criteria, unsupportedClaimSignals, evidenceStatus, peerReviewSignals, peerUnsupportedClaims, peerCriticalFindings, limitations };
}

export function decideMeta(artifacts: ArtifactRecord[], context: DecisionContext = {}): MetaDecision {
  const assessments = artifacts.map(item => assessArtifact(item, context)).sort((a, b) => Number(b.accepted) - Number(a.accepted) || b.score - a.score || a.agent.localeCompare(b.agent));
  const accepted = assessments.filter(item => item.accepted);
  if (!accepted.length) {
    return { status: "no_valid_candidate", alternatives: assessments.map(item => item.artifactId), assessments,
      policy: "NO_DECISION: nessun candidato ha superato i gate minimi di evidenza, assunzioni, rischi, validazione e qualità.",
      caveat: "Il valutatore usa controlli deterministici. Non verifica la verità delle fonti e non sostituisce una revisione semantica o umana." };
  }
  return { status: "recommended", recommendedArtifactId: accepted[0].artifactId,
    alternatives: assessments.filter(item => item.artifactId !== accepted[0].artifactId).map(item => item.artifactId),
    assessments, policy: "Raccomandazione consentita solo dopo il superamento dei gate; soglia minima " + (context.minimumScore ?? 9) + ". I candidati non accettati restano visibili.",
    caveat: "Confidence e punteggio sono euristiche, non probabilità calibrate né prova di verità. I riferimenti non vengono verificati automaticamente; le peer review sono segnali non verificati e non voti di maggioranza." };
}
