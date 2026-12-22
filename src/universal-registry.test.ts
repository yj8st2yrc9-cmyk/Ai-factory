import test from "node:test";
import assert from "node:assert/strict";
import { UniversalRegistry, type ProviderAdapter, type RegistryDescriptor } from "./universal-registry.js";

function descriptor(overrides: Partial<RegistryDescriptor> = {}): RegistryDescriptor {
  return {
    id: "agent-a", name: "Agent A", kind: "model_agent", capabilities: ["reasoning", "coding"],
    transport: "http_api", costStatus: "free_verified", costEvidence: "provider_documentation",
    configured: true, enabled: true, availability: "unknown", sideEffectClass: "read_only",
    dataRegion: "not verified", retention: "not verified", policyNotes: [], ...overrides
  };
}
function adapter(overrides: Partial<ProviderAdapter> = {}): ProviderAdapter {
  return {
    descriptor: descriptor(),
    checkAvailability: async () => "available",
    generate: async input => ({ content: "generated:" + input.prompt }),
    review: async input => ({ content: "reviewed:" + input.prompt }),
    improve: async input => ({ content: "improved:" + input.prompt }),
    ...overrides
  };
}

test("registry accepts dynamic adapters and exposes only real supported operations", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter());
  assert.deepEqual(registry.supportedOperations("agent-a"), ["generate", "review", "improve"]);
  assert.equal(registry.list()[0].kind, "model_agent");
});

test("duplicate identifiers are rejected", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter());
  assert.throws(() => registry.register(adapter()), /duplicate/i);
});

test("human-facing websites are catalogued but never treated as executable agents", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter({
    descriptor: descriptor({ id: "docs-site", name: "Documentation website", kind: "human_resource", transport: "human_ui" }),
    generate: undefined, review: undefined, improve: undefined
  }));
  const selection = registry.select({ capabilities: [], operation: "generate" })[0];
  assert.equal(selection.decision, "not_executable_resource");
  assert.deepEqual(registry.supportedOperations("docs-site"), []);
});

test("paid or unknown-cost providers are blocked by zero-cost policy", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter({ descriptor: descriptor({ costStatus: "unknown", costEvidence: "unknown" }) }));
  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate" })[0];
  assert.equal(selection.decision, "blocked_cost_policy");
});

test("missing adapter operations are explicitly unsupported", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter({ review: undefined }));
  const selection = registry.select({ capabilities: ["reasoning"], operation: "review" })[0];
  assert.equal(selection.decision, "unsupported_operation");
});

test("unknown availability is preflighted before execution", async () => {
  const registry = new UniversalRegistry();
  registry.register(adapter({ descriptor: descriptor({ availability: "unknown" }) }));
  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate" })[0];
  assert.equal(selection.decision, "availability_unknown");
  const result = await registry.execute("agent-a", "generate", { taskId: "t1", prompt: "hello" });
  assert.equal(result.status, "success");
  if (result.status === "success") assert.equal(result.output.content, "generated:hello");
});

test("quota exhaustion blocks execution and is not disguised as another status", async () => {
  const registry = new UniversalRegistry();
  registry.register(adapter({ checkAvailability: async () => "quota_exhausted" }));
  const result = await registry.execute("agent-a", "generate", { taskId: "t2", prompt: "hello" });
  assert.equal(result.status, "quota_exhausted");
  if (result.status === "quota_exhausted") assert.match(result.reason, /Stato restituito/);
});
test("unknown availability without a preflight adapter is tested by the actual operation", async () => {
  const registry = new UniversalRegistry();
  let invoked = false;
  registry.register(adapter({
    descriptor: descriptor({ availability: "unknown" }),
    checkAvailability: undefined,
    generate: async input => { invoked = true; return { content: "executed:" + input.prompt }; }
  }));
  const result = await registry.execute("agent-a", "generate", { taskId: "t-unknown", prompt: "hello" });
  assert.equal(result.status, "success");
  assert.equal(invoked, true);
  if (result.status === "success") assert.equal(result.output.content, "executed:hello");
});

test("capability mismatch excludes the provider with a reason", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter());
  const selection = registry.select({ capabilities: ["video-generation"], operation: "generate" })[0];
  assert.equal(selection.decision, "not_relevant");
  assert.match(selection.reason, /capability/i);
});


test("provider-neutral model adapters join orchestration while tools stay separate", async () => {
  process.env.EFFECTORY_ZERO_COST_AGENT_IDS = "test-dynamic-model,test-dynamic-review-model";
  process.env.OPENAI_API_KEY = "test-only-placeholder";
  const { registerUniversalAdapter, listAgentProfiles, listUniversalRegistry } = await import("./registry.js");
  const { selectParticipants } = await import("./collaboration.js");
  const { getAgent } = await import("./providers.js");
  registerUniversalAdapter({
    descriptor: {
      id: "test-dynamic-model", name: "Test Dynamic Model", kind: "model_agent",
      capabilities: ["reasoning", "coding"], transport: "http_api",
      costStatus: "operator_attested_zero_cost", costEvidence: "operator_allowlist", configured: true, enabled: true,
      availability: "unknown", sideEffectClass: "read_only", dataRegion: "test-only", retention: "test-only", policyNotes: []
    },
    generate: async input => ({ content: "dynamic:" + input.prompt })
  });
  assert.equal(listAgentProfiles().some(profile => profile.id === "test-dynamic-model"), true);
  assert.equal(getAgent("test-dynamic-model")?.label, "Test Dynamic Model");
  const selection = selectParticipants("Please implement TypeScript", ["test-dynamic-model"]);
  assert.equal(selection.participants.find(item => item.agentId === "test-dynamic-model")?.decision, "selected");
  const shortKeywordSelection = selectParticipants("Build code", ["test-dynamic-model"]);
  assert.equal(shortKeywordSelection.participants.find(item => item.agentId === "test-dynamic-model")?.decision, "selected");

  const irrelevantSelection = selectParticipants("Create a video animation", ["test-dynamic-model"]);
  assert.equal(irrelevantSelection.participants.find(item => item.agentId === "test-dynamic-model")?.decision, "not_relevant");
  assert.match(irrelevantSelection.participants.find(item => item.agentId === "test-dynamic-model")?.reason ?? "", /competenze specialistiche/i);

  const explicitSelection = selectParticipants("Please implement TypeScript", ["test-dynamic-model"]);
  assert.equal(explicitSelection.participants.find(item => item.agentId === "openai")?.decision, "not_requested");

  // A configured API key must not bypass the explicit zero-cost allowlist.
  process.env.OPENAI_API_KEY = "test-only-placeholder";
  process.env.EFFECTORY_ZERO_COST_AGENT_IDS = "test-dynamic-model,test-dynamic-review-model";
  const apiKeyOnlySelection = selectParticipants("Please implement TypeScript");
  assert.equal(apiKeyOnlySelection.participants.find(item => item.agentId === "openai")?.decision, "blocked_cost_policy");
  const modelEntry = listUniversalRegistry().find(entry => entry.id === "test-dynamic-model");
  assert.deepEqual(modelEntry?.supportedOperations, ["generate"]);
  assert.equal(getAgent("test-dynamic-model")?.review, undefined);
  assert.equal(getAgent("test-dynamic-model")?.improve, undefined);

  registerUniversalAdapter({
    descriptor: {
      id: "test-dynamic-review-model", name: "Test Dynamic Review Model", kind: "model_agent",
      capabilities: ["reasoning", "research"], transport: "http_api",
      costStatus: "operator_attested_zero_cost", costEvidence: "operator_allowlist", configured: true, enabled: true,
      availability: "unknown", sideEffectClass: "read_only", dataRegion: "test-only", retention: "test-only", policyNotes: []
    },
    generate: async input => ({ content: "independent:" + input.prompt }),
    review: async input => ({ content: "peer-review:" + input.prompt }),
    improve: async input => ({ content: "cross-improved:" + input.prompt })
  });
  const reviewAgent = getAgent("test-dynamic-review-model");
  assert.equal(await reviewAgent?.run("brief"), "independent:brief");
  assert.equal(await reviewAgent?.review?.("proposal"), "peer-review:proposal");
  assert.equal(await reviewAgent?.improve?.("feedback"), "cross-improved:feedback");
  const mixedSelection = selectParticipants("Please research and implement TypeScript", ["test-dynamic-model", "test-dynamic-review-model"]);
  assert.equal(mixedSelection.participants.find(item => item.agentId === "test-dynamic-model")?.decision, "selected");
  assert.equal(mixedSelection.participants.find(item => item.agentId === "test-dynamic-review-model")?.decision, "selected");
  assert.deepEqual(mixedSelection.participants.find(item => item.agentId === "test-dynamic-model")?.matchedCapabilities, ["coding"]);
  assert.deepEqual(mixedSelection.participants.find(item => item.agentId === "test-dynamic-review-model")?.matchedCapabilities, ["research"]);

  const italianCodingSelection = selectParticipants("Sviluppa una API TypeScript", ["test-dynamic-model"]);
  assert.equal(italianCodingSelection.participants.find(item => item.agentId === "test-dynamic-model")?.decision, "selected");
  assert.deepEqual(italianCodingSelection.participants.find(item => item.agentId === "test-dynamic-model")?.matchedCapabilities, ["coding"]);

  const italianResearchSelection = selectParticipants("Cerca fonti affidabili sul tema", ["test-dynamic-review-model"]);
  assert.equal(italianResearchSelection.participants.find(item => item.agentId === "test-dynamic-review-model")?.decision, "selected");
  assert.deepEqual(italianResearchSelection.participants.find(item => item.agentId === "test-dynamic-review-model")?.matchedCapabilities, ["research"]);

  const substringFalsePositive = selectParticipants("Please encode this response", ["test-dynamic-model"]);
  assert.equal(substringFalsePositive.participants.find(item => item.agentId === "test-dynamic-model")?.decision, "not_relevant");

  const repeatedSelection = selectParticipants("Please research and implement TypeScript", ["test-dynamic-model", "test-dynamic-review-model"]);
  assert.deepEqual(repeatedSelection.participants.map(item => item.agentId), mixedSelection.participants.map(item => item.agentId));

  registerUniversalAdapter({
    descriptor: {
      id: "test-image-tool", name: "Test Image Tool", kind: "tool_provider",
      capabilities: ["image-generation"], transport: "mcp",
      costStatus: "unknown", costEvidence: "unknown", configured: true, enabled: true,
      availability: "unknown", sideEffectClass: "creative_generation", dataRegion: "test-only", retention: "test-only", policyNotes: []
    },
    invokeTool: async input => ({ content: "tool:" + input.prompt })
  });
  assert.equal(listAgentProfiles().some(profile => profile.id === "test-image-tool"), false);
  assert.deepEqual(listUniversalRegistry().find(entry => entry.id === "test-image-tool")?.supportedOperations, ["invoke_tool"]);
  assert.deepEqual(listUniversalRegistry().find(entry => entry.id === "test-dynamic-review-model")?.supportedOperations, ["generate", "review", "improve"]);
});


test("high-risk creative tool calls require explicit approval", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter({
    descriptor: descriptor({ kind: "tool_provider", transport: "mcp", sideEffectClass: "creative_generation" }),
    generate: undefined, review: undefined, improve: undefined,
    invokeTool: async () => ({ content: "should not run" })
  }));
  const selection = registry.select({ capabilities: [], operation: "invoke_tool", risk: "high" })[0];
  assert.equal(selection.decision, "approval_required");
});

test("financial and irreversible tool operations are blocked without approval", async () => {
  const registry = new UniversalRegistry();
  let invoked = false;
  registry.register(adapter({
    descriptor: descriptor({ kind: "tool_provider", transport: "mcp", sideEffectClass: "financial" }),
    generate: undefined, review: undefined, improve: undefined,
    invokeTool: async () => { invoked = true; return { content: "executed" }; }
  }));
  const result = await registry.execute("agent-a", "invoke_tool", { taskId: "t-fin", prompt: "transfer", risk: "low" });
  assert.equal(result.status, "blocked");
  assert.equal(invoked, false);
});

test("read-only analysis remains eligible even for critical tasks", () => {
  const registry = new UniversalRegistry();
  registry.register(adapter());
  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate", risk: "critical" })[0];
  assert.equal(selection.decision, "availability_unknown");
});
