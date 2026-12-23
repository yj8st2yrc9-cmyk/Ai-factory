import { createHash } from "node:crypto";

export type OsintSourceType = "official" | "primary" | "secondary" | "user_provided";

export interface OsintEvidenceInput {
  caseId: string;
  claim: string;
  sourceName: string;
  sourceUrl: string;
  sourceType: OsintSourceType;
  observedAt: string;
  retrievedAt: string;
  excerpt: string;
  sensitivity: "public";
}

export interface OsintEvidenceRecord extends OsintEvidenceInput {
  id: string;
  contentHash: string;
  sourceHost: string;
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,127}$/;
const MAX_EXCERPT_CHARS = 4_000;

function parsePublicHttpsUrl(value: string): URL {
  if (typeof value !== "string") throw new Error("OSINT_SOURCE_URL_INVALID");
  if (value.length > 2_048) throw new Error("OSINT_SOURCE_URL_TOO_LONG");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("OSINT_SOURCE_URL_INVALID"); }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (url.protocol !== "https:" || url.username || url.password || !host ||
      host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    throw new Error("OSINT_SOURCE_URL_NOT_PUBLIC_HTTPS");
  }
  url.hostname = host;
  return url;
}

function isIsoDate(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}T/.test(value);
}

/** Creates a provenance-preserving evidence record; it performs no network access. */
export function createOsintEvidence(input: OsintEvidenceInput): OsintEvidenceRecord {
  if (typeof input?.caseId !== "string" || !ID_PATTERN.test(input.caseId)) throw new Error("OSINT_CASE_ID_INVALID");
  if (typeof input.claim !== "string" || !input.claim.trim() || input.claim.length > 500) throw new Error("OSINT_CLAIM_INVALID");
  if (!["official", "primary", "secondary", "user_provided"].includes(input.sourceType)) throw new Error("OSINT_SOURCE_TYPE_INVALID");
  if (typeof input.sourceName !== "string" || !input.sourceName.trim() || input.sourceName.length > 160) throw new Error("OSINT_SOURCE_NAME_INVALID");
  if (!isIsoDate(input.observedAt) || !isIsoDate(input.retrievedAt)) throw new Error("OSINT_TIMESTAMP_INVALID");
  if (typeof input.excerpt !== "string" || !input.excerpt.trim() || input.excerpt.length > MAX_EXCERPT_CHARS) throw new Error("OSINT_EXCERPT_INVALID");
  if (input.sensitivity !== "public") throw new Error("OSINT_SENSITIVITY_NOT_ALLOWED");
  const url = parsePublicHttpsUrl(input.sourceUrl);
  const canonical: OsintEvidenceInput = {
    caseId: input.caseId,
    claim: input.claim.trim(),
    sourceName: input.sourceName.trim(),
    sourceUrl: url.toString(),
    sourceType: input.sourceType,
    observedAt: input.observedAt,
    retrievedAt: input.retrievedAt,
    excerpt: input.excerpt.trim(),
    sensitivity: input.sensitivity
  };
  const contentHash = createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
  return {
    ...canonical,
    sourceHost: url.hostname.toLowerCase(),
    contentHash,
    id: "osint-" + contentHash.slice(0, 24)
  };
}

export interface OsintClaimAssessment {
  claim: string;
  independentSourceCount: number;
  sourceTypes: OsintSourceType[];
  confidence: "low" | "medium" | "high";
  status: "unverified" | "corroborated";
  note: string;
}

/**
 * Confidence is only a triage aid: distinct hostnames are not guaranteed to be
 * editorially independent. Nothing is labelled fact-verified automatically.
 */
export function assessOsintClaim(records: OsintEvidenceRecord[]): OsintClaimAssessment[] {
  const groups = new Map<string, OsintEvidenceRecord[]>();
  for (const record of records) {
    const key = record.claim.trim().toLocaleLowerCase("en-US");
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }
  return [...groups.values()].map(group => {
    const independentSourceCount = new Set(group.map(record => record.sourceHost)).size;
    const sourceTypes = [...new Set(group.map(record => record.sourceType))];
    const hasPrimary = sourceTypes.includes("official") || sourceTypes.includes("primary");
    const confidence = independentSourceCount >= 3 && hasPrimary
      ? "high"
      : independentSourceCount >= 2 ? "medium" : "low";
    return {
      claim: group[0]!.claim,
      independentSourceCount,
      sourceTypes,
      confidence,
      status: independentSourceCount >= 2 ? "corroborated" : "unverified",
      note: "Heuristic only: check ownership, syndication, date, context and source independence manually."
    };
  });
}
