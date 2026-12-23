import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export type TaskEventType =
  | "task_created"
  | "participant_selection"
  | "tool_selection"
  | "generation_results_recorded"
  | "peer_review_results_recorded"
  | "post_improvement_review_results_recorded"
  | "improvement_results_recorded"
  | "meta_decision_completed"
  | "validation_completed"
  | "evidence_references_extracted"
  | "phase_status"
  | "task_completed"
  | "task_interrupted"
  | "task_failed"
  | "checkpoint_saved"
  | "worker_handoff"
  | "worker_resumed"
  | "provider_quota_exhausted"
  | "worker_lease_created"
  | "worker_lease_completed"
  | "worker_lease_failed"
  | "worker_retry_scheduled"
  | "worker_dead_letter"
  | "agent_execution_started"
  | "agent_provider_attempt"
  | "agent_output_recorded"
  | "agent_execution_blocked"
  | "phase_replay_started"
  | "phase_replay_output_recorded"
  | "phase_replay_blocked";

export interface TaskEventInput {
  taskId: string;
  type: TaskEventType;
  payload: unknown;
}
export interface TaskEventRecord extends TaskEventInput {
  id: string;
  occurredAt: string;
  previousHash: string;
  hash: string;
}
export interface TaskSummary {
  taskId: string;
  eventCount: number;
  createdAt: string;
  updatedAt: string;
  lastEventType: TaskEventType;
}
export interface TaskStore {
  appendEvent(input: TaskEventInput): Promise<TaskEventRecord>;
  getEvents(taskId: string): Promise<TaskEventRecord[]>;
  listTasks(): Promise<TaskSummary[]>;
}

const EMPTY_HASH = "0".repeat(64);
const MAX_EVENT_BYTES = 1_000_000;
const SECRET_FIELD = /(api.?key|password|secret|access.?token|refresh.?token|authorization|credential)/i;

function redactString(value: string): string {
  return value
    .replace(/(api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|authorization)\s*[:=]\s*["']?[^"'\s,;]+/gi, "$1=[REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/\bsk-[A-Za-z0-9]{12,}\b/g, "[REDACTED_KEY]");
}

function sanitize(value: unknown, key = ""): unknown {
  if (SECRET_FIELD.test(key)) return "[REDACTED]";
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.map(item => sanitize(item));
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
      output[childKey] = sanitize(childValue, childKey);
    }
    return output;
  }
  if (value === null || ["number", "boolean"].includes(typeof value)) return value;
  return String(value);
}

function hashEvent(base: Omit<TaskEventRecord, "hash">): string {
  return createHash("sha256").update(JSON.stringify(base), "utf8").digest("hex");
}
function makeRecord(input: TaskEventInput, previousHash: string): TaskEventRecord {
  if (!input.taskId.trim()) throw new Error("taskId is required");
  const payload = sanitize(input.payload);
  const base = {
    id: randomUUID(),
    taskId: input.taskId,
    type: input.type,
    occurredAt: new Date().toISOString(),
    payload,
    previousHash
  };
  const bytes = Buffer.byteLength(JSON.stringify(base), "utf8");
  if (bytes > MAX_EVENT_BYTES) throw new Error("Task event exceeds the 1 MB storage limit");
  return { ...base, hash: hashEvent(base) };
}
function verifyRecord(record: TaskEventRecord, expectedPreviousHash: string): boolean {
  if (record.previousHash !== expectedPreviousHash) return false;
  const { hash, ...base } = record;
  return hashEvent(base) === hash;
}

abstract class BaseTaskStore implements TaskStore {
  protected events: TaskEventRecord[] = [];
  protected lastHash = EMPTY_HASH;
  private queue: Promise<void> = Promise.resolve();

  protected abstract persist(record: TaskEventRecord): Promise<void>;

  async appendEvent(input: TaskEventInput): Promise<TaskEventRecord> {
    let created: TaskEventRecord | undefined;
    const operation = this.queue.then(async () => {
      const record = makeRecord(input, this.lastHash);
      await this.persist(record);
      this.events.push(record);
      this.lastHash = record.hash;
      created = record;
    });
    this.queue = operation.then(() => undefined, () => undefined);
    await operation;
    return structuredClone(created!);
  }

  async getEvents(taskId: string): Promise<TaskEventRecord[]> {
    await this.queue;
    return this.events.filter(event => event.taskId === taskId).map(event => structuredClone(event));
  }

  async listTasks(): Promise<TaskSummary[]> {
    await this.queue;
    const grouped = new Map<string, TaskEventRecord[]>();
    for (const event of this.events) {
      const group = grouped.get(event.taskId) ?? [];
      group.push(event);
      grouped.set(event.taskId, group);
    }
    return [...grouped.entries()].map(([taskId, items]) => ({
      taskId,
      eventCount: items.length,
      createdAt: items[0].occurredAt,
      updatedAt: items[items.length - 1].occurredAt,
      lastEventType: items[items.length - 1].type
    })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.taskId.localeCompare(b.taskId));
  }

  protected load(records: TaskEventRecord[]): void {
    let previousHash = EMPTY_HASH;
    const verified: TaskEventRecord[] = [];
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      if (!verifyRecord(record, previousHash)) throw new Error("Task event hash-chain verification failed at line " + (index + 1));
      verified.push(record);
      previousHash = record.hash;
    }
    this.events = verified;
    this.lastHash = previousHash;
  }
}

export class InMemoryTaskStore extends BaseTaskStore {
  protected async persist(_record: TaskEventRecord): Promise<void> {
    // In-memory mode intentionally does not claim durability across process restarts.
  }
}

export class JsonlTaskStore extends BaseTaskStore {
  readonly filePath: string;
  private loaded = false;
  private loading?: Promise<void>;
  constructor(filePath: string) {
    super();
    if (!filePath.trim()) throw new Error("A task-store file path is required");
    this.filePath = resolve(filePath);
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      await mkdir(dirname(this.filePath), { recursive: true, mode: 0o700 });
      try {
        const raw = await readFile(this.filePath, "utf8");
        const lines = raw.split(/\r?\n/).filter(Boolean);
        const records = lines.map((line, index) => {
          try { return JSON.parse(line) as TaskEventRecord; }
          catch { throw new Error("Invalid task event JSON at line " + (index + 1)); }
        });
        this.load(records);
      } catch (error) {
        if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
      }
      this.loaded = true;
    })();
    try {
      await this.loading;
    } finally {
      this.loading = undefined;
    }
  }

  protected async persist(record: TaskEventRecord): Promise<void> {
    await this.ensureLoaded();
    const handle = await open(this.filePath, "a", 0o600);
    try {
      await handle.chmod(0o600);
      await handle.writeFile(JSON.stringify(record) + "\n", "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
  }

  override async appendEvent(input: TaskEventInput): Promise<TaskEventRecord> {
    await this.ensureLoaded();
    return super.appendEvent(input);
  }
  override async getEvents(taskId: string): Promise<TaskEventRecord[]> {
    await this.ensureLoaded();
    return super.getEvents(taskId);
  }
  override async listTasks(): Promise<TaskSummary[]> {
    await this.ensureLoaded();
    return super.listTasks();
  }
}

let singleton: TaskStore | undefined;
/** File persistence is opt-in. Without a path, task history is memory-only. */
export function getTaskStore(): TaskStore {
  if (!singleton) {
    const path = process.env.EFFECTORY_TASK_STORE_PATH;
    singleton = path ? new JsonlTaskStore(path) : new InMemoryTaskStore();
  }
  return singleton;
}


/**
 * Marks non-terminal task histories as interrupted after process startup.
 * Recovery is idempotent and deliberately does not replay provider operations.
 */
export async function recoverInterruptedTasks(store: TaskStore): Promise<string[]> {
  const recovered: string[] = [];
  const summaries = await store.listTasks();
  for (const summary of summaries) {
    const events = await store.getEvents(summary.taskId);
    const lastEvent = events[events.length - 1];
    if (!lastEvent || ["task_completed", "task_failed", "task_interrupted"].includes(lastEvent.type)) continue;
    await store.appendEvent({
      taskId: summary.taskId,
      type: "task_interrupted",
      payload: {
        reason: "The previous process ended before a terminal task event was recorded.",
        previousEventType: lastEvent.type,
        automaticResume: false
      }
    });
    recovered.push(summary.taskId);
  }
  return recovered;
}
