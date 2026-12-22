import test from "node:test";
import assert from "node:assert/strict";
import { AgentGateway } from "./agent-gateway.js";
import { UniversalRegistry, type ProviderAdapter } from "./universal-registry.js";
import { InMemoryTaskStore } from "./task-store.js";

function adapter(id: string, run: () => Promise<{content:string}>): ProviderAdapter {
  return { descriptor: { id, name:id, kind:"model_agent", capabilities:["reasoning"], transport:"http_api",
    costStatus:"operator_attested_zero_cost", costEvidence:"operator_allowlist", configured:true, enabled:true,
    availability:"available", operationGrants:["generate"], sideEffectClass:"read_only", dataRegion:"unknown",
    retention:"unknown", policyNotes:[] }, generate: run };
}
test("gateway checkpoints execution, records quota exhaustion and persists fallback output", async () => {
  const registry = new UniversalRegistry(["a","b"]);
  registry.register(adapter("a", async () => { throw new Error("429 quota exceeded"); }));
  registry.register(adapter("b", async () => ({content:"continued by b"})));
  const store = new InMemoryTaskStore();
  const gateway = new AgentGateway(registry, store);
  const result = await gateway.execute({ taskId:"gateway-1", prompt:"continue", capabilities:["reasoning"], operation:"generate" });
  assert.equal(result.status, "success");
  if (result.status === "success") {
    assert.equal(result.providerId, "b");
    assert.equal(result.output.content, "continued by b");
  }
  const events = await store.getEvents("gateway-1");
  assert.deepEqual(events.map(item=>item.type), [
    "agent_execution_started","agent_provider_attempt","agent_provider_attempt",
    "provider_quota_exhausted","agent_provider_attempt","agent_provider_attempt","agent_output_recorded"
  ]);
});
test("gateway fails closed when only paid or unknown-cost providers exist", async () => {
  const registry = new UniversalRegistry();
  registry.register({ ...adapter("paid", async()=>({content:"must not run"})),
    descriptor: { ...adapter("paid", async()=>({content:"must not run"})).descriptor, costStatus:"paid", costEvidence:"unknown" } });
  const store = new InMemoryTaskStore();
  const result = await new AgentGateway(registry, store).execute({
    taskId:"gateway-2", prompt:"do not spend", capabilities:["reasoning"], operation:"generate"
  });
  assert.equal(result.status, "no_eligible_provider");
  assert.deepEqual(result.attempts, []);
  assert.equal((await store.getEvents("gateway-2")).at(-1)?.type, "agent_execution_blocked");
});
test("gateway rejects missing task identifiers before creating events", async () => {
  const store = new InMemoryTaskStore();
  const gateway = new AgentGateway(new UniversalRegistry(), store);
  await assert.rejects(() => gateway.execute({taskId:" ",prompt:"x",capabilities:["reasoning"],operation:"generate"}), /required/);
  assert.equal((await store.listTasks()).length, 0);
});
