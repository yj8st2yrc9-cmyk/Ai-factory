import type { TaskRisk } from "./task-contract.js";

export type RegistryKind = "model_agent" | "tool_provider" | "human_resource";
export type RegistryOperation = "generate" | "review" | "improve" | "invoke_tool";
export type RegistryTransport = "http_api" | "mcp" | "local" | "human_ui" | "none";
export type Availability = "available" | "unavailable" | "unknown" | "quota_exhausted";
export type AdapterIdentityStatus = "catalog_only" | "adapter_registered" | "unverified";
export type CostStatus = "free_verified" | "operator_attested_zero_cost" | "paid" | "unknown";
export interface RegistryDescriptor {
  id: string; name: string; kind: RegistryKind; capabilities: string[];
  transport: RegistryTransport; costStatus: CostStatus;
  costEvidence: "provider_documentation" | "operator_allowlist" | "unknown";
  configured: boolean; enabled: boolean; availability: Availability;
  /** Registry-derived adapter presence; never a claim of provider-side or cryptographic identity. */
  identityStatus?: AdapterIdentityStatus;
  /** Capabilities declared by the adapter; not independently verified. */
  verifiedCapabilities?: string[];
  /** Operator-granted operations. Missing grants fail closed. */
  operationGrants?: RegistryOperation[];
  sideEffectClass: "read_only" | "creative_generation" | "reversible_write" | "irreversible_write" | "financial" | "unknown";
  dataRegion: string; retention: string; policyNotes: string[];
}
export interface UsageEstimate {
  estimatedUnits?: number; estimatedCost?: number; currency?: string;
  confidence: "provider_reported" | "estimated" | "unknown"; note?: string;
}
export interface UsageReport {
  units?: number; cost?: number; currency?: string; quotaRemaining?: number;
  confidence: "provider_reported" | "estimated" | "unknown";
}
export interface AdapterInput { taskId: string; prompt: string; context?: unknown; signal?: AbortSignal; risk?: TaskRisk; approvalGranted?: boolean; }
export interface AdapterOutput { content: string; metadata?: Record<string, unknown>; }
export interface ProviderAdapter {
  descriptor: RegistryDescriptor;
  checkAvailability?: () => Promise<Availability>;
  estimateUsage?: (input: AdapterInput) => Promise<UsageEstimate>;
  generate?: (input: AdapterInput) => Promise<AdapterOutput>;
  review?: (input: AdapterInput) => Promise<AdapterOutput>;
  improve?: (input: AdapterInput) => Promise<AdapterOutput>;
  invokeTool?: (input: AdapterInput) => Promise<AdapterOutput>;
  reportUsage?: () => Promise<UsageReport>;
}
export type RegistryDecision = "selected" | "not_configured" | "disabled" | "not_relevant" | "unsupported_operation" | "blocked_cost_policy" | "not_executable_resource" | "availability_unknown" | "unavailable" | "quota_exhausted" | "approval_required" | "blocked_operation_policy";
export interface RegistrySelection { id: string; kind: RegistryKind; decision: RegistryDecision; reason: string; }
export interface RuntimeAvailabilityRecord {
  availability: Availability;
  checkedAt: string | null;
  source: "adapter_check" | "adapter_check_error" | "missing_check";
  error?: string;
}

const ZERO_COST = new Set<CostStatus>(["free_verified", "operator_attested_zero_cost"]);
const SUPPORTED_TRANSPORTS = new Set<RegistryTransport>(["http_api", "mcp", "local"]);
function cloneDescriptor(descriptor: RegistryDescriptor): RegistryDescriptor {
  return {
    ...descriptor,
    capabilities: [...descriptor.capabilities],
    verifiedCapabilities: [...(descriptor.verifiedCapabilities ?? [])],
    operationGrants: [...(descriptor.operationGrants ?? [])],
    policyNotes: [...descriptor.policyNotes]
  };
}

function operationAvailable(adapter: ProviderAdapter, operation: RegistryOperation): boolean {
  if (operation === "generate") return typeof adapter.generate === "function";
  if (operation === "review") return typeof adapter.review === "function";
  if (operation === "improve") return typeof adapter.improve === "function";
  return typeof adapter.invokeTool === "function";
}

/** Provider-neutral registry. Executability requires a real adapter method. */
export class UniversalRegistry {
  private readonly adapters = new Map<string, ProviderAdapter>();
  private readonly zeroCostAllowlist: Set<string>;
  private readonly runtimeAvailability = new Map<string, RuntimeAvailabilityRecord>();

  constructor(allowedZeroCostIds: Iterable<string> = []) {
    this.zeroCostAllowlist = new Set([...allowedZeroCostIds].map(id => id.trim().toLowerCase()).filter(Boolean));
  }

  register(adapter: ProviderAdapter): void {
    const d = adapter.descriptor;
    if (!d.id.trim() || !d.name.trim()) throw new Error("Registry id and name are required");
    if (this.adapters.has(d.id)) throw new Error("Duplicate registry id: " + d.id);
    if (d.kind === "human_resource") {
      if (d.transport !== "human_ui" && d.transport !== "none") throw new Error("Human-facing resources must use human_ui or none transport");
      if (adapter.generate || adapter.review || adapter.improve || adapter.invokeTool) throw new Error("Human-facing resources cannot expose executable operations");
    }
    if (d.kind !== "human_resource" && d.transport === "human_ui") throw new Error("Human UI resources cannot be registered as executable providers");
    // Snapshot the descriptor and adapter methods at registration time. Callers may
    // retain and mutate their input objects; that must never rewrite registry policy.
    const operationGrants = [...new Set(d.operationGrants ?? [])];
    if (operationGrants.some(operation => !operationAvailable(adapter, operation))) {
      throw new Error("Operation grants must match implemented adapter methods");
    }
    const identityStatus: AdapterIdentityStatus = d.kind === "human_resource"
      ? "catalog_only"
      : (adapter.generate || adapter.review || adapter.improve || adapter.invokeTool)
        ? "adapter_registered"
        : "unverified";
    const storedDescriptor = Object.freeze({
      ...d,
      identityStatus,
      // Capability verification is intentionally empty until a separate,
      // trusted attestation workflow exists. Adapter claims remain declared only.
      verifiedCapabilities: Object.freeze([]),
      operationGrants: Object.freeze(operationGrants),
      capabilities: Object.freeze([...d.capabilities]),
      policyNotes: Object.freeze([...d.policyNotes])
    }) as unknown as RegistryDescriptor;
    const storedAdapter = Object.freeze({ ...adapter, descriptor: storedDescriptor });
    this.adapters.set(storedDescriptor.id, storedAdapter);
  }

  unregister(id: string): boolean {
    this.runtimeAvailability.delete(id);
    return this.adapters.delete(id);
  }
  get(id: string): RegistryDescriptor | undefined {
    const descriptor = this.adapters.get(id)?.descriptor;
    return descriptor ? cloneDescriptor(descriptor) : undefined;
  }
  list(): RegistryDescriptor[] {
    return [...this.adapters.values()].map(adapter => cloneDescriptor(adapter.descriptor));
  }
  runtimeStatus(id: string): RuntimeAvailabilityRecord {
    const record = this.runtimeAvailability.get(id);
    return record ? { ...record } : { availability: "unknown", checkedAt: null, source: "missing_check" };
  }
  grantedOperations(id: string): RegistryOperation[] {
    return [...(this.adapters.get(id)?.descriptor.operationGrants ?? [])];
  }
  supportedOperations(id: string): RegistryOperation[] {
    const adapter = this.adapters.get(id);
    if (!adapter) return [];
    return (["generate", "review", "improve", "invoke_tool"] as RegistryOperation[]).filter(op => operationAvailable(adapter, op));
  }

  async preflight(id: string): Promise<{ id: string; status: "checked" | "blocked_cost_policy"; availability?: Availability; reason: string; checkedAt: string | null }> {
    const adapter = this.adapters.get(id);
    if (!adapter) return { id, status: "checked", availability: "unavailable", reason: "Provider non registrato.", checkedAt: null };
    const d = adapter.descriptor;
    if (!d.configured) return { id, status: "checked", availability: "unavailable", reason: "Provider non configurato.", checkedAt: null };
    if (!d.enabled) return { id, status: "checked", availability: "unavailable", reason: "Provider disabilitato.", checkedAt: null };
    if (!SUPPORTED_TRANSPORTS.has(d.transport)) return { id, status: "checked", availability: "unavailable", reason: "Trasporto non eseguibile.", checkedAt: null };
    if (!this.isZeroCostAuthorized(d)) {
      return { id, status: "blocked_cost_policy", reason: "Provider bloccato dalla policy zero-cost; il controllo di disponibilità non è stato invocato.", checkedAt: null };
    }
    const checkedAt = new Date().toISOString();
    if (!adapter.checkAvailability) {
      this.runtimeAvailability.set(id, { availability: "unknown", checkedAt, source: "missing_check" });
      return { id, status: "checked", availability: "unknown", reason: "Adapter senza controllo runtime della disponibilità.", checkedAt };
    }
    try {
      const availability = await adapter.checkAvailability();
      this.runtimeAvailability.set(id, { availability, checkedAt, source: "adapter_check" });
      return { id, status: "checked", availability, reason: "Stato restituito dal controllo dell adapter.", checkedAt };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Preflight fallito.";
      this.runtimeAvailability.set(id, { availability: "unknown", checkedAt, source: "adapter_check_error", error: reason });
      return { id, status: "checked", availability: "unknown", reason, checkedAt };
    }
  }

  private isZeroCostAuthorized(descriptor: RegistryDescriptor): boolean {
    const evidenceValid = (descriptor.costStatus === "free_verified" && descriptor.costEvidence === "provider_documentation")
      || (descriptor.costStatus === "operator_attested_zero_cost" && descriptor.costEvidence === "operator_allowlist");
    return this.zeroCostAllowlist.has(descriptor.id.trim().toLowerCase())
      && ZERO_COST.has(descriptor.costStatus)
      && evidenceValid;
  }

  select(input: { capabilities: string[]; operation: RegistryOperation; risk?: TaskRisk; approvalGranted?: boolean }): RegistrySelection[] {
    return [...this.adapters.values()].map((adapter): RegistrySelection => {
      const d = adapter.descriptor;
      const base = { id: d.id, kind: d.kind };
      if (d.kind === "human_resource") return { ...base, decision: "not_executable_resource", reason: "Risorsa consultabile da una persona, non eseguibile da un adapter." };
      if (!d.configured) return { ...base, decision: "not_configured", reason: "Configurazione o credenziali adapter mancanti." };
      if (!d.enabled) return { ...base, decision: "disabled", reason: "Provider disabilitato dall'operatore." };
      if (!SUPPORTED_TRANSPORTS.has(d.transport)) return { ...base, decision: "unsupported_operation", reason: "Trasporto non supportato per esecuzione." };
      if (input.capabilities.some(cap => !d.capabilities.includes(cap))) return { ...base, decision: "not_relevant", reason: "Manca almeno una capability richiesta." };
      if (!operationAvailable(adapter, input.operation)) return { ...base, decision: "unsupported_operation", reason: "L'adapter non implementa l'operazione richiesta." };
      if (!(d.operationGrants ?? []).includes(input.operation)) {
        return { ...base, decision: "blocked_operation_policy", reason: "Operazione implementata ma non autorizzata da un grant esplicito." };
      }
      if (!this.isZeroCostAuthorized(d)) {
        return { ...base, decision: "blocked_cost_policy", reason: "Provider non presente nella allowlist zero-cost oppure evidenza del costo non valida." };
      }
      const approvalRequired = d.sideEffectClass === "unknown" || d.sideEffectClass === "reversible_write" || d.sideEffectClass === "irreversible_write" || d.sideEffectClass === "financial" || ((input.risk === "high" || input.risk === "critical") && d.sideEffectClass !== "read_only");
      if (approvalRequired && !input.approvalGranted) return { ...base, decision: "approval_required", reason: "L'operazione richiede un'approvazione esplicita non ancora registrata." };
      const runtimeAvailability = this.runtimeAvailability.get(d.id)?.availability ?? d.availability;
      if (runtimeAvailability === "unavailable") return { ...base, decision: "unavailable", reason: "Provider non disponibile secondo l'ultima evidenza runtime." };
      if (runtimeAvailability === "quota_exhausted") return { ...base, decision: "quota_exhausted", reason: "Quota del provider esaurita secondo l'ultima evidenza runtime." };
      if (runtimeAvailability === "unknown") return { ...base, decision: "availability_unknown", reason: "Configurato e compatibile, ma disponibilità non ancora verificata." };
      return { ...base, decision: "selected", reason: "Configurato, operativo, pertinente e compatibile con la policy dei costi." };
    });
  }

  async execute(id: string, operation: RegistryOperation, input: AdapterInput): Promise<
    { status: "success"; output: AdapterOutput } | { status: "blocked"; reason: string } |
    { status: "unsupported"; reason: string } | { status: "unavailable"; reason: string } | { status: "quota_exhausted"; reason: string }
  > {
    const adapter = this.adapters.get(id);
    if (!adapter) return { status: "unavailable", reason: "Provider non registrato." };
    if (!operationAvailable(adapter, operation)) return { status: "unsupported", reason: "Operazione non implementata dall'adapter." };
    const selected = this.select({ capabilities: [], operation, risk: input.risk, approvalGranted: input.approvalGranted }).find(item => item.id === id);
    if (!selected || (selected.decision !== "selected" && selected.decision !== "availability_unknown")) {
      return { status: "blocked", reason: selected?.reason ?? "Provider non selezionabile." };
    }
    const preflight = await this.preflight(id);
    if (preflight.status === "blocked_cost_policy") return { status: "blocked", reason: preflight.reason };
    if (preflight.availability === "quota_exhausted") return { status: "quota_exhausted", reason: preflight.reason };
    if (preflight.availability === "unavailable") return { status: "unavailable", reason: preflight.reason };
    // Unknown is not the same as unavailable. After cost, capability and approval gates pass,
    // the real operation is the only remaining way to discover runtime availability.
    const method = operation === "generate" ? adapter.generate : operation === "review" ? adapter.review : operation === "improve" ? adapter.improve : adapter.invokeTool;
    if (!method) return { status: "unsupported", reason: "Operazione non implementata dall'adapter." };
    try { return { status: "success", output: await method(input) }; }
    catch (error) { const reason = error instanceof Error ? error.message : "Esecuzione fallita.";
      if (/429|quota|rate.?limit|resource_exhausted|insufficient_quota/i.test(reason)) return { status: "quota_exhausted", reason };
      return { status: "unavailable", reason }; }
  }
}
