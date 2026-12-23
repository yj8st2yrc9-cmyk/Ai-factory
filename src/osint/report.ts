import { assessOsintClaim, type OsintEvidenceRecord, type OsintSourceType } from "./evidence.js";

export interface OsintTimelineEntry {
  at: string;
  kind: "observed" | "retrieved";
  evidenceId: string;
  sourceName: string;
  sourceUrl: string;
  claim: string;
}

export interface OsintReportClaim {
  claim: string;
  status: "unverified" | "corroborated";
  heuristicConfidence: "low" | "medium" | "high";
  sourceTypes: OsintSourceType[];
  evidence: Array<{ id: string; sourceName: string; sourceUrl: string; observedAt: string; retrievedAt: string; contentHash: string }>;
  caveat: string;
}

export interface OsintCaseReport {
  caseId: string;
  generatedAt: string;
  evidenceCount: number;
  uniqueEvidenceCount: number;
  claims: OsintReportClaim[];
  timeline: OsintTimelineEntry[];
  sourceHosts: string[];
  limitations: string[];
}

/**
 * Builds a deterministic, citation-first report from already captured records.
 * It does not retrieve sources, infer identities, resolve entities or decide truth.
 */
export function buildOsintCaseReport(
  caseId: string,
  records: OsintEvidenceRecord[],
  generatedAt = new Date().toISOString()
): OsintCaseReport {
  if (!caseId.trim()) throw new Error("OSINT_REPORT_CASE_ID_REQUIRED");
  if (!Number.isFinite(Date.parse(generatedAt))) throw new Error("OSINT_REPORT_TIMESTAMP_INVALID");
  const scoped = records.filter(record => record.caseId === caseId);
  const unique = [...new Map(scoped.map(record => [record.contentHash, record])).values()];
  const assessments = assessOsintClaim(unique);
  const claims = assessments.map(assessment => {
    const matching = unique.filter(record => record.claim.trim().toLocaleLowerCase("en-US") === assessment.claim.trim().toLocaleLowerCase("en-US"));
    return {
      claim: assessment.claim,
      status: assessment.status,
      heuristicConfidence: assessment.confidence,
      sourceTypes: assessment.sourceTypes,
      evidence: matching.map(record => ({
        id: record.id,
        sourceName: record.sourceName,
        sourceUrl: record.sourceUrl,
        observedAt: record.observedAt,
        retrievedAt: record.retrievedAt,
        contentHash: record.contentHash
      })),
      caveat: assessment.note
    };
  });
  const timeline = unique.flatMap(record => [
    { at: record.observedAt, kind: "observed" as const, evidenceId: record.id, sourceName: record.sourceName, sourceUrl: record.sourceUrl, claim: record.claim },
    { at: record.retrievedAt, kind: "retrieved" as const, evidenceId: record.id, sourceName: record.sourceName, sourceUrl: record.sourceUrl, claim: record.claim }
  ]).sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.evidenceId.localeCompare(b.evidenceId) || a.kind.localeCompare(b.kind));
  return {
    caseId,
    generatedAt,
    evidenceCount: scoped.length,
    uniqueEvidenceCount: unique.length,
    claims,
    timeline,
    sourceHosts: [...new Set(unique.map(record => record.sourceHost))].sort(),
    limitations: [
      "Hostname diversity is only a weak proxy for source independence; syndication and common ownership require analyst review.",
      "Heuristic confidence is triage metadata, not a probability and not a finding of truth.",
      "This report does not perform entity resolution, identity attribution, geolocation verification or causal inference.",
      "Contradictory claims are preserved as separate claim statements; an analyst must assess whether they truly conflict.",
      "Only evidence records already supplied to the report are represented; no live collection or freshness check occurs."
    ]
  };
}
