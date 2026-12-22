export interface CapabilityScoreEvidence {
  capabilityMatched: boolean;
  capabilityVerified: boolean;
  /** Successful completed tasks divided by observed completed tasks. Omit when no history exists. */
  successRate?: number;
  /** Mean observed latency in milliseconds. Omit when no history exists. */
  meanLatencyMs?: number;
  /** Explicit runtime preflight result; unknown is represented by undefined. */
  runtimeAvailable?: boolean;
  operatorGranted: boolean;
  costPolicyEligible: boolean;
  quotaAvailable: boolean;
  configured: boolean;
  operationSupported: boolean;
}

export interface CapabilityScoreResult {
  eligible: boolean;
  score: number | null;
  components: {
    verifiedCapability: number;
    historicalSuccess: number | null;
    latency: number | null;
    runtime: number | null;
  };
  evidenceUsed: string[];
  blockedReasons: string[];
}

/**
 * Deterministic ranking signal, not an authorization mechanism.
 * Missing history is omitted rather than treated as failure; hard gates always win.
 */
export function scoreCapabilityCandidate(evidence: CapabilityScoreEvidence): CapabilityScoreResult {
  const blockedReasons: string[] = [];
  if (!evidence.configured) blockedReasons.push("adapter_not_configured");
  if (!evidence.operationSupported) blockedReasons.push("operation_not_supported");
  if (!evidence.operatorGranted) blockedReasons.push("operator_grant_missing");
  if (!evidence.costPolicyEligible) blockedReasons.push("cost_policy_blocked");
  if (!evidence.quotaAvailable) blockedReasons.push("quota_unavailable");
  if (!evidence.capabilityMatched) blockedReasons.push("capability_not_matched");

  const verifiedCapability = evidence.capabilityVerified ? 40 : 0;
  const historicalSuccess = Number.isFinite(evidence.successRate)
    ? Math.round(Math.max(0, Math.min(1, evidence.successRate as number)) * 30)
    : null;
  const latency = Number.isFinite(evidence.meanLatencyMs)
    ? Math.round(15 * Math.max(0, Math.min(1, 1 - (evidence.meanLatencyMs as number) / 30_000)))
    : null;
  const runtime = evidence.runtimeAvailable === undefined ? null : evidence.runtimeAvailable ? 10 : 0;

  const values = [verifiedCapability, historicalSuccess, latency, runtime]
    .filter((value): value is number => value !== null);
  const hasOperationalEvidence = historicalSuccess !== null || latency !== null || runtime !== null;
  // When operational evidence exists, keep the verification weight in the
  // denominator even for an unverified match: declared capability is not
  // equivalent to a verified contract. Missing history/runtime stays omitted.
  const maxAvailable = (evidence.capabilityVerified || hasOperationalEvidence ? 40 : 0)
    + (historicalSuccess === null ? 0 : 30)
    + (latency === null ? 0 : 15)
    + (runtime === null ? 0 : 10);
  const rawScore = values.reduce((sum, value) => sum + value, 0);
  // A verified new adapter can rank on its contract alone. An unverified
  // adapter with no operational evidence remains unscored (null).
  const score = maxAvailable > 0 ? Math.round(rawScore / maxAvailable * 100) : null;

  const evidenceUsed = [
    ...(evidence.capabilityVerified ? ["verified_capability"] : []),
    ...(historicalSuccess !== null ? ["historical_success_rate"] : []),
    ...(latency !== null ? ["observed_mean_latency"] : []),
    ...(runtime !== null ? ["runtime_preflight"] : [])
  ];

  return {
    eligible: blockedReasons.length === 0,
    score: blockedReasons.length === 0 ? score : null,
    components: { verifiedCapability, historicalSuccess, latency, runtime },
    evidenceUsed,
    blockedReasons
  };
}
