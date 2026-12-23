import type { TaskEventRecord, TaskStore } from "./task-store.js";

export type ContinuityStatus = "in_progress" | "blocked" | "completed";
export interface TaskCheckpoint {
  schemaVersion: 1;
  taskId: string;
  revision: number;
  objective: string;
  acceptanceCriteria: string[];
  currentStep: string;
  completedSteps: string[];
  pendingSteps: string[];
  decisions: Array<{ decision: string; rationale: string; evidence: string[] }>;
  assumptions: string[];
  artifacts: Array<{ name: string; uri: string; sha256?: string }>;
  changedFiles: string[];
  tests: Array<{ name: string; status: "passed" | "failed" | "not_run"; details?: string }>;
  openRisks: string[];
  permissions: string[];
  budget: { mode: "zero_cost" | "capped"; maxSpend: number; currency: string; spent: number };
  providerState: { workerId: string; agentId?: string; provider: string; model: string; status: "available" | "quota_exhausted" | "rate_limited" | "unavailable" };
  status: ContinuityStatus;
  nextAction: string;
  updatedAt: string;
}
export interface HandoffResult {
  checkpoint: TaskCheckpoint;
  fromWorker: string;
  toWorker: string;
  reason: "quota_exhausted" | "rate_limited" | "context_limit" | "unavailable" | "manual";
}
const MAX_TEXT = 20_000;
function required(value: string, field: string): void {
  if (typeof value !== "string" || !value.trim() || value.length > MAX_TEXT) throw new Error(field + " is required and must be <= 20000 characters");
}
function validateCheckpoint(value: TaskCheckpoint): void {
  if (!value || value.schemaVersion !== 1) throw new Error("unsupported checkpoint schemaVersion");
  required(value.taskId, "taskId"); required(value.objective, "objective");
  required(value.currentStep, "currentStep"); required(value.nextAction, "nextAction");
  if (!Number.isInteger(value.revision) || value.revision < 1) throw new Error("revision must be a positive integer");
  if (!Array.isArray(value.completedSteps) || !Array.isArray(value.pendingSteps) || !Array.isArray(value.acceptanceCriteria)) throw new Error("checkpoint step and criteria lists are required");
  if (!value.providerState?.workerId || !value.providerState.provider || !value.providerState.model) throw new Error("providerState identity is required");
  if (!value.budget || !["zero_cost", "capped"].includes(value.budget.mode) || !Number.isFinite(value.budget.maxSpend) || !Number.isFinite(value.budget.spent) || value.budget.maxSpend < 0 || value.budget.spent < 0 || value.budget.spent > value.budget.maxSpend) throw new Error("invalid budget policy or spend");
  if (value.budget.mode === "zero_cost" && value.budget.maxSpend !== 0) throw new Error("zero_cost mode must have maxSpend=0");
}
function payload<T>(event: TaskEventRecord): T { return event.payload as T; }

export async function saveTaskCheckpoint(store: TaskStore, checkpoint: TaskCheckpoint): Promise<TaskCheckpoint> {
  validateCheckpoint(checkpoint);
  const events = await store.getEvents(checkpoint.taskId);
  const previous = [...events].reverse().find(event => event.type === "checkpoint_saved");
  if (previous) {
    const prior = payload<{ checkpoint: TaskCheckpoint }>(previous).checkpoint;
    if (checkpoint.revision !== prior.revision + 1) throw new Error("checkpoint revision must increment by exactly one");
  } else if (checkpoint.revision !== 1) throw new Error("first checkpoint revision must be 1");
  const saved = { ...structuredClone(checkpoint), updatedAt: new Date().toISOString() };
  await store.appendEvent({ taskId: checkpoint.taskId, type: "checkpoint_saved", payload: { checkpoint: saved } });
  return saved;
}
export async function getLatestTaskCheckpoint(store: TaskStore, taskId: string): Promise<TaskCheckpoint | null> {
  const events = await store.getEvents(taskId);
  const event = [...events].reverse().find(item => item.type === "checkpoint_saved");
  if (!event) return null;
  const checkpoint = payload<{ checkpoint: TaskCheckpoint }>(event).checkpoint;
  validateCheckpoint(checkpoint);
  return structuredClone(checkpoint);
}
export async function handoffTask(store: TaskStore, taskId: string, toWorker: string, reason: HandoffResult["reason"]): Promise<HandoffResult> {
  required(toWorker, "toWorker");
  const checkpoint = await getLatestTaskCheckpoint(store, taskId);
  if (!checkpoint) throw new Error("no saved checkpoint available for handoff");
  if (checkpoint.status === "completed") throw new Error("completed task cannot be handed off");
  const fromWorker = checkpoint.providerState.workerId;
  if (fromWorker === toWorker) throw new Error("handoff target must differ from current worker");
  await store.appendEvent({ taskId, type: "worker_handoff", payload: { fromWorker, toWorker, reason, checkpointRevision: checkpoint.revision, nextAction: checkpoint.nextAction } });
  return { checkpoint, fromWorker, toWorker, reason };
}
export async function resumeTask(store: TaskStore, handoff: HandoffResult, provider: string, model: string): Promise<TaskCheckpoint> {
  required(provider, "provider"); required(model, "model");
  const latest = await getLatestTaskCheckpoint(store, handoff.checkpoint.taskId);
  if (!latest || latest.revision !== handoff.checkpoint.revision) throw new Error("checkpoint changed after handoff; create a fresh handoff");
  const resumed: TaskCheckpoint = {
    ...latest,
    revision: latest.revision + 1,
    providerState: { workerId: handoff.toWorker, ...(latest.providerState.agentId ? { agentId: latest.providerState.agentId } : {}), provider, model, status: "available" },
    status: "in_progress",
    updatedAt: new Date().toISOString()
  };
  const saved = await saveTaskCheckpoint(store, resumed);
  await store.appendEvent({ taskId: saved.taskId, type: "worker_resumed", payload: { fromWorker: handoff.fromWorker, workerId: handoff.toWorker, provider, model, resumedAtRevision: saved.revision, nextAction: saved.nextAction } });
  return saved;
}
export async function recordProviderQuotaExhausted(store: TaskStore, taskId: string, workerId: string, resetAt?: string): Promise<void> {
  required(workerId, "workerId");
  await store.appendEvent({ taskId, type: "provider_quota_exhausted", payload: { workerId, resetAt: resetAt ?? null, fallbackMustRespectProviderLimits: true } });
}
