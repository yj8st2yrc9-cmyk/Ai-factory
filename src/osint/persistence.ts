import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  createOsintCaseDraft,
  type OsintCase,
  type OsintCaseAuditEvent,
  type OsintCaseDraft,
  type OsintCollectionMethod
} from "./cases.js";

type JournalAction = "created" | "approved" | "revoked";
interface JournalEvent {
  id: string;
  caseId: string;
  action: JournalAction;
  actor: string;
  at: string;
  reason?: string;
  snapshot: OsintCase;
  previousHash: string;
  hash: string;
}
const EMPTY_HASH = "0".repeat(64);

function digest(event: Omit<JournalEvent, "hash">): string {
  return createHash("sha256").update(JSON.stringify(event), "utf8").digest("hex");
}
function clone<T>(value: T): T {
  return structuredClone(value);
}

/**
 * Append-only, hash-chained OSINT case journal.
 * This persists case metadata and authorization audit events only; it does not
 * persist collected evidence or invoke collection tools.
 */
export class JsonlOsintCaseRepository {
  readonly filePath: string;
  private readonly cases = new Map<string, OsintCase>();
  private readonly events: JournalEvent[] = [];
  private lastHash = EMPTY_HASH;
  private loaded = false;
  private loading?: Promise<void>;
  private queue: Promise<void> = Promise.resolve();

  constructor(filePath: string) {
    if (!filePath.trim()) throw new Error("OSINT_STORE_PATH_REQUIRED");
    this.filePath = resolve(filePath);
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      await mkdir(dirname(this.filePath), { recursive: true, mode: 0o700 });
      let raw = "";
      try { raw = await readFile(this.filePath, "utf8"); }
      catch (error) {
        if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
      }
      let previousHash = EMPTY_HASH;
      for (const [index, line] of raw.split(/\r?\n/).filter(Boolean).entries()) {
        let event: JournalEvent;
        try { event = JSON.parse(line) as JournalEvent; }
        catch { throw new Error("OSINT_JOURNAL_INVALID_JSON_LINE_" + (index + 1)); }
        const { hash, ...base } = event;
        if (event.previousHash !== previousHash || digest(base) !== hash) {
          throw new Error("OSINT_JOURNAL_HASH_CHAIN_INVALID_LINE_" + (index + 1));
        }
        this.apply(event);
        previousHash = hash;
        this.events.push(event);
      }
      this.lastHash = previousHash;
      this.loaded = true;
    })();
    try { await this.loading; } finally { this.loading = undefined; }
  }

  private apply(event: JournalEvent): void {
    this.cases.set(event.caseId, clone(event.snapshot));
  }

  private async append(action: JournalAction, snapshot: OsintCase, actor: string, at: string, reason?: string): Promise<void> {
    const operation = this.queue.then(async () => {
      await this.ensureLoaded();
      const base = {
        id: randomUUID(), caseId: snapshot.id, action, actor, at,
        ...(reason ? { reason } : {}),
        snapshot: clone(snapshot),
        previousHash: this.lastHash
      };
      const event: JournalEvent = { ...base, hash: digest(base) };
      const handle = await open(this.filePath, "a", 0o600);
      try {
        await handle.chmod(0o600);
        await handle.writeFile(JSON.stringify(event) + "\n", "utf8");
        await handle.sync();
      } finally { await handle.close(); }
      this.apply(event);
      this.events.push(event);
      this.lastHash = event.hash;
    });
    this.queue = operation.then(() => undefined, () => undefined);
    await operation;
  }

  async create(input: OsintCaseDraft, actor: string, now = new Date().toISOString()): Promise<OsintCase> {
    await this.ensureLoaded();
    if (this.cases.has(input.id)) throw new Error("OSINT_CASE_ALREADY_EXISTS");
    if (!actor.trim()) throw new Error("OSINT_ACTOR_REQUIRED");
    const value = createOsintCaseDraft(input, now);
    await this.append("created", value, actor, now);
    return clone(value);
  }

  async approve(caseId: string, actor: string, now = new Date().toISOString()): Promise<OsintCase> {
    await this.ensureLoaded();
    const current = this.cases.get(caseId);
    if (!current) throw new Error("OSINT_CASE_NOT_FOUND");
    if (current.status !== "draft") throw new Error("OSINT_CASE_NOT_DRAFT");
    if (!actor.trim()) throw new Error("OSINT_ACTOR_REQUIRED");
    if (Date.parse(current.expiresAt) <= Date.parse(now)) throw new Error("OSINT_CASE_EXPIRED");
    const value = { ...clone(current), status: "approved" as const, approvedAt: now, approvedBy: actor };
    await this.append("approved", value, actor, now, "Explicit operator approval");
    return clone(value);
  }

  async revoke(caseId: string, actor: string, reason: string, now = new Date().toISOString()): Promise<OsintCase> {
    await this.ensureLoaded();
    const current = this.cases.get(caseId);
    if (!current) throw new Error("OSINT_CASE_NOT_FOUND");
    if (current.status !== "approved") throw new Error("OSINT_CASE_NOT_APPROVED");
    if (!actor.trim() || !reason.trim()) throw new Error("OSINT_REVOCATION_DETAILS_REQUIRED");
    const value = {
      ...clone(current), status: "revoked" as const, revokedAt: now,
      revokedBy: actor, revocationReason: reason.trim()
    };
    await this.append("revoked", value, actor, now, reason.trim());
    return clone(value);
  }

  async get(caseId: string): Promise<OsintCase | undefined> {
    await this.ensureLoaded();
    await this.queue;
    const value = this.cases.get(caseId);
    return value ? clone(value) : undefined;
  }

  async list(): Promise<OsintCase[]> {
    await this.ensureLoaded();
    await this.queue;
    return [...this.cases.values()].map(clone);
  }

  async auditLog(caseId?: string): Promise<OsintCaseAuditEvent[]> {
    await this.ensureLoaded();
    await this.queue;
    return this.events.filter(event => !caseId || event.caseId === caseId).map(event => ({
      id: event.id, caseId: event.caseId, action: event.action,
      actor: event.actor, at: event.at, ...(event.reason ? { reason: event.reason } : {})
    }));
  }

  async canCollect(caseId: string, method: OsintCollectionMethod, targetDomain?: string, now = new Date().toISOString()): Promise<boolean> {
    await this.ensureLoaded();
    await this.queue;
    const value = this.cases.get(caseId);
    if (!value || value.status !== "approved" || Date.parse(value.expiresAt) <= Date.parse(now)) return false;
    if (!value.allowedMethods.includes(method)) return false;
    if (value.subjectType === "domain" || value.allowedDomains.length > 0) {
      if (!targetDomain) return false;
      const normalized = targetDomain.trim().toLowerCase().replace(/\.$/, "");
      if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(normalized)) return false;
      if (!value.allowedDomains.some(allowed => normalized === allowed || normalized.endsWith("." + allowed))) return false;
    }
    return true;
  }
}
