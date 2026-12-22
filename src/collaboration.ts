import { config } from "./config.js";
import { listAgentProfiles, listUniversalRegistry } from "./registry.js";
import type { AgentId } from "./types.js";
import { scoreCapabilityCandidate } from "./capability-scoring.js";
import { performanceEvidenceForScoring } from "./performance-history.js";
import type { AgentPerformanceSummary } from "./performance-history.js";

export type ParticipantDecision =
  | "selected" | "not_configured" | "blocked_cost_policy" | "not_relevant" | "not_requested"
  | "unsupported_operation" | "blocked_operation_policy" | "unavailable" | "quota_exhausted";

export interface ParticipantRecord {
  agentId: AgentId;
  provider: string;
  /** Backward-compatible alias for declared capabilities. */
  capabilities: string[];
  declaredCapabilities: string[];
  verifiedCapabilities: string[];
  matchedCapabilities: string[];
  verifiedMatchedCapabilities?: string[];
  declaredOnlyMatchedCapabilities?: string[];
  capabilityEvidence?: "verified" | "declared_only" | "reasoning_only" | "none";
  performance?: AgentPerformanceSummary;
  capabilityScore?: number | null;
  decision: ParticipantDecision;
  reason: string;
}

const signals: Array<{ capability: string; terms: string[] }> = [
  { capability: "research", terms: ["research", "ricerca", "cerca", "fonti", "web", "internet", "trend", "reddit", "social"] },
  { capability: "coding", terms: ["code", "codice", "bug", "debug", "svilupp", "implement", "typescript", "github", "api", "software"] },
  { capability: "business", terms: ["business", "impresa", "azienda", "costi", "ricavi", "mercato", "strategia", "finanza", "prezzi"] },
  { capability: "creative", terms: ["design", "grafica", "immagine", "video", "brand", "logo", "ux", "ui", "creativo", "animazione"] },
  { capability: "data", terms: ["database", "memoria", "archivio", "dati", "dataset", "storico", "deduplica"] },
  { capability: "automation", terms: ["automatizz", "workflow", "browser", "schedula", "pipeline"] },
  { capability: "security", terms: ["sicurezza", "security", "permessi", "password", "token", "segreti", "privacy", "vulnerabil"] },
  { capability: "analysis", terms: ["analisi", "analizza", "confronta", "verifica", "controlla", "valida", "audit", "valut"] }
];

const prefixTerms = new Set(["svilupp", "automatizz", "vulnerabil", "valut", "implement"]);

function matchesTerm(normalized: string, term: string): boolean {
  const suffix = prefixTerms.has(term) ? "[\\p{L}\\p{N}_]*" : "";
  return new RegExp("(^|[^\\p{L}\\p{N}_])" + term + suffix + "(?=$|[^\\p{L}\\p{N}_])", "iu").test(normalized);
}

function inferCapabilities(request: string): string[] {
  const normalized = request.toLocaleLowerCase("it-IT");
  const inferred = signals.filter(signal => signal.terms.some(term => matchesTerm(normalized, term))).map(signal => signal.capability);
  return inferred.length ? [...new Set(["reasoning", ...inferred])] : ["reasoning", "analysis"];
}

/**
 * Stable ordering: eligible participants first, then scored candidates by evidence score.
 * Null scores remain eligible but never outrank a candidate with measured evidence.
 */
export function rankParticipantsByCapabilityScore(participants: ParticipantRecord[]): ParticipantRecord[] {
  return [...participants].sort((a, b) => {
    const aSelected = a.decision === "selected";
    const bSelected = b.decision === "selected";
    if (aSelected !== bSelected) return aSelected ? -1 : 1;
    if (!aSelected) return 0;
    return (b.capabilityScore ?? -1) - (a.capabilityScore ?? -1);
  });
}

/**
 * Selects all configured and relevant model adapters using the universal registry
 * as the capability/operation/cost source of truth. Unknown availability is visible,
 * not misreported as confirmed healthy.
 */
export function selectParticipants(request: string, requestedIds?: AgentId[], performanceByAgent: Record<string, AgentPerformanceSummary> = {}): {
  requiredCapabilities: string[];
  participants: ParticipantRecord[];
} {
  const requiredCapabilities = inferCapabilities(request);
  const requested = requestedIds?.length ? new Set(requestedIds) : undefined;
  const profiles = listAgentProfiles();
  const registry = new Map(listUniversalRegistry().map(entry => [entry.id, entry]));

  const participants = profiles.map(profile => {
    const entry = registry.get(profile.id);
    const base = {
      agentId: profile.id,
      provider: profile.provider,
      capabilities: profile.capabilities,
      declaredCapabilities: entry?.declaredCapabilities ?? profile.capabilities,
      verifiedCapabilities: entry?.verifiedCapabilities ?? [],
      matchedCapabilities: [] as string[],
      verifiedMatchedCapabilities: [] as string[],
      declaredOnlyMatchedCapabilities: [] as string[],
      capabilityEvidence: "none" as const
    };
    if (requested && !requested.has(profile.id)) {
      return { ...base, decision: "not_requested" as const, reason: "Escluso perché non presente nella selezione esplicita." };
    }
    if (!entry || profile.status !== "configured" || !entry.configured) {
      return { ...base, decision: "not_configured" as const, reason: "Nessun adapter eseguibile configurato." };
    }
    if (!entry.supportedOperations.includes("generate")) {
      return { ...base, decision: "unsupported_operation" as const, reason: "L'adapter non implementa generate." };
    }
    if (!entry.grantedOperations?.includes("generate")) {
      return { ...base, decision: "blocked_operation_policy" as const, reason: "generate è implementata ma non dispone di un grant operativo esplicito." };
    }
    const taskCapabilities = requiredCapabilities.filter(capability => capability !== "reasoning");
    const matchedCapabilities = taskCapabilities.filter(capability => entry.capabilities.includes(capability));
    if (taskCapabilities.length > 0 && matchedCapabilities.length === 0) {
      return { ...base, decision: "not_relevant" as const, reason: "Non dichiara nessuna delle competenze specialistiche richieste: " + taskCapabilities.join(", ") + "." };
    }
    const costEvidenceValid = (entry.costStatus === "free_verified" && entry.costEvidence === "provider_documentation")
      || (entry.costStatus === "operator_attested_zero_cost" && entry.costEvidence === "operator_allowlist");
    if (!config.zeroCostAgentIds.includes(profile.id)
      || !costEvidenceValid) {
      return { ...base, decision: "blocked_cost_policy" as const, reason: "Costo non verificato o evidenza non coerente con la policy zero-cost." };
    }
    const runtimeAvailability = entry.runtimeStatus?.checkedAt
      ? entry.runtimeStatus.availability
      : entry.availability;
    if (runtimeAvailability === "unavailable") {
      return { ...base, decision: "unavailable" as const, reason: "L'ultima evidenza runtime segnala il provider come non disponibile." };
    }
    if (runtimeAvailability === "quota_exhausted") {
      return { ...base, decision: "quota_exhausted" as const, reason: "L'ultima evidenza runtime segnala la quota esaurita." };
    }
    const verifiedMatchedCapabilities = matchedCapabilities.filter(capability => entry.verifiedCapabilities.includes(capability));
    const declaredOnlyMatchedCapabilities = matchedCapabilities.filter(capability => !verifiedMatchedCapabilities.includes(capability));
    const capabilityEvidence = verifiedMatchedCapabilities.length > 0
      ? "verified" as const
      : matchedCapabilities.length > 0 ? "declared_only" as const : "reasoning_only" as const;
    const availabilityNote = runtimeAvailability === "unknown"
      ? " Disponibilità runtime non verificata: sarà confermata soltanto dall'adapter durante il preflight o l'invocazione."
      : "";
    const performance = performanceByAgent[profile.id];
    const maturePerformance = performanceEvidenceForScoring(performance);
    const score = scoreCapabilityCandidate({
      capabilityMatched: matchedCapabilities.length > 0,
      capabilityVerified: verifiedMatchedCapabilities.length > 0,
      ...(maturePerformance ?? {}),
      ...(runtimeAvailability === "unknown" ? {} : { runtimeAvailable: runtimeAvailability === "available" }),
      operatorGranted: entry.grantedOperations.includes("generate"),
      costPolicyEligible: config.zeroCostAgentIds.includes(profile.id) && costEvidenceValid,
      quotaAvailable: true, // quota_exhausted was returned above; all candidates reaching scoring passed this gate.
      configured: profile.status === "configured" && entry.configured,
      operationSupported: entry.supportedOperations.includes("generate")
    });
    const scoreNote = performance && !maturePerformance
      ? " Storico osservato: " + performance.attempts + "/3 tentativi minimi; escluso dal ranking per evitare conclusioni su campioni piccoli."
      : score.score === null ? " Punteggio non disponibile: evidenza insufficiente."
      : " Punteggio evidenziale: " + score.score + "/100.";
    return {
      ...base,
      matchedCapabilities,
      verifiedMatchedCapabilities,
      declaredOnlyMatchedCapabilities,
      capabilityEvidence,
      ...(performance ? { performance } : {}),
      capabilityScore: score.score,
      decision: "selected" as const,
      reason: "Candidato per competenze dichiarate: " + (matchedCapabilities.length ? matchedCapabilities.join(", ") : "reasoning")
        + ". Evidenza capability: " + capabilityEvidence + "."
        + (declaredOnlyMatchedCapabilities.length ? " Da verificare: " + declaredOnlyMatchedCapabilities.join(", ") + "." : "")
        + scoreNote
        + " Operazione generate autorizzata dal grant esplicito e dalla policy zero-cost." + availabilityNote
    };
  });

  return { requiredCapabilities, participants: rankParticipantsByCapabilityScore(participants) };
}
