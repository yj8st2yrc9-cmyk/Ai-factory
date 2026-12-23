import { randomUUID } from "node:crypto";
import { agents, registerAgentAdapter } from "./providers.js";
import { config } from "./config.js";
import type { AgentId } from "./types.js";
import { UniversalRegistry, type ProviderAdapter, type RegistryOperation } from "./universal-registry.js";
import { OSINT_RESOURCE_CATALOG, toOsintRegistryDescriptor } from "./osint/catalog.js";
import { DATA_INTELLIGENCE_CATALOG, toDataToolRegistryDescriptor } from "./osint/data-tools.js";
import { CapabilityAttestationRegistry } from "./capability-attestation.js";
import { listChatGptIntegrationCatalog, listIntegrationsForBrain } from "./chatgpt-integration-catalog.js";
import type { ChatGptIntegrationCatalogEntry } from "./chatgpt-integration-catalog.js";
import { createOllamaAdapter } from "./connectors/ollama.js";
import { createFirecrawlAdapter } from "./connectors/firecrawl.js";
import { normalizeFirecrawlRequest } from "./connectors/firecrawl.js";
import { deriveIntegrationLifecycleState } from "./integration-lifecycle.js";

export type BrainId = "meta" | "research" | "code" | "business" | "creative" | "data" | "automation" | "security" | "analyst";
export interface BrainProfile { id: BrainId; name: string; mission: string; }
export interface AgentProfile {
  id: AgentId; provider: string; brain: Exclude<BrainId, "meta">; role: string;
  capabilities: string[]; status: "configured" | "not_configured";
}
export const brains: BrainProfile[] = [
  { id: "meta", name: "Meta Brain", mission: "Pianifica, coordina, assegna e sintetizza il lavoro degli altri cervelli." },
  { id: "research", name: "Research Brain", mission: "Ricerca web, social, documentazione, fonti e trend." },
  { id: "code", name: "Code Brain", mission: "Progetta, scrive, revisiona e corregge software." },
  { id: "business", name: "Business Brain", mission: "Strategia, modelli di business, operazioni e finanza." },
  { id: "creative", name: "Creative Brain", mission: "Concept, UX/UI, branding e contenuti creativi." },
  { id: "data", name: "Data Brain", mission: "Struttura dati, memoria, archivi, ricerca e deduplicazione." },
  { id: "automation", name: "Automation Brain", mission: "Workflow, browser, API e automazioni autorizzate." },
  { id: "security", name: "Security Brain", mission: "Permessi, segreti, protezione e valutazione dei rischi." },
  { id: "analyst", name: "Analyst Brain", mission: "Verifica, confronto delle risposte, test e controllo qualità." }
];
const profiles: Omit<AgentProfile, "status">[] = [
  { id: "openai", provider: "OpenAI", brain: "analyst", role: "General-purpose reasoning model", capabilities: ["reasoning","analysis","coding","review","planning","synthesis","creative","business","data","automation","security"] },
  { id: "claude", provider: "Anthropic", brain: "code", role: "General-purpose reasoning and software model", capabilities: ["reasoning","analysis","coding","review","documentation","creative","business","data","automation","security"] },
  { id: "gemini", provider: "Google", brain: "research", role: "General-purpose and multimodal reasoning model", capabilities: ["reasoning","analysis","coding","review","research","multimodal","creative","business","data","automation","security"] },
  { id: "grok", provider: "xAI", brain: "research", role: "General-purpose reasoning and research model", capabilities: ["reasoning","analysis","coding","review","research","trend-analysis","creative","business","data","automation","security"] },
  { id: "muse", provider: "Muse", brain: "creative", role: "Creative provider adapter (pending integration)", capabilities: ["creative","design"] }
];

export function listAgentProfiles(): AgentProfile[] {
  return profiles.map(profile => ({
    ...profile,
    status: agents.find(agent => agent.id === profile.id)?.isConfigured() && profile.id !== "muse" ? "configured" : "not_configured"
  }));
}

export const universalRegistry = new UniversalRegistry(config.zeroCostAgentIds);
// No production capability is marked verified until a source-controlled local contract runner is registered.
const capabilityAttestations = new CapabilityAttestationRegistry([
  {
    agentId: "firecrawl",
    capability: "web-search",
    testId: "firecrawl.search.input-contract.v1",
    run: () => {
      const normalized = normalizeFirecrawlRequest({ operation: "search", query: "Effectory local contract", limit: 3 });
      if (normalized.operation !== "search" || normalized.query !== "Effectory local contract" || normalized.limit !== 3) {
        throw new Error("Firecrawl search input contract mismatch");
      }
      return "local://contracts/firecrawl/web-search/input-v1";
    }
  },
  {
    agentId: "firecrawl",
    capability: "osint-research",
    testId: "firecrawl.osint-search.input-contract.v1",
    run: () => {
      const normalized = normalizeFirecrawlRequest({ operation: "search", query: "public-source OSINT contract", limit: 5 });
      if (normalized.operation !== "search" || normalized.query !== "public-source OSINT contract" || normalized.limit !== 5) {
        throw new Error("Firecrawl OSINT search input contract mismatch");
      }
      return "local://contracts/firecrawl/osint-search/input-v1";
    }
  },
  {
    agentId: "firecrawl",
    capability: "web-scrape",
    testId: "firecrawl.scrape.input-contract.v1",
    run: () => {
      const normalized = normalizeFirecrawlRequest({ operation: "scrape", url: "https://docs.example.org/effectory-contract" });
      if (normalized.operation !== "scrape" || normalized.url !== "https://docs.example.org/effectory-contract") {
        throw new Error("Firecrawl scrape input contract mismatch");
      }
      return "local://contracts/firecrawl/web-scrape/input-v1";
    }
  }
]);

/** Run only source-controlled local contracts approved at registry construction. */
export async function runCapabilityContractTest(agentId: string, capability: string, testId: string) {
  return capabilityAttestations.runApprovedContractTest(agentId, capability, testId);
}

/** Operator revocation is auditable and immediately removes the capability from the verified view. */
export function revokeCapabilityAttestation(agentId: string, capability: string, evidenceRef: string): boolean {
  return capabilityAttestations.revoke(agentId, capability, evidenceRef);
}

export function listCapabilityAttestations(agentId?: string) {
  return capabilityAttestations.list(agentId);
}

export function listCapabilityAttestationAudit() {
  return capabilityAttestations.auditLog();
}

// Dynamic adapters cannot authorize themselves. Operation grants come from this
// operator-controlled environment policy; missing entries fail closed.
function trustedOperationGrants(id: string): RegistryOperation[] {
  const policy = process.env.EFFECTORY_OPERATION_GRANTS ?? "";
  const entry = policy.split(";").map(value => value.trim()).find(value => value.startsWith(id + ":"));
  if (!entry) return [];
  const allowed = new Set<RegistryOperation>(["generate", "review", "improve", "invoke_tool"]);
  return [...new Set(entry.slice(id.length + 1).split(",").map(value => value.trim())
    .filter((value): value is RegistryOperation => allowed.has(value as RegistryOperation)))];
}
for (const profile of profiles) {
  const agent = agents.find(item => item.id === profile.id);
  const executableAdapterExists = Boolean(agent && profile.id !== "muse");
  const allowlisted = config.zeroCostAgentIds.includes(profile.id);
  const configured = Boolean(agent?.isConfigured() && executableAdapterExists);
  const invoke = executableAdapterExists && agent
    ? async (input: { prompt: string; signal?: AbortSignal }) => ({ content: await agent.run(input.prompt, input.signal) })
    : undefined;
  const adapter: ProviderAdapter = {
    descriptor: {
      id: profile.id, name: profile.provider, kind: "model_agent",
      capabilities: [...profile.capabilities],
      transport: executableAdapterExists ? "http_api" : "none",
      costStatus: allowlisted ? "operator_attested_zero_cost" : "unknown",
      costEvidence: allowlisted ? "operator_allowlist" : "unknown",
      configured, enabled: true, availability: "unknown",
      operationGrants: executableAdapterExists ? ["generate", "review", "improve"] : [],
      sideEffectClass: "read_only",
      dataRegion: "Provider-dependent; not verified by Effectory.",
      retention: "Provider-specific; not verified by Effectory.",
      policyNotes: [
        "API-key presence does not prove runtime availability or quota.",
        allowlisted ? "Zero-cost status is an operator attestation, not provider-verified pricing." : "Blocked by default until explicitly allowlisted."
      ]
    },
    ...(invoke ? { generate: invoke, review: invoke, improve: invoke } : {})
  };
  universalRegistry.register(adapter);
}

// Only explicit server-side grants can add this local model to chat.
registerUniversalAdapter(createOllamaAdapter({
  enabled: config.ollamaEnabled,
  zeroCostAttested: config.zeroCostAgentIds.includes("ollama"),
  timeoutMs: config.timeoutMs
}));

// Firecrawl is registered as a tool adapter, but remains blocked unless the
// operator configures its key, grants invoke_tool and explicitly attests cost policy.
registerUniversalAdapter(createFirecrawlAdapter({
  apiKey: config.firecrawl.apiKey,
  allowKeyless: config.firecrawl.keylessEnabled,
  zeroCostAttested: config.zeroCostAgentIds.includes("firecrawl")
}));

// OSINT directories are catalogued as human-facing resources. This does not
// install tools or make the linked repositories executable.
for (const resource of OSINT_RESOURCE_CATALOG) {
  universalRegistry.register({ descriptor: toOsintRegistryDescriptor(resource) });
}

// Data intelligence tools are catalog-only human resources until a dedicated,
// reviewed adapter is implemented. Registry presence does not imply execution.
for (const tool of DATA_INTELLIGENCE_CATALOG) {
  universalRegistry.register({ descriptor: toDataToolRegistryDescriptor(tool) });
}

export function registerAgentProfile(profile: Omit<AgentProfile, "status">): void {
  if (profiles.some(item => item.id === profile.id)) throw new Error("Duplicate agent profile: " + profile.id);
  profiles.push({ ...profile, capabilities: [...profile.capabilities] });
}

/** Registers a provider/tool/resource in the universal catalog. Only model agents with a real generate adapter join chat orchestration. */
export function registerUniversalAdapter(adapter: ProviderAdapter): void {
  const id = adapter.descriptor.id;
  const grants = trustedOperationGrants(id);
  // Ignore descriptor.operationGrants supplied by the adapter. Only the
  // operator-owned policy above can authorize dynamic operations.
  const trustedAdapter: ProviderAdapter = {
    ...adapter,
    descriptor: { ...adapter.descriptor, operationGrants: grants }
  };
  universalRegistry.register(trustedAdapter);
  const descriptor = universalRegistry.get(id);
  const generate = trustedAdapter.generate;
  if (adapter.descriptor.kind !== "model_agent" || !generate || !descriptor?.operationGrants?.includes("generate")) return;
  const review = descriptor.operationGrants.includes("review") ? trustedAdapter.review : undefined;
  const improve = descriptor.operationGrants.includes("improve") ? trustedAdapter.improve : undefined;
  const invoke = (method: NonNullable<ProviderAdapter["generate"]>) =>
    async (prompt: string, signal?: AbortSignal) => {
      const result = await method({ taskId: randomUUID(), prompt, signal });
      return result.content;
    };
  registerAgentAdapter({
    id,
    label: descriptor.name,
    isConfigured: () => descriptor.configured && descriptor.enabled,
    run: invoke(generate),
    ...(review ? { review: invoke(review) } : {}),
    ...(improve ? { improve: invoke(improve) } : {})
  });
  registerAgentProfile({
    id,
    provider: descriptor.name,
    brain: "analyst",
    role: "Dynamically registered provider-neutral model adapter",
    capabilities: [...descriptor.capabilities]
  });
}

export function listUniversalRegistry() {
  return universalRegistry.list().map(entry => ({
    ...entry,
    declaredCapabilities: [...entry.capabilities],
    verifiedCapabilities: capabilityAttestations.getVerifiedCapabilities(entry.id),
    grantedOperations: universalRegistry.grantedOperations(entry.id),
    supportedOperations: universalRegistry.supportedOperations(entry.id),
    runtimeStatus: universalRegistry.runtimeStatus(entry.id)
  }));
}


/** ChatGPT-visible integrations are discovery metadata only; they are not executable Effectory adapters. */
export function listMetaBrainIntegrations(): ChatGptIntegrationCatalogEntry[] {
  return listChatGptIntegrationCatalog();
}

/** Suggested integrations for a brain; results remain catalog-only until separately adapted and authorized. */
export function listMetaBrainIntegrationsFor(brain: BrainId): ChatGptIntegrationCatalogEntry[] {
  return listIntegrationsForBrain(brain);
}


/** Full lifecycle view; no single field implies that a connector is safe or ready to execute. */
export function listMetaBrainIntegrationStates() {
  const runtimeEntries = listUniversalRegistry();
  return listChatGptIntegrationCatalog().map(item => {
    const runtime = runtimeEntries.find(entry => entry.id === item.id);
    return deriveIntegrationLifecycleState({
      id: item.id,
      discoverySource: item.discoverySource,
      discoveryStatus: item.discoveryStatus,
      adapterIdentityStatus: runtime?.identityStatus,
      grantedOperations: runtime?.grantedOperations,
      verifiedCapabilities: runtime?.verifiedCapabilities,
      runtimeAvailability: runtime?.runtimeStatus.availability
    });
  });
}
