import type { Availability, AdapterIdentityStatus, RegistryOperation } from "./universal-registry.js";

export type IntegrationAuthorizationStatus = "not_authorized" | "operator_authorized";
export type IntegrationContractStatus = "unverified" | "contract_verified";

export interface IntegrationLifecycleEvidence {
  id: string;
  discoverySource: "chatgpt_session_tool_namespace";
  discoveryStatus: "discovered_in_chatgpt";
  adapterIdentityStatus?: AdapterIdentityStatus;
  grantedOperations?: RegistryOperation[];
  verifiedCapabilities?: string[];
  runtimeAvailability?: Availability;
}

export interface IntegrationLifecycleState {
  id: string;
  discovery: {
    status: "discovered_in_chatgpt";
    source: "chatgpt_session_tool_namespace";
  };
  adapter: "catalog_only" | "adapter_registered";
  authorization: IntegrationAuthorizationStatus;
  authorizedOperations: RegistryOperation[];
  contract: IntegrationContractStatus;
  verifiedCapabilities: string[];
  runtime: Availability;
}

/** Pure state projection: discovery, registration, authorization, evidence and health never collapse into one flag. */
export function deriveIntegrationLifecycleState(
  evidence: IntegrationLifecycleEvidence
): IntegrationLifecycleState {
  const authorizedOperations = [...new Set(evidence.grantedOperations ?? [])];
  const verifiedCapabilities = [...new Set(evidence.verifiedCapabilities ?? [])];
  return {
    id: evidence.id,
    discovery: {
      status: evidence.discoveryStatus,
      source: evidence.discoverySource
    },
    adapter: evidence.adapterIdentityStatus === "adapter_registered" ? "adapter_registered" : "catalog_only",
    authorization: authorizedOperations.length > 0 ? "operator_authorized" : "not_authorized",
    authorizedOperations,
    contract: verifiedCapabilities.length > 0 ? "contract_verified" : "unverified",
    verifiedCapabilities,
    runtime: evidence.runtimeAvailability ?? "unknown"
  };
}
