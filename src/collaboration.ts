import { config } from "./config.js";
import { listAgentProfiles } from "./registry.js";
import type { AgentId } from "./types.js";

export type ParticipantDecision = "selected" | "not_configured" | "blocked_cost_policy" | "not_relevant" | "not_requested";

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

function inferCapabilities(request: string): string[] {
  const normalized = request.toLocaleLowerCase("it-IT");
  const inferred = signals
    .filter(signal => signal.terms.some(term => normalized.includes(term)))
    .map(signal => signal.capability);
  return inferred.length ? [...new Set(["reasoning", ...inferred])] : ["reasoning", "analysis"];
}

/**
 * Selects every configured, relevant provider that the operator has explicitly
 * approved for zero-cost execution. The allowlist is intentionally opt-in.
 */
export function selectParticipants(request: string, requestedIds?: AgentId[]): {
  requiredCapabilities: string[];
  participants: ParticipantRecord[];
} {
  const requiredCapabilities = inferCapabilities(request);
  const requested = requestedIds?.length ? new Set(requestedIds) : undefined;
  const profiles = listAgentProfiles();

  const participants = profiles.map(profile => {
    if (requested && !requested.has(profile.id)) {
      return {
        agentId: profile.id, provider: profile.provider, capabilities: profile.capabilities,
        decision: "not_requested" as const, reason: "Escluso perché non presente nella selezione esplicita."
      };
    }
    if (profile.status !== "configured") {
      return {
        agentId: profile.id, provider: profile.provider, capabilities: profile.capabilities,
        decision: "not_configured" as const, reason: "Nessun adapter/API configurato e operativo."
      };
    }
    const missing = requiredCapabilities.filter(capability => !profile.capabilities.includes(capability));
    if (missing.length) {
      return {
        agentId: profile.id, provider: profile.provider, capabilities: profile.capabilities,
        decision: "not_relevant" as const, reason: `Non dichiara le capacità richieste: ${missing.join(", ")}.`
      };
    }
    if (!config.zeroCostAgentIds.includes(profile.id)) {
      return {
        agentId: profile.id, provider: profile.provider, capabilities: profile.capabilities,
        decision: "blocked_cost_policy" as const,
        reason: "Bloccato: provider non presente in EFFECTORY_ZERO_COST_AGENT_IDS."
      };
    }
    return {
      agentId: profile.id, provider: profile.provider, capabilities: profile.capabilities,
      decision: "selected" as const,
      reason: `Configurato, autorizzato dalla policy gratuita e compatibile con: ${requiredCapabilities.join(", ")}.`
    };
  });

  return { requiredCapabilities, participants };
}
