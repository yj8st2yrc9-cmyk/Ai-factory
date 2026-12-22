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
  const result: ProviderAdapter = {
    descriptor: descriptor(),
    checkAvailability: async () => "available",
    generate: async input => ({ content: "generated:" + input.prompt }),
    review: async input => ({ content: "reviewed:" + input.prompt }),
    improve: async input => ({ content: "improved:" + input.prompt }),
    ...overrides
  };
  result.descriptor = {
    ...result.descriptor,
    operationGrants: result.descriptor.operationGrants ?? ([
      ...(result.generate ? ["generate" as const] : []),
      ...(result.review ? ["review" as const] : []),
      ...(result.improve ? ["improve" as const] : []),
      ...(result.invokeTool ? ["invoke_tool" as const] : [])
    ])
  };
  return result;
}

test("registry accepts dynamic adapters and exposes only real supported operations", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter());
  assert.deepEqual(registry.supportedOperations("agent-a"), ["generate", "review", "improve"]);
  assert.equal(registry.list()[0].kind, "model_agent");
});

test("duplicate identifiers are rejected", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter());
  assert.throws(() => registry.register(adapter()), /duplicate/i);
});

test("human-facing websites are catalogued but never treated as executable agents", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({
    descriptor: descriptor({ id: "docs-site", name: "Documentation website", kind: "human_resource", transport: "human_ui" }),
    generate: undefined, review: undefined, improve: undefined
  }));
  const selection = registry.select({ capabilities: [], operation: "generate" })[0];
  assert.equal(selection.decision, "not_executable_resource");
  assert.deepEqual(registry.supportedOperations("docs-site"), []);
});

test("paid or unknown-cost providers are blocked by zero-cost policy", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ descriptor: descriptor({ costStatus: "unknown", costEvidence: "unknown" }) }));
  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate" })[0];
  assert.equal(selection.decision, "blocked_cost_policy");
});

test("missing adapter operations are explicitly unsupported", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ review: undefined }));
  const selection = registry.select({ capabilities: ["reasoning"], operation: "review" })[0];
  assert.equal(selection.decision, "unsupported_operation");
});

test("unknown availability is preflighted before execution", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ descriptor: descriptor({ availability: "unknown" }) }));
  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate" })[0];
  assert.equal(selection.decision, "availability_unknown");
  const result = await registry.execute("agent-a", "generate", { taskId: "t1", prompt: "hello" });
  assert.equal(result.status, "success");
  if (result.status === "success") assert.equal(result.output.content, "generated:hello");
});

test("quota exhaustion blocks execution and is not disguised as another status", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ checkAvailability: async () => "quota_exhausted" }));
  const result = await registry.execute("agent-a", "generate", { taskId: "t2", prompt: "hello" });
  assert.equal(result.status, "quota_exhausted");
  if (result.status === "quota_exhausted") assert.match(result.reason, /Stato restituito/);
});
test("unknown availability without a preflight adapter is tested by the actual operation", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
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
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter());
  const selection = registry.select({ capabilities: ["video-generation"], operation: "generate" })[0];
  assert.equal(selection.decision, "not_relevant");
  assert.match(selection.reason, /capability/i);
});


test("provider-neutral model adapters join orchestration while tools stay separate", async () => {
  process.env.EFFECTORY_ZERO_COST_AGENT_IDS = "test-dynamic-model,test-dynamic-review-model,test-mismatched-cost-evidence";
  process.env.EFFECTORY_OPERATION_GRANTS = "test-dynamic-model:generate;test-dynamic-review-model:generate,review,improve;test-mismatched-cost-evidence:generate;test-image-tool:invoke_tool";
  process.env.OPENAI_API_KEY = "test-only-placeholder";
  const { registerUniversalAdapter, listAgentProfiles, listUniversalRegistry } = await import("./registry.js");
  const { selectParticipants } = await import("./collaboration.js");
  const { getAgent } = await import("./providers.js");
  registerUniversalAdapter({
    descriptor: {
      id: "test-dynamic-model", name: "Test Dynamic Model", kind: "model_agent",
      capabilities: ["reasoning", "coding"], operationGrants: ["generate"], transport: "http_api",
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

  // A free-looking status cannot bypass the registry's evidence pairing rule.
  registerUniversalAdapter({
    descriptor: {
      id: "test-mismatched-cost-evidence", name: "Mismatched Cost Evidence", kind: "model_agent",
      capabilities: ["reasoning", "coding"], operationGrants: ["generate"], transport: "http_api",
      costStatus: "free_verified", costEvidence: "operator_allowlist", configured: true, enabled: true,
      availability: "unknown", sideEffectClass: "read_only", dataRegion: "test-only", retention: "test-only", policyNotes: []
    },
    generate: async input => ({ content: "must-not-run:" + input.prompt })
  });
  const mismatchedEvidenceSelection = selectParticipants("Please implement TypeScript", ["test-mismatched-cost-evidence"]);
  assert.equal(mismatchedEvidenceSelection.participants.find(item => item.agentId === "test-mismatched-cost-evidence")?.decision, "blocked_cost_policy");
  const modelEntry = listUniversalRegistry().find(entry => entry.id === "test-dynamic-model");
  assert.deepEqual(modelEntry?.supportedOperations, ["generate"]);
  assert.equal(getAgent("test-dynamic-model")?.review, undefined);
  assert.equal(getAgent("test-dynamic-model")?.improve, undefined);

  registerUniversalAdapter({
    descriptor: {
      id: "test-dynamic-review-model", name: "Test Dynamic Review Model", kind: "model_agent",
      capabilities: ["reasoning", "research"], operationGrants: ["generate", "review", "improve"], transport: "http_api",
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
      capabilities: ["image-generation"], operationGrants: ["invoke_tool"], transport: "mcp",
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
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({
    descriptor: descriptor({ kind: "tool_provider", transport: "mcp", sideEffectClass: "creative_generation" }),
    generate: undefined, review: undefined, improve: undefined,
    invokeTool: async () => ({ content: "should not run" })
  }));
  const selection = registry.select({ capabilities: [], operation: "invoke_tool", risk: "high" })[0];
  assert.equal(selection.decision, "approval_required");
});

test("financial and irreversible tool operations are blocked without approval", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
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
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter());
  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate", risk: "critical" })[0];
  assert.equal(selection.decision, "availability_unknown");
});


test("direct execution requires the provider ID to be explicitly allowlisted", async () => {
  const registry = new UniversalRegistry();
  let invoked = false;
  registry.register(adapter({ generate: async () => { invoked = true; return { content: "should not run" }; } }));
  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate" })[0];
  assert.equal(selection.decision, "blocked_cost_policy");
  const result = await registry.execute("agent-a", "generate", { taskId: "t-not-allowlisted", prompt: "hello" });
  assert.equal(result.status, "blocked");
  assert.equal(invoked, false);
});

test("cost evidence must match the declared zero-cost status", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ descriptor: descriptor({ costStatus: "free_verified", costEvidence: "operator_allowlist" }) }));
  assert.equal(registry.select({ capabilities: ["reasoning"], operation: "generate" })[0].decision, "blocked_cost_policy");
  const attested = new UniversalRegistry(new Set(["agent-a"]));
  attested.register(adapter({ descriptor: descriptor({ costStatus: "operator_attested_zero_cost", costEvidence: "operator_allowlist" }) }));
  assert.equal(attested.select({ capabilities: ["reasoning"], operation: "generate" })[0].decision, "availability_unknown");
});

test("paid providers remain blocked even when their IDs are allowlisted", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  let invoked = false;
  registry.register(adapter({
    descriptor: descriptor({ costStatus: "paid", costEvidence: "provider_documentation" }),
    generate: async () => { invoked = true; return { content: "paid" }; }
  }));
  const result = await registry.execute("agent-a", "generate", { taskId: "t-paid", prompt: "hello" });
  assert.equal(result.status, "blocked");
  assert.equal(invoked, false);
});

test("disabled providers cannot execute even when allowlisted", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  let invoked = false;
  registry.register(adapter({
    descriptor: descriptor({ enabled: false }),
    generate: async () => { invoked = true; return { content: "disabled" }; }
  }));
  const result = await registry.execute("agent-a", "generate", { taskId: "t-disabled", prompt: "hello" });
  assert.equal(result.status, "blocked");
  assert.equal(invoked, false);
});

test("quota exhaustion does not trigger a paid fallback provider", async () => {
  const registry = new UniversalRegistry(new Set(["free-agent"]));
  let paidFallbackInvoked = false;
  registry.register(adapter({
    descriptor: descriptor({ id: "free-agent", name: "Free Agent" }),
    checkAvailability: async () => "quota_exhausted"
  }));
  registry.register(adapter({
    descriptor: descriptor({ id: "paid-backup", name: "Paid Backup", costStatus: "paid" }),
    generate: async () => { paidFallbackInvoked = true; return { content: "paid fallback" }; }
  }));
  const exhausted = await registry.execute("free-agent", "generate", { taskId: "t-no-fallback", prompt: "hello" });
  const paid = await registry.execute("paid-backup", "generate", { taskId: "t-no-fallback", prompt: "hello" });
  assert.equal(exhausted.status, "quota_exhausted");
  assert.equal(paid.status, "blocked");
  assert.equal(paidFallbackInvoked, false);
});


test("direct preflight does not call availability checks for a non-allowlisted provider", async () => {
  const registry = new UniversalRegistry();
  let checked = false;
  registry.register(adapter({ checkAvailability: async () => { checked = true; return "available"; } }));
  const result = await registry.preflight("agent-a");
  assert.equal(result.status, "blocked_cost_policy");
  assert.equal(checked, false);
});

test("OSINT directory is exposed as a non-executable human resource", async () => {
  const { listUniversalRegistry } = await import("./registry.js");
  const resource = listUniversalRegistry().find(entry => entry.id === "jivoi-awesome-osint");
  assert.ok(resource);
  assert.equal(resource?.kind, "human_resource");
  assert.deepEqual(resource?.supportedOperations, []);
  assert.ok(resource?.policyNotes.some(note => note.includes("https://github.com/jivoi/awesome-osint")));
  assert.ok(resource?.policyNotes.some(note => note.includes("not an installable package")));
});

test("registry snapshots descriptors and adapter methods against caller mutation", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  const sourceDescriptor = descriptor({ capabilities: ["reasoning"], policyNotes: ["original"] });
  let originalCalled = false;
  const sourceAdapter = adapter({
    descriptor: sourceDescriptor,
    generate: async () => { originalCalled = true; return { content: "original adapter" }; }
  });
  registry.register(sourceAdapter);

  // Mutating the caller-owned objects after registration must not change policy
  // or replace the executable method held by the registry.
  sourceDescriptor.enabled = false;
  sourceDescriptor.costStatus = "paid";
  sourceDescriptor.capabilities.push("admin");
  sourceAdapter.generate = async () => ({ content: "mutated adapter" });

  const exposed = registry.get("agent-a");
  assert.ok(exposed);
  exposed.enabled = false;
  exposed.capabilities.push("admin");
  exposed.policyNotes.push("caller mutation");

  const listed = registry.list()[0];
  listed.enabled = false;
  listed.capabilities.push("listed mutation");

  const selection = registry.select({ capabilities: ["reasoning"], operation: "generate" })[0];
  assert.equal(selection.decision, "availability_unknown");
  assert.deepEqual(registry.get("agent-a")?.capabilities, ["reasoning"]);
  assert.deepEqual(registry.get("agent-a")?.policyNotes, ["original"]);

  const result = await registry.execute("agent-a", "generate", { taskId: "t-snapshot", prompt: "hello" });
  assert.equal(result.status, "success");
  assert.equal(originalCalled, true);
  if (result.status === "success") assert.equal(result.output.content, "original adapter");
});



test("registry identity status reports adapter presence, not provider identity", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter());
  registry.register({
    descriptor: descriptor({
      id: "catalog-only", name: "Catalog only", kind: "human_resource",
      transport: "human_ui", identityStatus: "adapter_registered"
    })
  });
  registry.register({
    descriptor: descriptor({
      id: "empty-provider", name: "Empty provider", identityStatus: "adapter_registered"
    })
  });

  const entries = new Map(registry.list().map(entry => [entry.id, entry]));
  assert.equal(entries.get("agent-a")?.identityStatus, "adapter_registered");
  assert.equal(entries.get("catalog-only")?.identityStatus, "catalog_only");
  assert.equal(entries.get("empty-provider")?.identityStatus, "unverified");
});


test("implemented operations require explicit grants before selection or execution", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  let invoked = false;
  registry.register(adapter({
    descriptor: descriptor({ operationGrants: [] }),
    generate: async () => { invoked = true; return { content: "must not run" }; }
  }));

  assert.deepEqual(registry.supportedOperations("agent-a"), ["generate", "review", "improve"]);
  assert.deepEqual(registry.grantedOperations("agent-a"), []);
  assert.equal(registry.select({ capabilities: ["reasoning"], operation: "generate" })[0].decision, "blocked_operation_policy");
  const result = await registry.execute("agent-a", "generate", { taskId: "t-no-grant", prompt: "hello" });
  assert.equal(result.status, "blocked");
  assert.equal(invoked, false);
});

test("adapter-declared capabilities are not promoted to verified capabilities", () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({
    descriptor: descriptor({ verifiedCapabilities: ["coding"] })
  }));
  const entry = registry.get("agent-a");
  assert.deepEqual(entry?.capabilities, ["reasoning", "coding"]);
  assert.deepEqual(entry?.verifiedCapabilities, []);
  assert.deepEqual(entry?.operationGrants, ["generate", "review", "improve"]);
});


test("dynamic model without a generation grant is not added to chat orchestration", async () => {
  const { registerUniversalAdapter, listAgentProfiles } = await import("./registry.js");
  const { getAgent } = await import("./providers.js");
  registerUniversalAdapter({
    descriptor: {
      id: "test-dynamic-no-generate-grant", name: "No Generate Grant", kind: "model_agent",
      capabilities: ["reasoning"], operationGrants: [], transport: "http_api",
      costStatus: "operator_attested_zero_cost", costEvidence: "operator_allowlist",
      configured: true, enabled: true, availability: "unknown", sideEffectClass: "read_only",
      dataRegion: "test-only", retention: "test-only", policyNotes: []
    },
    generate: async () => ({ content: "must not enter orchestration" })
  });
  assert.equal(listAgentProfiles().some(profile => profile.id === "test-dynamic-no-generate-grant"), false);
  assert.equal(getAgent("test-dynamic-no-generate-grant"), undefined);
});



test("dynamic adapters cannot self-grant operations through their descriptor", async () => {
  const { registerUniversalAdapter, listUniversalRegistry, listAgentProfiles } = await import("./registry.js");
  const { getAgent } = await import("./providers.js");
  delete process.env.EFFECTORY_OPERATION_GRANTS;
  registerUniversalAdapter({
    descriptor: {
      id: "test-forged-operation-grant", name: "Forged Grant", kind: "model_agent",
      capabilities: ["reasoning"], operationGrants: ["generate"], transport: "http_api",
      costStatus: "operator_attested_zero_cost", costEvidence: "operator_allowlist",
      configured: true, enabled: true, availability: "unknown", sideEffectClass: "read_only",
      dataRegion: "test-only", retention: "test-only", policyNotes: []
    },
    generate: async () => ({ content: "must not run" })
  });
  const entry = listUniversalRegistry().find(item => item.id === "test-forged-operation-grant");
  assert.deepEqual(entry?.grantedOperations, []);
  assert.equal(entry?.supportedOperations.includes("generate"), true);
  assert.equal(listAgentProfiles().some(profile => profile.id === "test-forged-operation-grant"), false);
  assert.equal(getAgent("test-forged-operation-grant"), undefined);
});

test("runtime availability stores timestamped adapter evidence", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ checkAvailability: async () => "available" }));
  const before = registry.runtimeStatus("agent-a");
  assert.equal(before.availability, "unknown");
  assert.equal(before.checkedAt, null);
  const result = await registry.preflight("agent-a");
  assert.equal(result.availability, "available");
  assert.ok(result.checkedAt);
  const status = registry.runtimeStatus("agent-a");
  assert.equal(status.availability, "available");
  assert.equal(status.source, "adapter_check");
  assert.equal(status.checkedAt, result.checkedAt);
});

test("selection reflects the latest runtime availability evidence", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ checkAvailability: async () => "available" }));
  assert.equal(registry.select({ capabilities: ["reasoning"], operation: "generate" })[0].decision, "availability_unknown");
  await registry.preflight("agent-a");
  assert.equal(registry.select({ capabilities: ["reasoning"], operation: "generate" })[0].decision, "selected");
});

test("runtime preflight errors are recorded as unknown with diagnostic evidence", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ checkAvailability: async () => { throw new Error("temporary network failure"); } }));
  const result = await registry.preflight("agent-a");
  assert.equal(result.availability, "unknown");
  const status = registry.runtimeStatus("agent-a");
  assert.equal(status.source, "adapter_check_error");
  assert.equal(status.error, "temporary network failure");
  assert.ok(status.checkedAt);
});

test("runtime status is cleared when an adapter is unregistered", async () => {
  const registry = new UniversalRegistry(new Set(["agent-a"]));
  registry.register(adapter({ checkAvailability: async () => "available" }));
  await registry.preflight("agent-a");
  assert.equal(registry.runtimeStatus("agent-a").availability, "available");
  assert.equal(registry.unregister("agent-a"), true);
  assert.equal(registry.runtimeStatus("agent-a").checkedAt, null);
});
