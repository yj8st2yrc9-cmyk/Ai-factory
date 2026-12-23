import { randomUUID } from "node:crypto";
import { createOsintEvidence, type OsintEvidenceInput, type OsintEvidenceRecord } from "./evidence.js";

export type OsintSubjectType = "domain" | "organization" | "public_event" | "blockchain_address" | "owned_device";
export type OsintAuthorizationBasis = "owned_asset" | "explicit_permission" | "public_interest";
export type OsintCollectionMethod =
  | "passive_public_web"
  | "passive_dns"
  | "local_metadata"
  | "public_blockchain"
  | "defensive_threat_intel";

export interface OsintCaseDraft {
  id: string;
  title: string;
  purpose: string;
  subjectType: OsintSubjectType;
  subjectIdentifier: string;
  authorizationBasis: OsintAuthorizationBasis;
  authorizationEvidenceRef: string;
  allowedDomains: string[];
  allowedMethods: OsintCollectionMethod[];
  expiresAt: string;
}

export interface OsintCase extends OsintCaseDraft {
  status: "draft" | "approved" | "revoked";
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  revokedAt?: string;
  revokedBy?: string;
  revocationReason?: string;
}

export interface OsintCaseAuditEvent {
  id: string;
  caseId: string;
  action: "created" | "approved" | "revoked" | "evidence_added";
  evidenceId?: string;
  actor: string;
  at: string;
  reason?: string;
}

const METHODS = new Set<OsintCollectionMethod>([
  "passive_public_web", "passive_dns", "local_metadata", "public_blockchain", "defensive_threat_intel"
]);
const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,127}$/;

function normalizeDomain(value: string): string {
  if (typeof value !== "string") throw new Error("OSINT_DOMAIN_SCOPE_INVALID");
  const domain = value.trim().toLowerCase().replace(/\.$/, "");
  if (!DOMAIN_PATTERN.test(domain) || domain.endsWith(".localhost") || domain.endsWith(".local")) {
    throw new Error("OSINT_DOMAIN_SCOPE_INVALID");
  }
  return domain;
}

function validateSubject(subjectType: OsintSubjectType, value: string): string {
  if (typeof value !== "string" || !["domain", "organization", "public_event", "blockchain_address", "owned_device"].includes(subjectType)) {
    throw new Error("OSINT_SUBJECT_INVALID");
  }
  const subject = value.trim();
  if (!subject || subject.length > 200 || /[\r\n]/.test(subject)) throw new Error("OSINT_SUBJECT_INVALID");
  if (subjectType === "domain") return normalizeDomain(subject);
  if (subjectType === "blockchain_address" && !/^0x[a-fA-F0-9]{40}$/.test(subject) && !/^[13bc1][a-zA-Z0-9]{25,90}$/.test(subject)) {
    throw new Error("OSINT_BLOCKCHAIN_ADDRESS_INVALID");
  }
  if (subjectType === "owned_device" && !ID_PATTERN.test(subject)) throw new Error("OSINT_DEVICE_REFERENCE_INVALID");
  return subject;
}

function cloneCase(value: OsintCase): OsintCase {
  return { ...value, allowedDomains: [...value.allowedDomains], allowedMethods: [...value.allowedMethods] };
}

function validText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

export function createOsintCaseDraft(input: OsintCaseDraft, now = new Date().toISOString()): OsintCase {
  if (typeof input?.id !== "string" || !ID_PATTERN.test(input.id)) throw new Error("OSINT_CASE_ID_INVALID");
  if (!validText(input.title, 160)) throw new Error("OSINT_CASE_TITLE_INVALID");
  if (!validText(input.purpose, 1_000)) throw new Error("OSINT_CASE_PURPOSE_REQUIRED");
  if (!validText(input.authorizationEvidenceRef, 300)) throw new Error("OSINT_AUTHORIZATION_EVIDENCE_REQUIRED");
  if (!["owned_asset", "explicit_permission", "public_interest"].includes(input.authorizationBasis)) throw new Error("OSINT_AUTHORIZATION_BASIS_INVALID");
  const subjectIdentifier = validateSubject(input.subjectType, input.subjectIdentifier);
  if (!Array.isArray(input.allowedDomains)) throw new Error("OSINT_DOMAIN_SCOPE_INVALID");
  const allowedDomains = [...new Set(input.allowedDomains.map(normalizeDomain))];
  if (input.subjectType === "domain" && !allowedDomains.includes(subjectIdentifier)) {
    throw new Error("OSINT_TARGET_DOMAIN_MUST_BE_IN_SCOPE");
  }
  if (!Array.isArray(input.allowedMethods) || !input.allowedMethods.length || input.allowedMethods.some(method => !METHODS.has(method))) {
    throw new Error("OSINT_METHOD_NOT_ALLOWED");
  }
  if (input.subjectType === "owned_device" && input.authorizationBasis === "public_interest") {
    throw new Error("OSINT_DEVICE_REQUIRES_OWNERSHIP_OR_EXPLICIT_PERMISSION");
  }
  if (input.allowedMethods.includes("local_metadata") && input.authorizationBasis === "public_interest") {
    throw new Error("OSINT_LOCAL_METADATA_REQUIRES_OWNERSHIP_OR_EXPLICIT_PERMISSION");
  }
  if (typeof input.expiresAt !== "string" || !(Date.parse(input.expiresAt) > Date.parse(now))) {
    throw new Error("OSINT_CASE_EXPIRY_INVALID");
  }
  // HTTP input can include properties not present in the TypeScript type.
  return {
    id: input.id, title: input.title, purpose: input.purpose,
    subjectType: input.subjectType, subjectIdentifier,
    authorizationBasis: input.authorizationBasis,
    authorizationEvidenceRef: input.authorizationEvidenceRef,
    allowedDomains, allowedMethods: [...new Set(input.allowedMethods)],
    expiresAt: input.expiresAt, status: "draft", createdAt: now
  };
}

export type CaseMutation =
  | { action: "created"; draft: OsintCaseDraft }
  | { action: "approved"; caseId: string }
  | { action: "revoked"; caseId: string; reason: string }
  | { action: "evidence_added"; input: OsintEvidenceInput };

export interface CaseChange extends OsintCaseAuditEvent {
  snapshot: OsintCase;
  evidence?: OsintEvidenceRecord;
}

/** One set of rules for memory, disk and replay. Prepare never mutates the live state. */
export class OsintCaseState {
  private readonly cases = new Map<string, OsintCase>();
  private readonly events: OsintCaseAuditEvent[] = [];
  private readonly evidence = new Map<string, Map<string, OsintEvidenceRecord>>();

  prepare(command: CaseMutation, actor: string, at = new Date().toISOString(), id: string = randomUUID()): CaseChange {
    if (!validText(actor, 300)) throw new Error("OSINT_ACTOR_REQUIRED");
    if (typeof at !== "string" || !Number.isFinite(Date.parse(at))) throw new Error("OSINT_TIMESTAMP_INVALID");
    const audit = { id, actor, at, action: command.action };
    if (command.action === "created") {
      const snapshot = createOsintCaseDraft(command.draft, at);
      if (this.cases.has(snapshot.id)) throw new Error("OSINT_CASE_ALREADY_EXISTS");
      return { ...audit, caseId: snapshot.id, snapshot };
    }
    const caseId = command.action === "evidence_added" ? command.input?.caseId : command.caseId;
    const current = this.cases.get(caseId);
    if (!current) throw new Error("OSINT_CASE_NOT_FOUND");
    if (command.action === "approved") {
      if (current.status !== "draft") throw new Error("OSINT_CASE_NOT_DRAFT");
      if (!(Date.parse(current.expiresAt) > Date.parse(at))) throw new Error("OSINT_CASE_EXPIRED");
      const snapshot: OsintCase = { ...cloneCase(current), status: "approved", approvedAt: at, approvedBy: actor };
      return { ...audit, caseId, reason: "Explicit operator approval", snapshot };
    }
    if (current.status !== "approved") throw new Error("OSINT_CASE_NOT_APPROVED");
    if (command.action === "revoked") {
      if (!validText(command.reason, 1000)) throw new Error("OSINT_REVOCATION_DETAILS_REQUIRED");
      const reason = command.reason.trim();
      const snapshot: OsintCase = { ...cloneCase(current), status: "revoked", revokedAt: at, revokedBy: actor, revocationReason: reason };
      return { ...audit, caseId, reason, snapshot };
    }
    const evidence = createOsintEvidence(command.input);
    if (!current.allowedDomains.length || !this.canCollect(caseId, "passive_public_web", evidence.sourceHost, at)) {
      throw new Error("OSINT_EVIDENCE_OUT_OF_SCOPE");
    }
    if (this.evidence.get(caseId)?.has(evidence.contentHash)) throw new Error("OSINT_EVIDENCE_ALREADY_EXISTS");
    return { ...audit, caseId, snapshot: cloneCase(current), evidence, evidenceId: evidence.id };
  }

  apply(change: CaseChange): void {
    const { snapshot, evidence, ...audit } = change;
    this.cases.set(change.caseId, cloneCase(snapshot));
    if (evidence) {
      const records = this.evidence.get(change.caseId) ?? new Map<string, OsintEvidenceRecord>();
      records.set(evidence.contentHash, { ...evidence });
      this.evidence.set(change.caseId, records);
    }
    this.events.push(audit);
  }

  list(): OsintCase[] {
    return [...this.cases.values()].map(cloneCase);
  }

  get(caseId: string): OsintCase | undefined {
    const value = this.cases.get(caseId);
    return value ? cloneCase(value) : undefined;
  }

  listEvidence(caseId: string): OsintEvidenceRecord[] {
    return Array.from(this.evidence.get(caseId)?.values() ?? [], record => ({ ...record }));
  }

  auditLog(caseId?: string): OsintCaseAuditEvent[] {
    return this.events.filter(event => !caseId || event.caseId === caseId).map(event => ({ ...event }));
  }

  canCollect(caseId: string, method: OsintCollectionMethod, targetDomain?: string, now = new Date().toISOString()): boolean {
    const value = this.cases.get(caseId);
    if (!value || value.status !== "approved" || !(Date.parse(value.expiresAt) > Date.parse(now))) return false;
    if (!value.allowedMethods.includes(method)) return false;
    if (method === "passive_public_web" && !value.allowedDomains.length) return false;
    if (value.subjectType === "domain" || value.allowedDomains.length > 0) {
      if (!targetDomain) return false;
      let normalized: string;
      try { normalized = normalizeDomain(targetDomain); } catch { return false; }
      return value.allowedDomains.some(allowed => normalized === allowed || normalized.endsWith("." + allowed));
    }
    return true;
  }
}

export class InMemoryOsintCaseStore {
  private readonly state = new OsintCaseState();

  private record(command: CaseMutation, actor: string, now?: string): CaseChange {
    const change = this.state.prepare(command, actor, now);
    this.state.apply(change);
    return change;
  }

  create(draft: OsintCaseDraft, actor: string, now?: string) {
    return this.record({ action: "created", draft }, actor, now).snapshot;
  }

  approve(caseId: string, actor: string, now?: string) {
    return this.record({ action: "approved", caseId }, actor, now).snapshot;
  }

  revoke(caseId: string, actor: string, reason: string, now?: string) {
    return this.record({ action: "revoked", caseId, reason }, actor, now).snapshot;
  }

  addEvidence(input: OsintEvidenceInput, actor: string, now?: string) {
    return this.record({ action: "evidence_added", input }, actor, now).evidence!;
  }

  get(caseId: string) { return this.state.get(caseId); }
  list() { return this.state.list(); }
  listEvidence(caseId: string) { return this.state.listEvidence(caseId); }
  auditLog(caseId?: string) { return this.state.auditLog(caseId); }
  canCollect(caseId: string, method: OsintCollectionMethod, targetDomain?: string, now?: string) {
    return this.state.canCollect(caseId, method, targetDomain, now);
  }
}
