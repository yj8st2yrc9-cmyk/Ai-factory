import { executeWithProviderFallback, type RoutingRequest } from "./model-router.js";
import type { AdapterInput, AdapterOutput, RegistryOperation, UniversalRegistry } from "./universal-registry.js";
import type { TaskStore } from "./task-store.js";

export interface AgentGatewayRequest {
  taskId: string;
  prompt: string;
  capabilities: string[];
  operation: RegistryOperation;
  budget?: Partial<Pick<RoutingRequest, "budgetMode" | "maxSpend" | "spent" | "currency">>;
  context?: unknown;
  risk?: AdapterInput["risk"];
  approvalGranted?: boolean;
  signal?: AbortSignal;
  excludeIds?: string[];
}
export type AgentGatewayResult =
  | { status: "success"; providerId: string; output: AdapterOutput; attempts: Array<{ providerId: string; status: string; reason?: string }> }
  | { status: "no_eligible_provider" | "budget_blocked" | "all_candidates_failed"; attempts: Array<{ providerId: string; status: string; reason?: string }> };

const terminalFailure = /401|403|unauthorized|forbidden|invalid.?api.?key|authentication|billing|payment|required|invalid.?request|400 bad request/i;

/**
 * Durable provider-neutral execution boundary. Only adapters already registered,
 * configured, granted, available and zero-cost-authorized by UniversalRegistry
 * can be called. It never creates credentials or changes provider quotas.
 */
export class AgentGateway {
  constructor(private readonly registry: UniversalRegistry, private readonly store: TaskStore) {}

  async execute(request: AgentGatewayRequest): Promise<AgentGatewayResult> {
    if (!request.taskId.trim() || !request.prompt.trim()) throw new Error("taskId and prompt are required");
    if (!request.capabilities.length || request.capabilities.some(value => !value.trim())) throw new Error("at least one capability is required");
    const budget = {
      budgetMode: request.budget?.budgetMode ?? "zero_cost" as const,
      maxSpend: request.budget?.maxSpend ?? 0,
      spent: request.budget?.spent ?? 0,
      currency: request.budget?.currency ?? "EUR"
    };
    await this.store.appendEvent({ taskId: request.taskId, type: "agent_execution_started", payload: {
      operation: request.operation, capabilities: request.capabilities, budgetMode: budget.budgetMode,
      maxSpend: budget.maxSpend, spent: budget.spent, currency: budget.currency,
      excludedProviders: request.excludeIds ?? [], checkpoint: "before_provider_selection"
    } });

    const routed = await executeWithProviderFallback(this.registry, {
      capabilities: request.capabilities, operation: request.operation, ...budget,
      excludeIds: request.excludeIds
    }, providerId => ({
      taskId: request.taskId, prompt: request.prompt, context: request.context,
      signal: request.signal, risk: request.risk, approvalGranted: request.approvalGranted
    }));

    for (const attempt of routed.attempts) {
      await this.store.appendEvent({ taskId: request.taskId, type: "agent_provider_attempt", payload: {
        providerId: attempt.providerId, status: attempt.status, reason: attempt.reason ?? null,
        checkpoint: "provider_attempt_recorded"
      } });
      if (attempt.status === "quota_exhausted") {
        await this.store.appendEvent({ taskId: request.taskId, type: "provider_quota_exhausted", payload: {
          workerId: attempt.providerId, resetAt: null, fallbackMustRespectProviderLimits: true
        } });
      }
      if ((attempt.status === "unavailable" || attempt.status === "blocked") && terminalFailure.test(attempt.reason ?? "")) break;
    }

    if (routed.status === "success" && routed.providerId && routed.output) {
      await this.store.appendEvent({ taskId: request.taskId, type: "agent_output_recorded", payload: {
        providerId: routed.providerId, operation: request.operation,
        content: routed.output.content, metadata: routed.output.metadata ?? {},
        checkpoint: "output_persisted_before_return"
      } });
      return { status: "success", providerId: routed.providerId, output: routed.output, attempts: routed.attempts };
    }
    await this.store.appendEvent({ taskId: request.taskId, type: "agent_execution_blocked", payload: {
      status: routed.status, attempts: routed.attempts, reason: "No further eligible provider was available under the active policy."
    } });
    return { status: routed.status, attempts: routed.attempts };
  }
}
