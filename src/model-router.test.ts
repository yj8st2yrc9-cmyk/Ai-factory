import test from "node:test";
import assert from "node:assert/strict";
import { UniversalRegistry, type ProviderAdapter } from "./universal-registry.js";
import { planProviderRoute } from "./model-router.js";
function adapter(id: string, costStatus: "free_verified" | "operator_attested_zero_cost" | "paid" | "unknown", availability: "available" | "unknown" | "quota_exhausted" = "available"): ProviderAdapter {
  const run = async () => ({ content: id });
  return { descriptor: { id, name: id, kind: "model_agent", capabilities: ["reasoning", "coding"], transport: "http_api", costStatus, costEvidence: costStatus === "free_verified" ? "provider_documentation" : costStatus === "operator_attested_zero_cost" ? "operator_allowlist" : "unknown", configured: true, enabled: true, availability, operationGrants: ["generate"], sideEffectClass: "read_only", dataRegion: "unknown", retention: "unknown", policyNotes: [] }, generate: run };
}
test("zero-cost routing excludes paid and unknown providers and ranks verified free first", () => {
  const registry = new UniversalRegistry(["attested", "free"]);
  registry.register(adapter("paid", "paid"));
  registry.register(adapter("unknown", "unknown"));
  registry.register(adapter("attested", "operator_attested_zero_cost"));
  registry.register(adapter("free", "free_verified"));
  const plan = planProviderRoute(registry, { capabilities: ["reasoning"], operation: "generate", budgetMode: "zero_cost", maxSpend: 0, spent: 0, currency: "EUR", qualityScores: { attested: 100, free: 20 } });
  assert.equal(plan.status, "ready");
  assert.equal(plan.selected?.id, "free");
  assert.deepEqual(plan.fallbackChain.map(x => x.id), ["attested"]);
  assert.ok(plan.rejected.some(x => x.id === "paid"));
  assert.ok(plan.rejected.some(x => x.id === "unknown"));
  assert.equal(plan.policy.automaticSpend, false);
});
test("quota-exhausted provider is excluded and next eligible provider becomes primary", () => {
  const registry = new UniversalRegistry(["a", "b"]);
  registry.register(adapter("a", "operator_attested_zero_cost"));
  registry.register(adapter("b", "operator_attested_zero_cost"));
  const plan = planProviderRoute(registry, { capabilities: ["coding"], operation: "generate", budgetMode: "zero_cost", maxSpend: 0, spent: 0, currency: "EUR", excludeIds: ["a"] });
  assert.equal(plan.selected?.id, "b");
  assert.equal(plan.rejected.find(x => x.id === "a")?.decision, "quota_exhausted");
});
test("unknown availability remains a fallback candidate but not a verified runtime", () => {
  const registry = new UniversalRegistry(["a"]);
  registry.register(adapter("a", "operator_attested_zero_cost", "unknown"));
  const plan = planProviderRoute(registry, { capabilities: ["reasoning"], operation: "generate", budgetMode: "zero_cost", maxSpend: 0, spent: 0, currency: "EUR" });
  assert.equal(plan.status, "ready");
  assert.equal(plan.selected?.decision, "availability_unknown");
});
test("exhausted capped budget blocks all providers", () => {
  const registry = new UniversalRegistry(["a"]);
  registry.register(adapter("a", "operator_attested_zero_cost"));
  const plan = planProviderRoute(registry, { capabilities: ["reasoning"], operation: "generate", budgetMode: "capped", maxSpend: 10, spent: 10, currency: "EUR" });
  assert.equal(plan.status, "budget_blocked");
  assert.equal(plan.selected, null);
});
test("zero-cost mode rejects nonzero ceiling and invalid budget", () => {
  const registry = new UniversalRegistry();
  assert.throws(() => planProviderRoute(registry, { capabilities: ["reasoning"], operation: "generate", budgetMode: "zero_cost", maxSpend: 1, spent: 0, currency: "EUR" }), /maxSpend=0/);
  assert.throws(() => planProviderRoute(registry, { capabilities: ["reasoning"], operation: "generate", budgetMode: "capped", maxSpend: 1, spent: 2, currency: "EUR" }), /invalid budget/);
});


test("execution falls back after quota exhaustion and preserves the successful provider", async () => {
  const registry = new UniversalRegistry(["first", "second"]);
  const make = (id: string, fails: boolean): ProviderAdapter => ({
    ...adapter(id, "operator_attested_zero_cost"),
    generate: async () => {
      if (fails) throw new Error("429 quota exceeded");
      return { content: "resumed by " + id };
    }
  });
  registry.register(make("first", true));
  registry.register(make("second", false));
  const { executeWithProviderFallback } = await import("./model-router.js");
  const result = await executeWithProviderFallback(registry, {
    capabilities: ["reasoning"], operation: "generate", budgetMode: "zero_cost",
    maxSpend: 0, spent: 0, currency: "EUR"
  }, providerId => ({ taskId: "task-1", prompt: "continue checkpoint", context: { checkpointVersion: 1 } }));
  assert.equal(result.status, "success");
  assert.equal(result.providerId, "second");
  assert.deepEqual(result.attempts.map(item => item.status), ["quota_exhausted", "success"]);
  assert.equal(result.output?.content, "resumed by second");
});

test("execution never falls back to paid or unknown-cost providers in zero-cost mode", async () => {
  const registry = new UniversalRegistry(["free"]);
  registry.register(adapter("free", "operator_attested_zero_cost", "quota_exhausted"));
  registry.register(adapter("paid", "paid"));
  registry.register(adapter("unknown", "unknown"));
  const { executeWithProviderFallback } = await import("./model-router.js");
  const result = await executeWithProviderFallback(registry, {
    capabilities: ["reasoning"], operation: "generate", budgetMode: "zero_cost",
    maxSpend: 0, spent: 0, currency: "EUR"
  }, providerId => ({ taskId: "task-2", prompt: providerId }));
  assert.equal(result.status, "no_eligible_provider");
  assert.deepEqual(result.attempts, []);
  assert.ok(result.plan.rejected.some(item => item.id === "paid"));
  assert.ok(result.plan.rejected.some(item => item.id === "unknown"));
});


test("participant allowlist prevents fallback from escaping Meta Brain assignment", async () => {
  const registry = new UniversalRegistry(["assigned", "outside"]);
  let outsideCalls = 0;
  registry.register({
    ...adapter("assigned", "operator_attested_zero_cost"),
    generate: async () => { throw new Error("429 quota exceeded"); }
  });
  registry.register({
    ...adapter("outside", "operator_attested_zero_cost"),
    generate: async () => { outsideCalls++; return { content: "must not run" }; }
  });
  const { executeWithProviderFallback } = await import("./model-router.js");
  const result = await executeWithProviderFallback(registry, {
    capabilities: ["reasoning"], operation: "generate", budgetMode: "zero_cost",
    maxSpend: 0, spent: 0, currency: "EUR", allowedProviderIds: ["assigned"]
  }, providerId => ({ taskId: "task-identity", prompt: providerId }));
  assert.equal(result.status, "all_candidates_failed");
  assert.deepEqual(result.attempts.map(item => item.providerId), ["assigned"]);
  assert.equal(outsideCalls, 0);
  assert.equal(result.plan.rejected.find(item => item.id === "outside")?.decision, "not_relevant");
});
