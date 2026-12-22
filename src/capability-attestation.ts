export type ContractTestOutcome = "passed" | "failed";
export type CapabilityAttestationStatus = "active" | "revoked" | "expired";
export interface CapabilityContract {
  capability: string;
  testIds: readonly string[];
}
export interface CapabilityAttestation {
  id: string;
  agentId: string;
  capability: string;
  method: "local_contract_test";
  evidenceRef: string;
  testId: string;
  status: CapabilityAttestationStatus;
  verifiedBy: "system";
  verifiedAt: string;
  expiresAt: string;
  revokedAt?: string;
}
export interface ContractTestResult {
  agentId: string;
  capability: string;
  testId: string;
  outcome: ContractTestOutcome;
  evidenceRef: string;
}
export interface AttestationAuditEvent {
  type: "attested" | "revoked" | "test_failed";
  attestationId: string;
  agentId: string;
  capability: string;
  evidenceRef: string;
  occurredAt: string;
  actor: "system" | "operator";
}

/**
 * In-process capability evidence store.
 * Only source-controlled contract IDs can produce an attestation; adapter
 * descriptors and provider self-claims are never accepted as evidence.
 */
export class CapabilityAttestationRegistry {
  private readonly approvedTests = new Map<string, Set<string>>();
  private readonly records: CapabilityAttestation[] = [];
  private readonly audit: AttestationAuditEvent[] = [];

  constructor(
    contracts: readonly CapabilityContract[],
    private readonly ttlMs = 30 * 24 * 60 * 60 * 1000,
    private readonly now: () => Date = () => new Date()
  ) {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error("Attestation TTL must be positive");
    for (const contract of contracts) {
      const capability = contract.capability.trim();
      if (!capability || this.approvedTests.has(capability)) throw new Error("Capability contracts must have unique non-empty names");
      const testIds = new Set(contract.testIds.map(id => id.trim()).filter(Boolean));
      if (testIds.size === 0) throw new Error("Each capability requires at least one approved contract test");
      this.approvedTests.set(capability, testIds);
    }
  }

  recordContractTest(result: ContractTestResult): CapabilityAttestation | null {
    const agentId = result.agentId.trim();
    const capability = result.capability.trim();
    const testId = result.testId.trim();
    const evidenceRef = result.evidenceRef.trim();
    if (!agentId || !evidenceRef) throw new Error("Agent ID and evidence reference are required");
    if (!this.approvedTests.get(capability)?.has(testId)) {
      throw new Error("Contract test is not approved for this capability");
    }
    const now = this.now();
    const occurredAt = now.toISOString();
    if (result.outcome === "failed") {
      const active = this.latestActive(agentId, capability, now);
      if (active) {
        active.status = "revoked";
        active.revokedAt = occurredAt;
      }
      const event: AttestationAuditEvent = {
        type: "test_failed", attestationId: active?.id ?? "none",
        agentId, capability, evidenceRef, occurredAt, actor: "system"
      };
      this.audit.push(event);
      return null;
    }
    const attestation: CapabilityAttestation = {
      id: `att-${this.records.length + 1}`,
      agentId, capability, method: "local_contract_test", evidenceRef, testId,
      status: "active", verifiedBy: "system", verifiedAt: occurredAt,
      expiresAt: new Date(now.getTime() + this.ttlMs).toISOString()
    };
    this.records.push(attestation);
    this.audit.push({
      type: "attested", attestationId: attestation.id, agentId, capability,
      evidenceRef, occurredAt, actor: "system"
    });
    return { ...attestation };
  }

  revoke(agentId: string, capability: string, evidenceRef: string): boolean {
    const now = this.now();
    const active = this.latestActive(agentId.trim(), capability.trim(), now);
    if (!active) return false;
    active.status = "revoked";
    active.revokedAt = now.toISOString();
    this.audit.push({
      type: "revoked", attestationId: active.id, agentId: active.agentId,
      capability: active.capability, evidenceRef: evidenceRef.trim() || "operator-revocation",
      occurredAt: now.toISOString(), actor: "operator"
    });
    return true;
  }

  getVerifiedCapabilities(agentId: string): string[] {
    const now = this.now();
    const capabilities = new Set<string>();
    for (const record of this.records) {
      if (record.agentId === agentId && this.isCurrent(record, now)) capabilities.add(record.capability);
    }
    return [...capabilities].sort();
  }

  list(agentId?: string): CapabilityAttestation[] {
    const now = this.now();
    return this.records
      .filter(record => !agentId || record.agentId === agentId)
      .map(record => ({
        ...record,
        status: record.status === "active" && Date.parse(record.expiresAt) <= now.getTime()
          ? "expired" : record.status
      }));
  }

  auditLog(): AttestationAuditEvent[] {
    return this.audit.map(event => ({ ...event }));
  }

  private latestActive(agentId: string, capability: string, now: Date): CapabilityAttestation | undefined {
    return [...this.records].reverse().find(record =>
      record.agentId === agentId && record.capability === capability && this.isCurrent(record, now)
    );
  }

  private isCurrent(record: CapabilityAttestation, now: Date): boolean {
    return record.status === "active" && Date.parse(record.expiresAt) > now.getTime();
  }
}
