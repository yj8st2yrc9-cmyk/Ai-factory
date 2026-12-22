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
  allowedProviderIds?: string[];
}
export type AgentGatewayResult =
  | { status: "success"; providerId: string; output: AdapterOutput; attempts: Array<{ providerId: string; status: string; reason?: string }> }
  | { status: "no_eligible_provider" | "budget_blocked" | "all_candidates_failed"; attempts: Array<{ providerId: string; status: string; reason?: string }> };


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
      excludeIds: request.excludeIds,
      allowedProviderIds: request.allowedProviderIds
    }, providerId => ({
      taskId: request.taskId, prompt: request.prompt, context: request.context,
      signal: request.signal, risk: request.risk, approvalGranted: request.approvalGranted
    }), {
      beforeAttempt: async (candidate, attemptNumber) => {
        await this.store.appendEvent({ taskId: request.taskId, type: "agent_provider_attempt", payload: {
          providerId: candidate.id, attemptNumber, status: "started",
          checkpoint: "persisted_before_provider_call"
        } });
      },
      afterAttempt: async (candidate, attemptNumber, result) => {
        await this.store.appendEvent({ taskId: request.taskId, type: "agent_provider_attempt", payload: {
          providerId: candidate.id, attemptNumber, status: result.status,
          reason: "reason" in result ? result.reason : null,
          checkpoint: "persisted_after_provider_call"
        } });
        if (result.status === "quota_exhausted") {
          await this.store.appendEvent({ taskId: request.taskId, type: "provider_quota_exhausted", payload: {
            workerId: candidate.id, resetAt: null, fallbackMustRespectProviderLimits: true
          } });
        }
      }
    });

    if (routed.status !== "success") {
      await this.store.appendEvent({ taskId: request.taskId, type: "agent_execution_blocked", payload: {
        status: routed.status, attempts: routed.attempts, reason: "No further eligible provider was available under the active policy."
      } });
      return { status: routed.status, attempts: routed.attempts };
    }
    if (!routed.providerId || !routed.output) {
      throw new Error("Provider router returned success without a provider ID and output");
    }
    await this.store.appendEvent({ taskId: request.taskId, type: "agent_output_recorded", payload: {
      providerId: routed.providerId, operation: request.operation,
      content: routed.output.content, metadata: routed.output.metadata ?? {},
      checkpoint: "output_persisted_before_return"
    } });
    return { status: "success", providerId: routed.providerId, output: routed.output, attempts: routed.attempts };
  }
}
