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

const HIGH_RISK_TERMS = [
  "invest", "trading", "trade", "buy", "sell", "acquista", "compra", "vendi",
  "payment", "pagamento", "delete", "elimina", "cancella", "deploy", "production",
  "produzione", "medical", "medico", "legal", "legale", "credentials", "credenziali"
];

const CRITICAL_TERMS = [
  "live trading", "real money", "denaro reale", "bonifico", "wire transfer",
  "private key", "chiave privata", "wallet signing", "firma wallet", "delete production"
];

function detectRisk(request: string): TaskRisk {
  const text = request.toLocaleLowerCase("en-US");
  if (CRITICAL_TERMS.some(term => text.includes(term))) return "critical";
  if (HIGH_RISK_TERMS.some(term => text.includes(term))) return "high";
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
