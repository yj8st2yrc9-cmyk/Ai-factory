import type { TaskStore } from "./task-store.js";
import { JsonlTaskStore } from "./task-store.js";

export interface AgentPerformanceSummary {
  agentId: string;
  attempts: number;
  successes: number;
  failures: number;
  successRate: number;
  meanLatencyMs?: number;
  latencySamples: number;
  lastObservedAt: string;
}

export interface AgentPerformanceHistory {
  byAgent: Record<string, AgentPerformanceSummary>;
  tasksAnalyzed: number;
  source: "durable_jsonl" | "process_memory_or_custom";
}

export const MIN_PERFORMANCE_SAMPLES_FOR_SCORING = 3;

const VALID_STATUSES = new Set(["ok", "inactive", "error", "quota_exhausted", "unsupported_operation", "timed_out"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Returns scoring inputs only after the minimum sample size is reached. */
export function performanceEvidenceForScoring(summary?: AgentPerformanceSummary): Pick<AgentPerformanceSummary, "successRate" | "meanLatencyMs"> | undefined {
  if (!summary || summary.attempts < MIN_PERFORMANCE_SAMPLES_FOR_SCORING) return undefined;
  return {
    successRate: summary.successRate,
    ...(summary.meanLatencyMs !== undefined ? { meanLatencyMs: summary.meanLatencyMs } : {})
  };
}

/** Builds performance metrics only from recorded generation attempts, never selections or reviews. */
export async function collectAgentPerformanceHistory(store: TaskStore, maxTasks = 100): Promise<AgentPerformanceHistory> {
  if (!Number.isInteger(maxTasks) || maxTasks < 1 || maxTasks > 10_000) {
    throw new Error("maxTasks must be an integer between 1 and 10000");
  }
  const summaries = (await store.listTasks()).slice(0, maxTasks);
  const aggregates = new Map<string, {
    attempts: number; successes: number; failures: number;
    latencyTotal: number; latencySamples: number; lastObservedAt: string;
  }>();
  let tasksAnalyzed = 0;

  for (const summary of summaries) {
    const events = await store.getEvents(summary.taskId);
    const generationEvents = events.filter(event => event.type === "generation_results_recorded");
    if (!generationEvents.length) continue;
    tasksAnalyzed++;
    // A task contributes at most one observation per agent. If malformed or legacy
    // history contains duplicate result events, the latest event is authoritative.
    const latestByAgent = new Map<string, { status: string; durationMs?: number }>();
    for (const event of generationEvents) {
      const payload = isRecord(event.payload) ? event.payload : {};
      const results = Array.isArray(payload.results) ? payload.results : [];
      for (const item of results) {
        if (!isRecord(item) || typeof item.agent !== "string" || !item.agent.trim()
          || typeof item.status !== "string" || !VALID_STATUSES.has(item.status)) continue;
        const durationMs = typeof item.durationMs === "number" && Number.isFinite(item.durationMs) && item.durationMs >= 0
          ? item.durationMs : undefined;
        latestByAgent.set(item.agent, { status: item.status, durationMs });
      }
    }
    for (const [agentId, result] of latestByAgent) {
      const aggregate = aggregates.get(agentId) ?? {
        attempts: 0, successes: 0, failures: 0, latencyTotal: 0, latencySamples: 0, lastObservedAt: ""
      };
      aggregate.attempts++;
      if (result.status === "ok") {
        aggregate.successes++;
        // Failed/fast timeouts are not treated as successful latency measurements.
        if (result.durationMs !== undefined) {
          aggregate.latencyTotal += result.durationMs;
          aggregate.latencySamples++;
        }
      } else {
        aggregate.failures++;
      }
      const observedAt = generationEvents[generationEvents.length - 1].occurredAt;
      if (observedAt > aggregate.lastObservedAt) aggregate.lastObservedAt = observedAt;
      aggregates.set(agentId, aggregate);
    }
  }

  const byAgent: Record<string, AgentPerformanceSummary> = {};
  for (const [agentId, item] of aggregates) {
    byAgent[agentId] = {
      agentId,
      attempts: item.attempts,
      successes: item.successes,
      failures: item.failures,
      successRate: item.successes / item.attempts,
      ...(item.latencySamples ? { meanLatencyMs: item.latencyTotal / item.latencySamples } : {}),
      latencySamples: item.latencySamples,
      lastObservedAt: item.lastObservedAt
    };
  }
  return {
    byAgent,
    tasksAnalyzed,
    source: store instanceof JsonlTaskStore ? "durable_jsonl" : "process_memory_or_custom"
  };
}
