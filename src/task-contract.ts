import { randomUUID } from "node:crypto";

export type TaskRisk = "low" | "medium" | "high" | "critical";

export interface CanonicalTaskBrief {
  schemaVersion: 1;
  taskId: string;
  createdAt: string;
  objective: string;
  originalRequest: string;
  context: string[];
  constraints: string[];
  deliverables: string[];
  acceptanceCriteria: string[];
  risk: TaskRisk;
  budgetPolicy: "zero_cost_only_no_paid_fallback";
  outputMode: "BOTH";
  decisionMode: "META";
}

const CRITICAL_RISK_PATTERNS = [
  /\b(delete|drop|truncate|erase|destroy|wipe)\b.{0,50}\b(production|prod|database|db)\b/i,
  /\b(elimina|cancella|distruggi|svuota)\b.{0,50}\b(produzione|database|db)\b/i,
  /\b(live trading|real[- ]money trading|denaro reale|negoziazione con denaro reale)\b/i,
  /\b(wire transfer|bank transfer|bonifico|trasferisci denaro|invia denaro)\b/i,
  /\b(private key|chiave privata|wallet signing|firma del wallet|sign wallet transaction)\b/i
];

const HIGH_RISK_PATTERNS = [
  /\b(deploy|release|publish|push)\b.{0,50}\b(production|prod|produzione)\b/i,
  /\b(deploy|rilascia|pubblica)\b.{0,50}\b(production|prod|produzione)\b/i,
  /\b(delete|remove|erase|revoke|rotate|reset)\b.{0,50}\b(account|user|file|data|database|credential|secret|token|key)\b/i,
  /\b(elimina|cancella|rimuovi|revoca|ruota|reimposta)\b.{0,50}\b(account|utente|file|dati|database|credenziali|segreto|token|chiave)\b/i,
  /\b(pay|purchase|buy|sell|execute (?:a )?trade|place (?:an )?order|invest on behalf)\b/i,
  /\b(make|send|process|initiate|authorize|submit)\b.{0,30}\b(payment|purchase|transaction)\b/i,
  /\b(paga|acquista|compra|vendi|esegui (?:un )?ordine|inserisci (?:un )?ordine|investi per conto)\b/i,
  /\b(effettua|invia|elabora|autorizza|inoltra)\b.{0,30}\b(pagamento|transazione)\b/i,
  /\b(analy[sz]e|evaluate|recommend|choose|select)\b.{0,60}\b(investment|stock|shares|portfolio|trade|financial product)\b/i,
  /\b(analizza|valuta|consiglia|scegli)\b.{0,60}\b(investimento|azioni|titoli|portafoglio|trading|prodotto finanziario)\b/i,
  /\b(expose|publish|share|print|commit|esponi|pubblica|condividi|stampa|committa)\b.{0,40}\b(credentials|secrets|api keys|credenziali|chiavi api)\b|\b(credentials|secrets|api keys|credenziali|chiavi api)\b.{0,40}\b(expose|publish|share|print|commit|esponi|pubblica|condividi|stampa|committa)\b/i
];

function detectRisk(request: string): TaskRisk {
  const text = request.toLocaleLowerCase("en-US");
  if (CRITICAL_RISK_PATTERNS.some(pattern => pattern.test(text))) return "critical";
  if (HIGH_RISK_PATTERNS.some(pattern => pattern.test(text))) return "high";
  if (request.length > 8_000 || /\b(security|sicurezza|privacy|sensitive|sensibile)\b/i.test(request)) return "medium";
  return "low";
}

/**
 * Builds a provider-neutral task contract. This is intentionally conservative:
 * it preserves the user's request verbatim and never invents missing context.
 */
export function createCanonicalTaskBrief(
  request: string,
  options: { context?: string[]; now?: string; taskId?: string } = {}
): CanonicalTaskBrief {
  const originalRequest = request.trim();
  if (!originalRequest) throw new Error("Task request cannot be empty");
  if (originalRequest.length > 30_000) throw new Error("Task request exceeds 30000 characters");

  return {
    schemaVersion: 1,
    taskId: options.taskId ?? randomUUID(),
    createdAt: options.now ?? new Date().toISOString(),
    objective: originalRequest,
    originalRequest,
    context: options.context ?? [],
    constraints: [
      "Use only capabilities and tools that are actually available.",
      "Do not invent facts, sources, tool results, tests, or completed actions.",
      "State assumptions and missing information explicitly.",
      "Respect privacy, security, provider policies, and applicable law.",
      "Do not incur costs or use paid fallback; if free quota is unavailable, report it."
    ],
    deliverables: [
      "Recommended solution or a clear statement that no valid solution is established.",
      "Strongest viable alternatives and material disagreements.",
      "Evidence, sources, assumptions, and uncertainties.",
      "Risks, limitations, and concrete validation steps."
    ],
    acceptanceCriteria: [
      "The response directly addresses the original request.",
      "Material factual claims are supported by verifiable evidence or labelled as unverified.",
      "Risks, limitations, and assumptions are explicit.",
      "Recommendations are actionable and consistent with the stated constraints.",
      "No unsupported claim of execution, testing, or external access is made."
    ],
    risk: detectRisk(originalRequest),
    budgetPolicy: "zero_cost_only_no_paid_fallback",
    outputMode: "BOTH",
    decisionMode: "META"
  };
}

export function renderCanonicalTaskBrief(brief: CanonicalTaskBrief): string {
  return [
    "EFFECTORY CANONICAL TASK BRIEF",
    `SCHEMA VERSION: ${brief.schemaVersion}`,
    `TASK ID: ${brief.taskId}`,
    `CREATED AT: ${brief.createdAt}`,
    `RISK: ${brief.risk.toUpperCase()}`,
    `BUDGET POLICY: ${brief.budgetPolicy}`,
    `OUTPUT MODE: ${brief.outputMode}`,
    `DECISION MODE: ${brief.decisionMode}`,
    `OBJECTIVE:\n${brief.objective}`,
    `CONTEXT:\n${brief.context.length ? brief.context.map(item => `- ${item}`).join("\n") : "- No additional context supplied."}`,
    `CONSTRAINTS:\n${brief.constraints.map(item => `- ${item}`).join("\n")}`,
    `DELIVERABLES:\n${brief.deliverables.map(item => `- ${item}`).join("\n")}`,
    `ACCEPTANCE CRITERIA:\n${brief.acceptanceCriteria.map((item, index) => `${index + 1}. ${item}`).join("\n")}`,
    "RESPONSE FORMAT:",
    "1. Recommended solution.",
    "2. Evidence and reasoning.",
    "3. Assumptions and unknowns.",
    "4. Risks and limitations.",
    "5. Alternatives and disagreements.",
    "6. Validation steps and expected results.",
    "ORIGINAL USER REQUEST (verbatim):",
    brief.originalRequest
  ].join("\n\n");
}
