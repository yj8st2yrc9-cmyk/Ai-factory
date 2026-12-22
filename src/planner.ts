import { randomUUID } from "node:crypto";
import { listAgentProfiles, type BrainId } from "./registry.js";
import { selectParticipants, type ParticipantRecord } from "./collaboration.js";

export interface PlannedStep {
  id: string;
  brain: Exclude<BrainId, "meta">;
  objective: string;
  agentIds: string[];
  configuredAgentIds: string[];
  status: "ready" | "blocked_no_provider" | "blocked_cost_policy";
}

export interface TaskPlan {
  taskId: string;
  createdAt: string;
  request: string;
  intent: string;
  steps: PlannedStep[];
  requiredCapabilities: string[];
  participants: ParticipantRecord[];
  approvalRequired: boolean;
  approvalReasons: string[];
  notes: string[];
}

const rules: Array<{ brain: Exclude<BrainId, "meta">; terms: string[]; objective: string }> = [
  { brain: "research", terms: ["cerca", "ricerca", "trova", "fonti", "web", "internet", "tiktok", "reddit", "instagram", "trend", "modelli 3d", "social"], objective: "Raccogliere informazioni e fonti verificabili." },
  { brain: "code", terms: ["codice", "code", "bug", "debug", "sviluppa", "sviluppare", "implementa", "github", "api", "typescript", "deploy"], objective: "Analizzare e realizzare la parte tecnica." },
  { brain: "business", terms: ["business", "impresa", "azienda", "costi", "ricavi", "prezzi", "mercato", "strategia", "finanza"], objective: "Valutare strategia, sostenibilità e impatto operativo." },
  { brain: "creative", terms: ["design", "grafica", "immagine", "video", "brand", "logo", "ux", "ui", "creativo", "animazione"], objective: "Sviluppare direzione creativa ed esperienza utente." },
  { brain: "data", terms: ["database", "memoria", "archivio", "dati", "dataset", "storico", "deduplica"], objective: "Definire dati, memoria e organizzazione delle informazioni." },
  { brain: "automation", terms: ["automatizza", "automazione", "workflow", "browser", "programma", "schedula"], objective: "Individuare workflow e azioni automatizzabili." },
  { brain: "security", terms: ["sicurezza", "security", "permessi", "password", "token", "segreti", "privacy", "accesso"], objective: "Controllare permessi, dati sensibili e rischi." },
  { brain: "analyst", terms: ["verifica", "controlla", "confronta", "test", "qualità", "valida", "audit"], objective: "Verificare accuratezza, coerenza e qualità dei risultati." }
];

function includesAny(text: string, terms: string[]): boolean {
  return terms.some(term => text.includes(term));
}

export function planTask(request: string): TaskPlan {
  const normalized = request.toLocaleLowerCase("it-IT");
  const selected = rules.filter(rule => includesAny(normalized, rule.terms));
  const chosen = selected.length ? selected : [
    { brain: "analyst" as const, terms: [], objective: "Analizzare la richiesta e determinare il percorso migliore." }
  ];
  const profiles = listAgentProfiles();
  const selection = selectParticipants(request);

  const steps = chosen.map((rule, index): PlannedStep => {
    const capability = rule.brain === "code" ? "coding" : rule.brain === "analyst" ? "analysis" : rule.brain;
    const assigned = profiles.filter(profile => profile.capabilities.includes(capability));
    const selectedIds = selection.participants
      .filter(participant => participant.decision === "selected" && participant.capabilities.includes(capability))
      .map(participant => participant.agentId);
    const configuredIds = assigned.filter(profile => profile.status === "configured").map(profile => profile.id);
    const status = selectedIds.length ? "ready" : configuredIds.length ? "blocked_cost_policy" : "blocked_no_provider";
    return {
      id: `step_${index + 1}`,
      brain: rule.brain,
      objective: rule.objective,
      agentIds: assigned.map(profile => profile.id),
      configuredAgentIds: configuredIds,
      status
    };
  });

  const approvalReasons: string[] = [];
  if (includesAny(normalized, ["elimina", "cancella", "rimuovi", "distruggi", "sovrascrivi"])) approvalReasons.push("La richiesta può comportare modifiche o cancellazioni irreversibili.");
  if (includesAny(normalized, ["acquista", "compra", "pagamento", "paga", "abbonamento", "ordina"])) approvalReasons.push("La richiesta può comportare una spesa o un pagamento.");
  if (includesAny(normalized, ["password", "token", "api key", "chiave segreta", "credenziali"])) approvalReasons.push("La richiesta coinvolge credenziali o segreti.");
  if (includesAny(normalized, ["pubblica", "rilascia", "deploy", "produzione"])) approvalReasons.push("La richiesta può pubblicare o distribuire modifiche.");

  return {
    taskId: randomUUID(),
    createdAt: new Date().toISOString(),
    request,
    intent: selected.length ? "multi_brain" : "general_analysis",
    steps,
    requiredCapabilities: selection.requiredCapabilities,
    participants: selection.participants,
    approvalRequired: approvalReasons.length > 0,
    approvalReasons,
    notes: [
      "Il planner crea un piano: non esegue ancora le attività.",
      "La selezione mostra separatamente configurazione, pertinenza e autorizzazione gratuita.",
      "Le chiamate API sono bloccate finché il provider non è inserito esplicitamente in EFFECTORY_ZERO_COST_AGENT_IDS.",
      "La generazione indipendente termina prima che inizino le peer review.",
      "Le azioni sensibili richiedono approvazione esplicita prima dell'esecuzione."
    ]
  };
}
