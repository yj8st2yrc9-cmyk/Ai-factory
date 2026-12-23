import { randomUUID } from "node:crypto";
import type { TaskStore } from "./task-store.js";

export interface SchedulerWorker {
  id: string;
  provider: string;
  model: string;
  capabilities: string[];
  enabled: boolean;
  availability: "available" | "unavailable" | "unknown" | "quota_exhausted";
  costStatus: "free_verified" | "operator_attested_zero_cost" | "paid" | "unknown";
  estimatedCost?: number;
  currency?: string;
  maxConcurrency: number;
}
export interface WorkerLease {
  leaseId: string;
  taskId: string;
  workerId: string;
  idempotencyKey: string;
  attempt: number;
  leasedAt: string;
  leasedUntil: string;
  status: "active" | "completed" | "failed" | "expired";
}
export interface AcquireLeaseRequest {
  taskId: string;
  requiredCapabilities: string[];
  idempotencyKey: string;
  leaseDurationMs?: number;
  maxAttempts?: number;
  budgetMode: "zero_cost" | "capped";
  maxSpend: number;
  spent: number;
  currency: string;
  excludeWorkerIds?: string[];
}
export interface AcquireLeaseResult {
  status: "leased" | "already_active" | "retry_exhausted" | "no_eligible_worker" | "task_terminal";
  lease?: WorkerLease;
  eligibleWorkers: string[];
  rejectedWorkers: Array<{ workerId: string; reason: string }>;
}
const DEFAULT_LEASE_MS = 5 * 60_000;
const DEFAULT_MAX_ATTEMPTS = 3;

function validateRequest(input: AcquireLeaseRequest): void {
  if (!input.taskId.trim() || !input.idempotencyKey.trim()) throw new Error("taskId and idempotencyKey are required");
  if (!input.requiredCapabilities.length || input.requiredCapabilities.some(value => !value.trim())) throw new Error("requiredCapabilities are required");
  if (!input.currency.trim()) throw new Error("currency is required");
  if (input.excludeWorkerIds && (!Array.isArray(input.excludeWorkerIds) || input.excludeWorkerIds.some(id => typeof id !== "string" || !id.trim()))) throw new Error("excludeWorkerIds must contain non-empty worker IDs");
  if (!Number.isFinite(input.maxSpend) || !Number.isFinite(input.spent) || input.maxSpend < 0 || input.spent < 0 || input.spent > input.maxSpend) throw new Error("invalid budget");
  if (input.budgetMode === "zero_cost" && input.maxSpend !== 0) throw new Error("zero_cost mode requires maxSpend=0");
  if (input.budgetMode === "capped" && input.spent >= input.maxSpend) throw new Error("spend ceiling exhausted");
  const duration = input.leaseDurationMs ?? DEFAULT_LEASE_MS;
  if (!Number.isInteger(duration) || duration < 1_000 || duration > 24 * 60 * 60_000) throw new Error("leaseDurationMs must be between 1 second and 24 hours");
  const attempts = input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 10) throw new Error("maxAttempts must be between 1 and 10");
}
function leaseFrom(event: { payload: unknown }): WorkerLease {
  return (event.payload as { lease: WorkerLease }).lease;
}
function latestLease(events: Array<{ type: string; payload: unknown }>): WorkerLease | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    if (["worker_lease_created", "worker_lease_completed", "worker_lease_failed"].includes(events[i].type)) return leaseFrom(events[i]);
  }
  return undefined;
}

/**
 * Event-sourced, provider-neutral lease scheduler. It coordinates work but never
 * creates provider credentials, spends money, or executes model calls.
 */
export class WorkerScheduler {
  private acquireQueue: Promise<void> = Promise.resolve();
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    let result: T | undefined;
    const operation = this.acquireQueue.then(async () => { result = await work(); });
    this.acquireQueue = operation.then(() => undefined, () => undefined);
    return operation.then(() => result!);
  }
  constructor(
    private readonly store: TaskStore,
    private readonly workers: SchedulerWorker[],
    private readonly now: () => number = () => Date.now()
  ) {
    const ids = workers.map(worker => worker.id);
    if (ids.some(id => !id.trim()) || new Set(ids).size !== ids.length) throw new Error("worker IDs must be non-empty and unique");
  }

  async hasActiveLease(taskId: string, workerId: string): Promise<boolean> {
    if (!taskId.trim() || !workerId.trim()) return false;
    const events = await this.store.getEvents(taskId);
    const lease = latestLease(events);
    return Boolean(lease && lease.status === "active" && lease.workerId === workerId && Date.parse(lease.leasedUntil) > this.now());
  }

  getWorker(workerId: string): SchedulerWorker | undefined {
    const worker = this.workers.find(item => item.id === workerId);
    return worker ? structuredClone(worker) : undefined;
  }

  async acquire(input: AcquireLeaseRequest): Promise<AcquireLeaseResult> {
    return this.exclusive(() => this.acquireLocked(input));
  }
  private async acquireLocked(input: AcquireLeaseRequest): Promise<AcquireLeaseResult> {
    validateRequest(input);
    const summaries = await this.store.listTasks();
    const histories = await Promise.all(summaries.map(summary => this.store.getEvents(summary.taskId)));
    const taskEvents = await this.store.getEvents(input.taskId);
    const current = latestLease(taskEvents);
    const lastTaskEvent = taskEvents.at(-1);
    if (lastTaskEvent && ["task_completed", "task_failed"].includes(lastTaskEvent.type)) {
      return { status: "task_terminal", eligibleWorkers: [], rejectedWorkers: [] };
    }
    const now = this.now();
    if (current?.status === "active" && Date.parse(current.leasedUntil) > now) {
      return { status: "already_active", lease: current, eligibleWorkers: [], rejectedWorkers: [] };
    }
    const duplicate = histories.flat().some(event => {
      if (event.type !== "worker_lease_created") return false;
      const lease = leaseFrom(event);
      return lease.idempotencyKey === input.idempotencyKey && lease.taskId === input.taskId;
    });
    if (duplicate) throw new Error("idempotencyKey has already been used for this task");
    const attempts = taskEvents.filter(event => event.type === "worker_lease_created").length;
    const maxAttempts = input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    if (attempts >= maxAttempts) {
      if (!taskEvents.some(event => event.type === "worker_dead_letter")) {
        await this.store.appendEvent({ taskId: input.taskId, type: "worker_dead_letter", payload: { reason: "max_attempts_exhausted", attempts, maxAttempts } });
      }
      return { status: "retry_exhausted", eligibleWorkers: [], rejectedWorkers: [] };
    }
    const active = histories.flatMap(events => {
      const lease = latestLease(events);
      return lease?.status === "active" && Date.parse(lease.leasedUntil) > now ? [lease] : [];
    });
    const rejectedWorkers: AcquireLeaseResult["rejectedWorkers"] = [];
    const candidates = this.workers.filter(worker => {
      let reason = "";
      if (input.excludeWorkerIds?.includes(worker.id)) reason = "excluded_after_provider_failure";
      else if (!worker.enabled) reason = "disabled";
      else if (worker.availability !== "available") reason = worker.availability;
      else if (input.budgetMode === "zero_cost" && !["free_verified", "operator_attested_zero_cost"].includes(worker.costStatus)) reason = "not_verified_zero_cost";
      else if (worker.costStatus === "unknown") reason = "unknown_cost_blocked";
      else if (worker.costStatus === "paid" && (input.budgetMode !== "capped" || !Number.isFinite(worker.estimatedCost) || (worker.estimatedCost ?? -1) < 0 || !worker.currency || worker.currency !== input.currency || input.spent + (worker.estimatedCost ?? Infinity) > input.maxSpend)) reason = "paid_cost_unverified_or_over_budget";
      else if (input.requiredCapabilities.some(capability => !worker.capabilities.includes(capability))) reason = "missing_capability";
      else if (!Number.isInteger(worker.maxConcurrency) || worker.maxConcurrency < 1) reason = "invalid_capacity";
      else if (active.filter(lease => lease.workerId === worker.id).length >= worker.maxConcurrency) reason = "capacity_exhausted";
      if (reason) rejectedWorkers.push({ workerId: worker.id, reason });
      return !reason;
    }).sort((a, b) => active.filter(lease => lease.workerId === a.id).length - active.filter(lease => lease.workerId === b.id).length || a.id.localeCompare(b.id));
    if (!candidates.length) return { status: "no_eligible_worker", eligibleWorkers: [], rejectedWorkers };
    const worker = candidates[0];
    const leasedAt = new Date(now).toISOString();
    const lease: WorkerLease = {
      leaseId: randomUUID(), taskId: input.taskId, workerId: worker.id,
      idempotencyKey: input.idempotencyKey, attempt: attempts + 1,
      leasedAt, leasedUntil: new Date(now + (input.leaseDurationMs ?? DEFAULT_LEASE_MS)).toISOString(),
      status: "active"
    };
    await this.store.appendEvent({ taskId: input.taskId, type: "worker_lease_created", payload: { lease } });
    return { status: "leased", lease, eligibleWorkers: candidates.map(item => item.id), rejectedWorkers };
  }

  async complete(leaseId: string): Promise<WorkerLease> {
    return this.transition(leaseId, "completed");
  }
  async fail(leaseId: string, reason: string, maxAttempts = DEFAULT_MAX_ATTEMPTS): Promise<WorkerLease> {
    if (!reason.trim()) throw new Error("failure reason is required");
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) throw new Error("maxAttempts must be between 1 and 10");
    const lease = await this.transition(leaseId, "failed", reason);
    const events = await this.store.getEvents(lease.taskId);
    const attempts = events.filter(event => event.type === "worker_lease_created").length;
    if (attempts >= maxAttempts) {
      await this.store.appendEvent({ taskId: lease.taskId, type: "worker_dead_letter", payload: { reason: "max_attempts_exhausted", attempts, maxAttempts, lastError: reason } });
    } else {
      await this.store.appendEvent({ taskId: lease.taskId, type: "worker_retry_scheduled", payload: { failedLeaseId: lease.leaseId, nextAttempt: attempts + 1, reason } });
    }
    return lease;
  }
  async recoverExpired(): Promise<WorkerLease[]> {
    return this.exclusive(() => this.recoverExpiredLocked());
  }
  private async recoverExpiredLocked(): Promise<WorkerLease[]> {
    const recovered: WorkerLease[] = [];
    const now = this.now();
    for (const summary of await this.store.listTasks()) {
      const events = await this.store.getEvents(summary.taskId);
      const lease = latestLease(events);
      if (lease?.status !== "active" || Date.parse(lease.leasedUntil) > now) continue;
      const expired = { ...lease, status: "expired" as const };
      await this.store.appendEvent({ taskId: lease.taskId, type: "worker_lease_failed", payload: { lease: expired, reason: "lease_expired" } });
      const attempts = events.filter(event => event.type === "worker_lease_created").length;
      if (attempts >= DEFAULT_MAX_ATTEMPTS) {
        await this.store.appendEvent({ taskId: lease.taskId, type: "worker_dead_letter", payload: { reason: "max_attempts_exhausted", attempts, maxAttempts: DEFAULT_MAX_ATTEMPTS } });
      } else {
        await this.store.appendEvent({ taskId: lease.taskId, type: "worker_retry_scheduled", payload: { failedLeaseId: lease.leaseId, nextAttempt: attempts + 1, reason: "lease_expired" } });
      }
      recovered.push(expired);
    }
    return recovered;
  }
  private async transition(leaseId: string, status: "completed" | "failed", reason?: string): Promise<WorkerLease> {
    return this.exclusive(() => this.transitionLocked(leaseId, status, reason));
  }
  private async transitionLocked(leaseId: string, status: "completed" | "failed", reason?: string): Promise<WorkerLease> {
    if (!leaseId.trim()) throw new Error("leaseId is required");
    for (const summary of await this.store.listTasks()) {
      const events = await this.store.getEvents(summary.taskId);
      const lease = latestLease(events);
      if (lease?.leaseId !== leaseId) continue;
      if (lease.status !== "active") throw new Error("lease is not active");
      const updated = { ...lease, status };
      await this.store.appendEvent({ taskId: lease.taskId, type: status === "completed" ? "worker_lease_completed" : "worker_lease_failed", payload: { lease: updated, ...(reason ? { reason } : {}) } });
      return updated;
    }
    throw new Error("lease not found");
  }
}
