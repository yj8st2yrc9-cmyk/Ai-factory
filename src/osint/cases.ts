import { randomUUID } from "node:crypto";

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
  action: "created" | "approved" | "revoked";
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
  const domain = value.trim().toLowerCase().replace(/\.$/, "");
  if (!DOMAIN_PATTERN.test(domain) || domain === "localhost" || domain.endsWith(".local")) {
    throw new Error("OSINT_DOMAIN_SCOPE_INVALID");
  }
  return domain;
}

function validateSubject(subjectType: OsintSubjectType, value: string): string {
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

export function createOsintCaseDraft(input: OsintCaseDraft, now = new Date().toISOString()): OsintCase {
  if (!ID_PATTERN.test(input.id)) throw new Error("OSINT_CASE_ID_INVALID");
  if (!input.title.trim() || input.title.length > 160) throw new Error("OSINT_CASE_TITLE_INVALID");
  if (!input.purpose.trim() || input.purpose.length > 1_000) throw new Error("OSINT_CASE_PURPOSE_REQUIRED");
  if (!input.authorizationEvidenceRef.trim() || input.authorizationEvidenceRef.length > 300) throw new Error("OSINT_AUTHORIZATION_EVIDENCE_REQUIRED");
  if (!["owned_asset", "explicit_permission", "public_interest"].includes(input.authorizationBasis)) throw new Error("OSINT_AUTHORIZATION_BASIS_INVALID");
  const subjectIdentifier = validateSubject(input.subjectType, input.subjectIdentifier);
  const allowedDomains = [...new Set(input.allowedDomains.map(normalizeDomain))];
  if (input.subjectType === "domain" && !allowedDomains.includes(subjectIdentifier)) {
    throw new Error("OSINT_TARGET_DOMAIN_MUST_BE_IN_SCOPE");
  }
  if (!input.allowedMethods.length || input.allowedMethods.some(method => !METHODS.has(method))) throw new Error("OSINT_METHOD_NOT_ALLOWED");
  if (input.subjectType === "owned_device" && input.authorizationBasis === "public_interest") {
    throw new Error("OSINT_DEVICE_REQUIRES_OWNERSHIP_OR_EXPLICIT_PERMISSION");
  }
  if (input.allowedMethods.includes("local_metadata") && input.authorizationBasis === "public_interest") {
    throw new Error("OSINT_LOCAL_METADATA_REQUIRES_OWNERSHIP_OR_EXPLICIT_PERMISSION");
  }
  const expiry = Date.parse(input.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.parse(now)) throw new Error("OSINT_CASE_EXPIRY_INVALID");
  return {
    ...input,
    subjectIdentifier,
    allowedDomains,
    allowedMethods: [...new Set(input.allowedMethods)],
    status: "draft",
    createdAt: now
  };
}

export class InMemoryOsintCaseStore {
  private readonly cases = new Map<string, OsintCase>();
  private readonly events: OsintCaseAuditEvent[] = [];

  create(input: OsintCaseDraft, actor: string, now = new Date().toISOString()): OsintCase {
    if (this.cases.has(input.id)) throw new Error("OSINT_CASE_ALREADY_EXISTS");
    if (!actor.trim()) throw new Error("OSINT_ACTOR_REQUIRED");
    const value = createOsintCaseDraft(input, now);
    this.cases.set(value.id, value);
    this.events.push({ id: randomUUID(), caseId: value.id, action: "created", actor, at: now });
    return cloneCase(value);
  }

  approve(caseId: string, actor: string, now = new Date().toISOString()): OsintCase {
    const value = this.cases.get(caseId);
    if (!value) throw new Error("OSINT_CASE_NOT_FOUND");
    if (value.status !== "draft") throw new Error("OSINT_CASE_NOT_DRAFT");
    if (!actor.trim()) throw new Error("OSINT_ACTOR_REQUIRED");
    if (Date.parse(value.expiresAt) <= Date.parse(now)) throw new Error("OSINT_CASE_EXPIRED");
    value.status = "approved";
    value.approvedAt = now;
    value.approvedBy = actor;
    this.events.push({ id: randomUUID(), caseId, action: "approved", actor, at: now, reason: "Explicit operator approval" });
    return cloneCase(value);
  }

  revoke(caseId: string, actor: string, reason: string, now = new Date().toISOString()): OsintCase {
    const value = this.cases.get(caseId);
    if (!value) throw new Error("OSINT_CASE_NOT_FOUND");
    if (value.status !== "approved") throw new Error("OSINT_CASE_NOT_APPROVED");
    if (!actor.trim() || !reason.trim()) throw new Error("OSINT_REVOCATION_DETAILS_REQUIRED");
    value.status = "revoked";
    value.revokedAt = now;
    value.revokedBy = actor;
    value.revocationReason = reason.trim();
    this.events.push({ id: randomUUID(), caseId, action: "revoked", actor, at: now, reason: reason.trim() });
    return cloneCase(value);
  }

  list(): OsintCase[] {\n    return [...this.cases.values()].map(cloneCase);\n  }\n\n  get(caseId: string): OsintCase | undefined {
    const value = this.cases.get(caseId);
    return value ? cloneCase(value) : undefined;
  }

  auditLog(caseId?: string): OsintCaseAuditEvent[] {
    return this.events.filter(event => !caseId || event.caseId === caseId).map(event => ({ ...event }));
  }

  canCollect(caseId: string, method: OsintCollectionMethod, targetDomain?: string, now = new Date().toISOString()): boolean {
    const value = this.cases.get(caseId);
    if (!value || value.status !== "approved" || Date.parse(value.expiresAt) <= Date.parse(now)) return false;
    if (!value.allowedMethods.includes(method)) return false;
    if (value.subjectType === "domain" || value.allowedDomains.length > 0) {
      if (!targetDomain) return false;
      let normalized: string;
      try { normalized = normalizeDomain(targetDomain); } catch { return false; }
      if (!value.allowedDomains.some(allowed => normalized === allowed || normalized.endsWith("." + allowed))) return false;
    }
    return true;
  }
}
