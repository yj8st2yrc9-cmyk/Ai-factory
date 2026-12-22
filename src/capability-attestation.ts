export type CapabilityAttestationStatus = "active" | "revoked" | "expired";
export interface CapabilityContract {
  /** Adapter identity this local contract is authorized to attest. */
  agentId: string;
  capability: string;
  testId: string;
  /** Trusted, source-controlled local test. Must never call paid or external providers. */
  run: (agentId: string) => Promise<string> | string;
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
 * In-process evidence store. The only path to an attestation is executing a
 * source-controlled contract runner. Callers cannot submit a "passed" outcome
 * or forge an evidence reference. Production contract runners must be local-only.
 */
export class CapabilityAttestationRegistry {
  private readonly approvedTests = new Map<string, CapabilityContract>();
  private readonly records: CapabilityAttestation[] = [];
  private readonly audit: AttestationAuditEvent[] = [];

  constructor(
    contracts: readonly CapabilityContract[],
    private readonly ttlMs = 30 * 24 * 60 * 60 * 1000,
    private readonly now: () => Date = () => new Date()
  ) {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error("Attestation TTL must be positive");
    for (const contract of contracts) {
      const agentId = contract.agentId.trim();
      const capability = contract.capability.trim();
      const testId = contract.testId.trim();
      const key = this.key(agentId, capability, testId);
      if (!agentId || !capability || !testId || this.approvedTests.has(key) || typeof contract.run !== "function") {
        throw new Error("Capability contracts must have unique non-empty names and trusted runners");
      }
      this.approvedTests.set(key, Object.freeze({ ...contract }));
    }
  }

  async runApprovedContractTest(agentIdValue: string, capabilityValue: string, testIdValue: string): Promise<CapabilityAttestation | null> {
    const agentId = agentIdValue.trim();
    const capability = capabilityValue.trim();
    const testId = testIdValue.trim();
    if (!agentId) throw new Error("Agent ID is required");
    const contract = this.approvedTests.get(this.key(agentId, capability, testId));
    if (!contract) throw new Error("Contract test is not approved for this capability");
    const now = this.now();
    const occurredAt = now.toISOString();
    try {
      const evidenceRef = (await contract.run(agentId)).trim();
      if (!evidenceRef) throw new Error("Approved contract runner returned no evidence reference");
      const attestation: CapabilityAttestation = {
        id: `att-${this.records.length + 1}`, agentId, capability,
        method: "local_contract_test", evidenceRef, testId, status: "active",
        verifiedBy: "system", verifiedAt: occurredAt,
        expiresAt: new Date(now.getTime() + this.ttlMs).toISOString()
      };
      this.records.push(attestation);
      this.audit.push({
        type: "attested", attestationId: attestation.id, agentId, capability,
        evidenceRef, occurredAt, actor: "system"
      });
      return { ...attestation };
    } catch (error) {
      const active = this.latestActive(agentId, capability, now);
      if (active) {
        active.status = "revoked";
        active.revokedAt = occurredAt;
      }
      this.audit.push({
        type: "test_failed", attestationId: active?.id ?? "none", agentId, capability,
        evidenceRef: "approved-local-contract-failed", occurredAt, actor: "system"
      });
      return null;
    }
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

  private key(agentId: string, capability: string, testId: string): string {
    return agentId + "::" + capability + "::" + testId;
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
