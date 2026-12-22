import type { RegistryOperation, UniversalRegistry, RegistrySelection } from "./universal-registry.js";

export interface RoutingRequest {
  capabilities: string[];
  operation: RegistryOperation;
  budgetMode: "zero_cost" | "capped";
  maxSpend: number;
  spent: number;
  currency: string;
  /** Optional owner-approved ranking signal, 0–100. It never overrides policy gates. */
  qualityScores?: Record<string, number>;
  /** Providers with known exhausted quota are excluded until their quota is reset. */
  excludeIds?: string[];
  /** Optional hard allowlist used to preserve Meta Brain participant identity during fallback. */
  allowedProviderIds?: string[];
}
export interface RoutedCandidate {
  id: string;
  name: string;
  capabilities: string[];
  decision: RegistrySelection["decision"];
  reason: string;
  qualityScore: number;
  costStatus: string;
  availability: string;
}
export interface RoutingPlan {
  status: "ready" | "no_eligible_provider" | "budget_blocked";
  selected: RoutedCandidate | null;
  fallbackChain: RoutedCandidate[];
  rejected: RoutedCandidate[];
  policy: { budgetMode: "zero_cost" | "capped"; maxSpend: number; spent: number; currency: string; automaticSpend: false };
}
const BLOCKED = new Set<RegistrySelection["decision"]>([
  "not_configured", "disabled", "not_relevant", "unsupported_operation",
  "blocked_cost_policy", "not_executable_resource", "unavailable", "quota_exhausted",
  "approval_required", "blocked_operation_policy"
]);
/**
 * Produces a deterministic, policy-first routing plan. It does not invoke providers,
 * estimate unverified prices, or authorize spending. Unknown availability is a
 * candidate only after all hard policy gates pass; runtime preflight remains required.
 */
export function planProviderRoute(registry: UniversalRegistry, request: RoutingRequest): RoutingPlan {
  if (!request.capabilities.length || request.capabilities.some(value => !value.trim())) throw new Error("at least one capability is required");
  if (!Number.isFinite(request.maxSpend) || !Number.isFinite(request.spent) || request.maxSpend < 0 || request.spent < 0 || request.spent > request.maxSpend) throw new Error("invalid budget");
  if (request.budgetMode === "zero_cost" && request.maxSpend !== 0) throw new Error("zero_cost mode requires maxSpend=0");
  if (!request.currency.trim()) throw new Error("currency is required");
  const excluded = new Set(request.excludeIds ?? []);
  const allowed = request.allowedProviderIds ? new Set(request.allowedProviderIds) : undefined;
  const budgetBlocked = request.budgetMode === "capped" && request.spent >= request.maxSpend;
  const rows = registry.list().map(descriptor => {
    const selection = registry.select({ capabilities: request.capabilities, operation: request.operation }).find(item => item.id === descriptor.id);
    const decision = selection?.decision ?? "not_configured";
    const qualityScore = Math.max(0, Math.min(100, request.qualityScores?.[descriptor.id] ?? 0));
    let reason = selection?.reason ?? "No registry selection result.";
    let effectiveDecision = decision;
    if (allowed && !allowed.has(descriptor.id)) { effectiveDecision = "not_relevant"; reason = "Excluded: provider is outside the task participant allowlist."; }
    else if (excluded.has(descriptor.id)) { effectiveDecision = "quota_exhausted"; reason = "Excluded by scheduler after a recorded quota or availability failure."; }
    else if (budgetBlocked && decision === "selected") { effectiveDecision = "blocked_cost_policy"; reason = "Configured spend ceiling is exhausted; no provider will be invoked."; }
    return {
      id: descriptor.id, name: descriptor.name, capabilities: [...descriptor.capabilities],
      decision: effectiveDecision, reason, qualityScore, costStatus: descriptor.costStatus,
      availability: descriptor.availability
    } satisfies RoutedCandidate;
  });
  const eligible = rows.filter(row => !BLOCKED.has(row.decision) && (row.decision === "selected" || row.decision === "availability_unknown"));
  // Quality score is a tie-breaker only; verified/attested zero-cost status and
  // known availability are preferred before quality, then stable ID ordering.
  const rank = (row: RoutedCandidate) =>
    (row.costStatus === "free_verified" ? 0 : row.costStatus === "operator_attested_zero_cost" ? 1 : 2) * 100000 +
    (row.availability === "available" ? 0 : 1000) - row.qualityScore;
  eligible.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  const status: RoutingPlan["status"] = eligible.length ? "ready" : budgetBlocked ? "budget_blocked" : "no_eligible_provider";
  return {
    status, selected: eligible[0] ?? null, fallbackChain: eligible.slice(1),
    rejected: rows.filter(row => !eligible.includes(row)),
    policy: { budgetMode: request.budgetMode, maxSpend: request.maxSpend, spent: request.spent, currency: request.currency, automaticSpend: false }
  };
}


export interface RoutedExecutionResult {
  status: "success" | "no_eligible_provider" | "budget_blocked" | "all_candidates_failed";
  providerId?: string;
  output?: import("./universal-registry.js").AdapterOutput;
  attempts: Array<{ providerId: string; status: "success" | "blocked" | "unsupported" | "unavailable" | "quota_exhausted"; reason?: string }>;
  plan: RoutingPlan;
}

/**
 * Executes the planned route through the registry's own policy gates.
 * Quota/unavailability failures are checkpointable and trigger the next
 * eligible provider; paid/unknown-cost providers never enter the plan in
 * zero-cost mode. This helper does not persist checkpoints itself.
 */
export interface ProviderExecutionLifecycle {
  beforeAttempt?: (candidate: RoutedCandidate, attemptNumber: number) => Promise<void>;
  afterAttempt?: (candidate: RoutedCandidate, attemptNumber: number, result: Awaited<ReturnType<UniversalRegistry["execute"]>>) => Promise<void>;
}
export async function executeWithProviderFallback(
  registry: UniversalRegistry,
  request: RoutingRequest,
  inputFor: (providerId: string) => import("./universal-registry.js").AdapterInput,
  lifecycle: ProviderExecutionLifecycle = {}
): Promise<RoutedExecutionResult> {
  const excluded = new Set(request.excludeIds ?? []);
  const attempts: RoutedExecutionResult["attempts"] = [];
  let latestPlan = planProviderRoute(registry, { ...request, excludeIds: [...excluded] });
  while (latestPlan.selected) {
    const candidate = latestPlan.selected;
    const attemptNumber = attempts.length + 1;
    await lifecycle.beforeAttempt?.(candidate, attemptNumber);
    const result = await registry.execute(candidate.id, request.operation, inputFor(candidate.id));
    await lifecycle.afterAttempt?.(candidate, attemptNumber, result);
    attempts.push({ providerId: candidate.id, status: result.status, ...("reason" in result ? { reason: result.reason } : {}) });
    if (result.status === "success") {
      return { status: "success", providerId: candidate.id, output: result.output, attempts, plan: latestPlan };
    }
    if (result.status !== "quota_exhausted" && result.status !== "unavailable") {
      return { status: "all_candidates_failed", attempts, plan: latestPlan };
    }
    excluded.add(candidate.id);
    latestPlan = planProviderRoute(registry, { ...request, excludeIds: [...excluded] });
  }
  return {
    status: latestPlan.status === "budget_blocked" ? "budget_blocked" :
      attempts.length ? "all_candidates_failed" : "no_eligible_provider",
    attempts, plan: latestPlan
  };
}
