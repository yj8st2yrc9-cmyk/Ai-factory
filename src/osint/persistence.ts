import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  InMemoryOsintCaseStore, OsintCaseState, type CaseChange, type CaseMutation,
  type OsintCaseDraft, type OsintCollectionMethod
} from "./cases.js";
import type { OsintEvidenceInput } from "./evidence.js";

interface JournalEvent extends CaseChange {
  previousHash: string;
  hash: string;
}

const EMPTY_HASH = "0".repeat(64);

function digest(event: Omit<JournalEvent, "hash">): string {
  return createHash("sha256").update(JSON.stringify(event), "utf8").digest("hex");
}

export class OsintStorageError extends Error {}

function replay(state: OsintCaseState, event: CaseChange, line: number): void {
  // Re-run the same transition rules as a live request. Older journals carry
  // only created/approved/revoked snapshots and use the same hash format.
  let command: CaseMutation;
  switch (event.action) {
    case "created": command = { action: "created", draft: event.snapshot }; break;
    case "approved": command = { action: "approved", caseId: event.caseId }; break;
    case "revoked": command = { action: "revoked", caseId: event.caseId, reason: event.reason ?? "" }; break;
    case "evidence_added": command = { action: "evidence_added", input: event.evidence! }; break;
    default: throw new OsintStorageError("OSINT_JOURNAL_INVALID_ACTION_LINE_" + line);
  }
  try {
    if (typeof event.id !== "string" || !event.id.trim()) throw new Error();
    const change = state.prepare(command, event.actor, event.at, event.id);
    if (!isDeepStrictEqual(change, event)) throw new Error();
    state.apply(change);
  } catch {
    throw new OsintStorageError("OSINT_JOURNAL_INVALID_EVENT_LINE_" + line);
  }
}

/** Single writer. No state is visible until the full chain validates or a write syncs. */
export class JsonlOsintCaseRepository {
  readonly filePath: string;
  private state?: OsintCaseState;
  private lastHash = EMPTY_HASH;
  private bytes = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    if (!filePath.trim()) throw new Error("OSINT_STORE_PATH_REQUIRED");
    this.filePath = resolve(filePath);
  }

  private async load(): Promise<OsintCaseState> {
    await mkdir(dirname(this.filePath), { recursive: true, mode: 0o700 });
    let raw = "";
    try {
      raw = await readFile(this.filePath, { encoding: "utf8", flag: constants.O_RDONLY | constants.O_NOFOLLOW });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const state = new OsintCaseState();
    let previousHash = EMPTY_HASH;
    if (raw && !raw.endsWith("\n")) throw new OsintStorageError("OSINT_JOURNAL_INCOMPLETE_TAIL");
    const lines = raw.split(/\r?\n/);
    lines.pop(); // only the final newline is optional for an empty file
    for (const [index, line] of lines.entries()) {
      let event: JournalEvent;
      try {
        event = JSON.parse(line);
        if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error();
      } catch {
        throw new OsintStorageError("OSINT_JOURNAL_INVALID_JSON_LINE_" + (index + 1));
      }
      const { hash, ...base } = event;
      if (base.previousHash !== previousHash || digest(base) !== hash) {
        throw new OsintStorageError("OSINT_JOURNAL_HASH_CHAIN_INVALID_LINE_" + (index + 1));
      }
      const { previousHash: _previous, ...change } = base;
      replay(state, change, index + 1);
      previousHash = hash;
    }
    this.lastHash = previousHash;
    this.bytes = Buffer.byteLength(raw);
    this.state = state;
    return state;
  }

  private serialized<T>(run: (state: OsintCaseState) => T | Promise<T>): Promise<T> {
    const operation = this.queue.then(async () => {
      let state: OsintCaseState;
      try { state = this.state ?? await this.load(); }
      catch (error) {
        if (error instanceof OsintStorageError) throw error;
        throw new OsintStorageError("OSINT_STORE_READ_FAILED");
      }
      return run(state);
    });
    this.queue = operation.then(() => undefined, () => undefined);
    return operation;
  }

  private record(command: CaseMutation, actor: string, now?: string): Promise<CaseChange> {
    const input = structuredClone(command);
    return this.serialized(async state => {
      // Validate inside the queue so that an earlier revoke or insert is visible.
      const change = state.prepare(input, actor, now);
      const base = { ...change, previousHash: this.lastHash };
      const event: JournalEvent = { ...base, hash: digest(base) };
      const line = JSON.stringify(event) + "\n";
      try {
        const flags = constants.O_APPEND | constants.O_CREAT | constants.O_WRONLY | constants.O_NOFOLLOW;
        const handle = await open(this.filePath, flags, 0o600);
        try {
          const stat = await handle.stat();
          if (!stat.isFile() || stat.size !== this.bytes) throw new Error();
          await handle.chmod(0o600);
          await handle.writeFile(line, "utf8");
          await handle.sync();
        } finally { await handle.close(); }
      } catch {
        // A failed sync/close might have left a partial tail. Revalidate before retrying.
        this.state = undefined;
        throw new OsintStorageError("OSINT_STORE_WRITE_FAILED");
      }
      state.apply(change);
      this.bytes += Buffer.byteLength(line);
      this.lastHash = event.hash;
      return change;
    });
  }

  async create(draft: OsintCaseDraft, actor: string, now?: string) {
    return (await this.record({ action: "created", draft }, actor, now)).snapshot;
  }

  async approve(caseId: string, actor: string, now?: string) {
    return (await this.record({ action: "approved", caseId }, actor, now)).snapshot;
  }

  async revoke(caseId: string, actor: string, reason: string, now?: string) {
    return (await this.record({ action: "revoked", caseId, reason }, actor, now)).snapshot;
  }

  async addEvidence(input: OsintEvidenceInput, actor: string, now?: string) {
    return (await this.record({ action: "evidence_added", input }, actor, now)).evidence!;
  }

  get(caseId: string) { return this.serialized(state => state.get(caseId)); }
  list() { return this.serialized(state => state.list()); }
  auditLog(caseId?: string) { return this.serialized(state => state.auditLog(caseId)); }
  listEvidence(caseId: string) { return this.serialized(state => state.listEvidence(caseId)); }
  canCollect(caseId: string, method: OsintCollectionMethod, targetDomain?: string, now?: string) {
    return this.serialized(state => state.canCollect(caseId, method, targetDomain, now));
  }
}

export type OsintCaseStore = InMemoryOsintCaseStore | JsonlOsintCaseRepository;

export function createOsintStore(path = process.env.EFFECTORY_OSINT_STORE_PATH): OsintCaseStore {
  if (!path) return new InMemoryOsintCaseStore();
  const taskPath = process.env.EFFECTORY_TASK_STORE_PATH;
  if (taskPath && resolve(taskPath) === resolve(path)) throw new Error("OSINT_STORE_MUST_BE_SEPARATE");
  return new JsonlOsintCaseRepository(path);
}
