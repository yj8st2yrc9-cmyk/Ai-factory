import { config } from "./config.js";
import { listAgentProfiles, listUniversalRegistry } from "./registry.js";
import type { AgentId } from "./types.js";

export type ParticipantDecision =
  | "selected" | "not_configured" | "blocked_cost_policy" | "not_relevant" | "not_requested"
  | "unsupported_operation" | "unavailable" | "quota_exhausted";

export interface ParticipantRecord {
  agentId: AgentId;
  provider: string;
  capabilities: string[];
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

function matchesTerm(normalized: string, term: string): boolean {
  if (term.length <= 3) return new RegExp("\\b" + term + "\\b", "i").test(normalized);
  return normalized.includes(term);
}

function inferCapabilities(request: string): string[] {
  const normalized = request.toLocaleLowerCase("it-IT");
  const inferred = signals.filter(signal => signal.terms.some(term => matchesTerm(normalized, term))).map(signal => signal.capability);
  return inferred.length ? [...new Set(["reasoning", ...inferred])] : ["reasoning", "analysis"];
}

/**
 * Selects all configured and relevant model adapters using the universal registry
 * as the capability/operation/cost source of truth. Unknown availability is visible,
 * not misreported as confirmed healthy.
 */
export function selectParticipants(request: string, requestedIds?: AgentId[]): {
  requiredCapabilities: string[];
  participants: ParticipantRecord[];
} {
  const requiredCapabilities = inferCapabilities(request);
  const requested = requestedIds?.length ? new Set(requestedIds) : undefined;
  const profiles = listAgentProfiles();
  const registry = new Map(listUniversalRegistry().map(entry => [entry.id, entry]));

  const participants = profiles.map(profile => {
    const base = { agentId: profile.id, provider: profile.provider, capabilities: profile.capabilities };
    if (requested && !requested.has(profile.id)) {
      return { ...base, decision: "not_requested" as const, reason: "Escluso perché non presente nella selezione esplicita." };
    }
    const entry = registry.get(profile.id);
    if (!entry || profile.status !== "configured" || !entry.configured) {
      return { ...base, decision: "not_configured" as const, reason: "Nessun adapter eseguibile configurato." };
    }
    if (!entry.supportedOperations.includes("generate")) {
      return { ...base, decision: "unsupported_operation" as const, reason: "L'adapter non implementa generate." };
    }
    const missing = requiredCapabilities.filter(capability => !entry.capabilities.includes(capability));
    if (missing.length) {
      return { ...base, decision: "not_relevant" as const, reason: "Non dichiara le capacità richieste: " + missing.join(", ") + "." };
    }
    if (!config.zeroCostAgentIds.includes(profile.id)
      || (entry.costStatus !== "free_verified" && entry.costStatus !== "operator_attested_zero_cost")) {
      return { ...base, decision: "blocked_cost_policy" as const, reason: "Costo non verificato o non autorizzato dalla allowlist gratuita." };
    }
    if (entry.availability === "unavailable") {
      return { ...base, decision: "unavailable" as const, reason: "Il registry segnala il provider come non disponibile." };
    }
    if (entry.availability === "quota_exhausted") {
      return { ...base, decision: "quota_exhausted" as const, reason: "Il registry segnala la quota esaurita." };
    }
    const availabilityNote = entry.availability === "unknown"
      ? " Disponibilità runtime non verificata: sarà confermata soltanto dall'adapter durante il preflight o l'invocazione."
      : "";
    return {
      ...base,
      decision: "selected" as const,
      reason: "Configurato, autorizzato dalla policy zero-cost e compatibile con: " + requiredCapabilities.join(", ") + "." + availabilityNote
    };
  });

  return { requiredCapabilities, participants };
}
