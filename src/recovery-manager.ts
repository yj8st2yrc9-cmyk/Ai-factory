import type { TaskStore } from "./task-store.js";
import { getLatestTaskCheckpoint, handoffTask, resumeTask } from "./task-continuity.js";
import type { HandoffResult } from "./task-continuity.js";
import { WorkerScheduler, type AcquireLeaseResult } from "./worker-scheduler.js";

export type RecoveryResult =
  | { status: "completed" | "not_recoverable"; reason: string }
  | { status: "already_leased"; lease: NonNullable<AcquireLeaseResult["lease"]>; checkpointRevision: number }
  | { status: "blocked"; reason: string; rejectedWorkers: AcquireLeaseResult["rejectedWorkers"] }
  | { status: "prepared"; checkpoint: Awaited<ReturnType<typeof resumeTask>>; lease: NonNullable<AcquireLeaseResult["lease"]>; execution: "not_started"; nextAction: string };

function recoveryReason(events: Awaited<ReturnType<TaskStore["getEvents"]>>): HandoffResult["reason"] {
  for (const event of [...events].reverse()) {
    if (event.type === "provider_quota_exhausted") return "quota_exhausted";
    if (event.type === "worker_lease_failed") {
      const reason = String((event.payload as { reason?: unknown }).reason ?? "");
      if (/quota/i.test(reason)) return "quota_exhausted";
      if (/rate.?limit/i.test(reason)) return "rate_limited";
      return "unavailable";
    }
    if (event.type === "task_interrupted" || event.type === "task_failed") {
      const reason = String((event.payload as { reason?: unknown; error?: unknown }).reason ?? (event.payload as { error?: unknown }).error ?? "");
      if (/quota/i.test(reason)) return "quota_exhausted";
      if (/rate.?limit/i.test(reason)) return "rate_limited";
      if (/context/i.test(reason)) return "context_limit";
      return "unavailable";
    }
    if (event.type === "agent_provider_attempt") {
      const payload = event.payload as { status?: unknown; reason?: unknown };
      if (payload.status === "quota_exhausted") return "quota_exhausted";
      if (payload.status === "unavailable") return "unavailable";
    }
  }
  return "unavailable";
}

function capabilitiesFor(step: string): string[] {
  const normalized = step.toLowerCase();
  if (normalized.includes("review")) return ["reasoning", "review"];
  if (normalized.includes("improv")) return ["reasoning", "coding"];
  if (normalized.includes("valid")) return ["reasoning", "validation"];
  if (normalized.includes("meta")) return ["reasoning", "synthesis"];
  return ["reasoning", "coding"];
}

/**
 * Prepares a safe recovery handoff from the latest checkpoint. It leases only
 * workers already registered with the scheduler and does not invoke a model.
 * Actual phase execution remains a separate, explicitly authorized operation.
 */
export async function recoverTask(
  store: TaskStore,
  scheduler: WorkerScheduler,
  taskId: string
): Promise<RecoveryResult> {
  const checkpoint = await getLatestTaskCheckpoint(store, taskId);
  if (!checkpoint) return { status: "not_recoverable", reason: "No valid checkpoint exists." };
  if (checkpoint.status === "completed") return { status: "completed", reason: "Task is already complete." };

  const events = await store.getEvents(taskId);
  const last = events.at(-1);
  if (last?.type === "task_completed" || last?.type === "task_failed") {
    return { status: "not_recoverable", reason: "Task has a terminal event; recovery requires an explicit new task." };
  }
  const reason = recoveryReason(events);
  const excludedWorkerIds = events
    .filter(event => event.type === "provider_quota_exhausted")
    .map(event => String((event.payload as { workerId?: unknown }).workerId ?? ""))
    .filter(Boolean);
  const leaseResult = await scheduler.acquire({
    taskId,
    requiredCapabilities: capabilitiesFor(checkpoint.currentStep),
    idempotencyKey: `recovery:${taskId}:${checkpoint.revision}`,
    maxAttempts: 3,
    budgetMode: checkpoint.budget.mode,
    maxSpend: checkpoint.budget.maxSpend,
    spent: checkpoint.budget.spent,
    currency: checkpoint.budget.currency,
    excludeWorkerIds: excludedWorkerIds
  });
  if (leaseResult.status === "already_active" && leaseResult.lease) {
    return { status: "already_leased", lease: leaseResult.lease, checkpointRevision: checkpoint.revision };
  }
  if (leaseResult.status !== "leased" || !leaseResult.lease) {
    return {
      status: "blocked",
      reason: leaseResult.status === "retry_exhausted" ? "Recovery attempt limit exhausted." : "No authorized worker can resume this checkpoint under the current policy.",
      rejectedWorkers: leaseResult.rejectedWorkers
    };
  }
  const worker = scheduler.getWorker(leaseResult.lease.workerId);
  if (!worker) {
    await scheduler.fail(leaseResult.lease.leaseId, "worker_descriptor_missing");
    return { status: "blocked", reason: "Leased worker descriptor disappeared; no provider call was made.", rejectedWorkers: [] };
  }
  const handoff = await handoffTask(store, taskId, worker.id, reason);
  const resumed = await resumeTask(store, handoff, worker.provider, worker.model);
  return {
    status: "prepared",
    checkpoint: resumed,
    lease: leaseResult.lease,
    execution: "not_started",
    nextAction: resumed.nextAction
  };
}
