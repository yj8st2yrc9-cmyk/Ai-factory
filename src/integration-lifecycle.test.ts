import assert from "node:assert/strict";
import test from "node:test";
import { deriveIntegrationLifecycleState } from "./integration-lifecycle.js";

test("discovered namespace remains catalog-only and untrusted by default", () => {
  assert.deepEqual(deriveIntegrationLifecycleState({
    id: "example",
    discoverySource: "chatgpt_session_tool_namespace",
    discoveryStatus: "discovered_in_chatgpt"
  }), {
    id: "example",
    discovery: { status: "discovered_in_chatgpt", source: "chatgpt_session_tool_namespace" },
    adapter: "catalog_only",
    authorization: "not_authorized",
    authorizedOperations: [],
    contract: "unverified",
    verifiedCapabilities: [],
    runtime: "unknown"
  });
});

test("registration, grants, contract evidence and runtime health remain distinct states", () => {
  const state = deriveIntegrationLifecycleState({
    id: "firecrawl",
    discoverySource: "chatgpt_session_tool_namespace",
    discoveryStatus: "discovered_in_chatgpt",
    adapterIdentityStatus: "adapter_registered",
    grantedOperations: ["invoke_tool", "invoke_tool"],
    verifiedCapabilities: ["web-search"],
    runtimeAvailability: "available"
  });
  assert.equal(state.adapter, "adapter_registered");
  assert.equal(state.authorization, "operator_authorized");
  assert.deepEqual(state.authorizedOperations, ["invoke_tool"]);
  assert.equal(state.contract, "contract_verified");
  assert.deepEqual(state.verifiedCapabilities, ["web-search"]);
  assert.equal(state.runtime, "available");
});

test("runtime health alone never implies authorization or contract verification", () => {
  const state = deriveIntegrationLifecycleState({
    id: "example",
    discoverySource: "chatgpt_session_tool_namespace",
    discoveryStatus: "discovered_in_chatgpt",
    runtimeAvailability: "available"
  });
  assert.equal(state.runtime, "available");
  assert.equal(state.authorization, "not_authorized");
  assert.equal(state.contract, "unverified");
});
