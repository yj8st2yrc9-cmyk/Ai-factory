import test from "node:test";
import assert from "node:assert/strict";
import { orchestrate, phaseOutcome, runOne } from "./orchestrator.js";
import { InMemoryTaskStore, type TaskEventRecord } from "./task-store.js";
import type { Agent } from "./types.js";

function agent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: "test-agent",
    label: "Test Agent",
    isConfigured: () => true,
    async run() { return "ok"; },
    ...overrides
  };
}

test("reports unsupported review operation without pretending it ran", async () => {
  const result = await runOne("test-agent", "review this", "review", agent(), 50);
  assert.equal(result.status, "unsupported_operation");
  assert.match(result.error ?? "", /does not implement review/);
});

test("classifies quota exhaustion explicitly", async () => {
  const result = await runOne("test-agent", "generate", "generation", agent({
    async run() { throw new Error("429 rate limit quota exceeded"); }
  }), 50);
  assert.equal(result.status, "quota_exhausted");
});

test("enforces timeout even when adapter ignores AbortSignal", async () => {
  const result = await runOne("test-agent", "generate", "generation", agent({
    async run() { return new Promise<string>(() => undefined); }
  }), 10);
  assert.equal(result.status, "timed_out");
  assert.match(result.error ?? "", /timed out after 10ms/);
});


test("classifies zero-agent phases as skipped", () => {
  assert.equal(phaseOutcome([], 0), "skipped");
});

test("classifies a single successful agent phase as completed without implying collaboration", () => {
  assert.equal(phaseOutcome([{ agent: "one", provider: "one", status: "ok", content: "output" }], 1), "completed");
});

test("classifies partial collaboration when some attempted agents fail", () => {
  assert.equal(phaseOutcome([
    { agent: "one", provider: "one", status: "ok", content: "output" },
    { agent: "two", provider: "two", status: "quota_exhausted", error: "quota" }
  ], 2), "partial");
});

test("classifies a phase with no successful agents as failed", () => {
  assert.equal(phaseOutcome([
    { agent: "one", provider: "one", status: "timed_out" }
  ], 1), "failed");
});

test("reports unsupported improve operation explicitly", async () => {
  const result = await runOne("test-agent", "improve this", "improvement", agent(), 50);
  assert.equal(result.status, "unsupported_operation");
  assert.match(result.error ?? "", /does not implement improvement/);
});

test("aborts the provider signal when its timeout expires", async () => {
  let observedSignal: AbortSignal | undefined;
  const result = await runOne("test-agent", "generate", "generation", agent({
    async run(_prompt, signal) {
      observedSignal = signal;
      return new Promise<string>(() => undefined);
    }
  }), 10);
  assert.equal(result.status, "timed_out");
  assert.equal(observedSignal?.aborted, true);
});


function orchestrationHarness(ids: string[], agents: Map<string, Agent>) {
  const store = new InMemoryTaskStore();
  const resultPromise = orchestrate("Implement and verify a TypeScript feature", undefined, true, {
    taskStore: store,
    selectParticipants: () => ({
      requiredCapabilities: ["reasoning", "coding"],
      participants: ids.map(agentId => ({
        agentId, provider: agentId, capabilities: ["reasoning", "coding"],
        declaredCapabilities: ["reasoning", "coding"], verifiedCapabilities: [],
        matchedCapabilities: ["coding"], decision: "selected" as const,
        reason: "Test-only selected participant"
      }))
    }),
    resolveAgent: id => agents.get(id)
  });
  return { store, resultPromise };
}

function successfulTestAgent(id: string, content = "## Evidence\\nUnverified test evidence.\\n## Assumptions\\nNone.\\n## Risks\\nLow.\\n## Validation\\nNot run.") : Agent {
  return {
    id, label: id, isConfigured: () => true,
    async run() { return content; },
    async review(prompt) {
      const target = prompt.match(/TARGET ARTIFACT ID: ([a-f0-9]{24})/)?.[1];
      return JSON.stringify({ reviews: target ? [{
        targetArtifactId: target, criterionAssessments: [], unsupportedClaims: [],
        criticalFindings: [], confidence: 0.8
      }] : [] });
    },
    async improve() { return "## Evidence\\nImproved, unverified evidence.\\n## Assumptions\\nNone.\\n## Risks\\nLow.\\n## Validation\\nNot run."; }
  };
}

test("orchestrator records zero-agent generation as skipped and returns no decision", async () => {
  const { store, resultPromise } = orchestrationHarness([], new Map());
  const result = await resultPromise;
  const events = await store.getEvents(result.taskId);
  const generation = events.find(event => event.type === "phase_status" && (event.payload as any).phase === "generation");
  assert.equal((generation?.payload as any).status, "skipped");
  assert.equal((generation?.payload as any).attempted, 0);
  assert.equal(result.results.length, 0);
  assert.equal(result.artifacts.length, 0);
  assert.equal(result.metaStatus, "no_decision");
});

test("orchestrator keeps one-agent output while explicitly skipping collaboration phases", async () => {
  const agents = new Map([["agent-one", successfulTestAgent("agent-one")]]);
  const { store, resultPromise } = orchestrationHarness(["agent-one"], agents);
  const result = await resultPromise;
  const events = await store.getEvents(result.taskId);
  const statuses = events.filter(event => event.type === "phase_status").map(event => ({
    phase: (event.payload as any).phase, status: (event.payload as any).status
  }));
  assert.equal(result.results.filter(item => item.status === "ok").length, 1);
  assert.equal(result.artifacts.some(item => item.agent === "agent-one" && item.phase === "generation"), true);
  assert.equal(events.at(-1)?.type, "task_completed");
  assert.equal((events.at(-1)?.payload as any).phaseStatuses.generation, "completed");
  assert.deepEqual(statuses, [
    { phase: "generation", status: "completed" },
    { phase: "peer_review", status: "skipped" },
    { phase: "cross_improvement", status: "skipped" },
    { phase: "post_improvement_review", status: "skipped" }
  ]);
});

test("orchestrator preserves successful proposal when another agent exhausts quota", async () => {
  const agents = new Map<string, Agent>([
    ["agent-good", successfulTestAgent("agent-good", "## Evidence\\nUnverified evidence.\\n## Assumptions\\nNone.\\n## Risks\\nQuota failure elsewhere.\\n## Validation\\nNot run.")],
    ["agent-quota", {
      id: "agent-quota", label: "agent-quota", isConfigured: () => true,
      async run() { throw new Error("429 rate limit quota exceeded"); }
    }]
  ]);
  const { store, resultPromise } = orchestrationHarness(["agent-good", "agent-quota"], agents);
  const result = await resultPromise;
  const events = await store.getEvents(result.taskId);
  const generationStatus = events.find(event => event.type === "phase_status" && (event.payload as any).phase === "generation");
  const recorded = events.find(event => event.type === "generation_results_recorded");
  assert.equal((generationStatus?.payload as any).status, "partial");
  assert.equal((generationStatus?.payload as any).attempted, 2);
  assert.equal((generationStatus?.payload as any).succeeded, 1);
  assert.equal(result.results.find(item => item.agent === "agent-quota")?.status, "quota_exhausted");
  assert.equal(result.artifacts.some(item => item.agent === "agent-good"), true);
  assert.equal((recorded?.payload as any).results.some((item: any) => item.agent === "agent-good" && item.content), true);
  assert.equal((recorded?.payload as any).results.some((item: any) => item.agent === "agent-quota" && item.status === "quota_exhausted"), true);
});


test("orchestrator returns generated outputs and reports event persistence failure", async () => {
  class OneEventFailsStore extends InMemoryTaskStore {
    protected override async persist(record: TaskEventRecord): Promise<void> {
      if (record.type === "generation_results_recorded") throw new Error("disk unavailable");
      await super.persist(record);
    }
  }
  const store = new OneEventFailsStore();
  const agents = new Map([["agent-one", successfulTestAgent("agent-one")]]);
  const result = await orchestrate("Implement and verify a TypeScript feature", undefined, true, {
    taskStore: store,
    selectParticipants: () => ({
      requiredCapabilities: ["reasoning", "coding"],
      participants: [{
        agentId: "agent-one", provider: "agent-one", capabilities: ["reasoning", "coding"],
        declaredCapabilities: ["reasoning", "coding"], verifiedCapabilities: [],
        matchedCapabilities: ["coding"], decision: "selected" as const,
        reason: "Test-only selected participant"
      }]
    }),
    resolveAgent: id => agents.get(id)
  });
  assert.equal(result.executionStatus, "completed_with_persistence_errors");
  assert.equal(result.persistenceStatus, "failed");
  assert.match(result.persistenceErrors.join(" "), /generation_results_recorded: disk unavailable/);
  assert.equal(result.results.some(item => item.agent === "agent-one" && item.status === "ok"), true);
  assert.equal(result.artifacts.some(item => item.agent === "agent-one"), true);
  assert.equal(result.phaseStatuses.generation, "completed");
  const events = await store.getEvents(result.taskId);
  assert.equal(events.some(event => event.type === "generation_results_recorded"), false);
  assert.equal(events.some(event => event.type === "task_failed"), false);
});

test("orchestrator passes recorded generation performance into participant selection", async () => {
  const store = new InMemoryTaskStore();
  await store.appendEvent({
    taskId: "historical-task",
    type: "generation_results_recorded",
    payload: { results: [
      { agent: "agent-history", status: "ok", phase: "generation", durationMs: 240 }
    ] }
  });
  let observedHistory: Record<string, { attempts: number; successes: number; successRate: number; meanLatencyMs?: number }> | undefined;
  const result = await orchestrate("Implement and verify a TypeScript feature", undefined, true, {
    taskStore: store,
    selectParticipants: (_request, _requested, history) => {
      observedHistory = history;
      return { requiredCapabilities: ["reasoning", "coding"], participants: [] };
    }
  });
  assert.equal(observedHistory?.["agent-history"].attempts, 1);
  assert.equal(observedHistory?.["agent-history"].successRate, 1);
  assert.equal(observedHistory?.["agent-history"].meanLatencyMs, 240);
  assert.deepEqual(result.performanceHistory, {
    source: "process_memory_or_custom",
    tasksAnalyzed: 1,
    agentsMeasured: 1
  });
  assert.equal(result.results.length, 0);
});


test("orchestrator persists versioned checkpoints at start, after generation, and completion", async () => {
  const agents = new Map([[ "agent-one", successfulTestAgent("agent-one") ]]);
  const { store, resultPromise } = orchestrationHarness(["agent-one"], agents);
  const result = await resultPromise;
  const events = await store.getEvents(result.taskId);
  const checkpoints = events.filter(event => event.type === "checkpoint_saved")
    .map(event => (event.payload as any).checkpoint);
  assert.equal(checkpoints.length, 6);
  assert.deepEqual(checkpoints.map(item => item.revision), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(checkpoints.map(item => item.currentStep), [
    "generation", "peer_review", "cross_improvement", "post_improvement_review", "meta_decision", "completed"
  ]);
  assert.equal(checkpoints[0].budget.mode, "zero_cost");
  assert.equal(checkpoints[0].budget.maxSpend, 0);
  assert.equal(checkpoints[2].status, "in_progress");
  assert.equal(checkpoints[5].status, "completed");
  assert.equal(checkpoints[5].pendingSteps.length, 0);
});


test("orchestrator routes generation through the gateway and records the actual assigned provider", async () => {
  const store = new InMemoryTaskStore();
  const calls: Array<{ providerIds?: string[]; operation: string }> = [];
  const gateway = {
    async execute(request: { taskId: string; prompt: string; operation: "generate" | "review" | "improve"; allowedProviderIds?: string[] }) {
      calls.push({ providerIds: request.allowedProviderIds, operation: request.operation });
      return { status: "success" as const, providerId: request.allowedProviderIds?.[0] ?? "unknown",
        output: { content: "## Evidence\nGateway evidence.\n## Assumptions\nNone.\n## Risks\nNone.\n## Validation\nNot run." },
        attempts: [{ providerId: request.allowedProviderIds?.[0] ?? "unknown", status: "success" }] };
    }
  };
  const result = await orchestrate("Implement and verify a TypeScript feature", ["agent-one"], false, {
    taskStore: store, agentGateway: gateway as any,
    selectParticipants: () => ({ requiredCapabilities: ["reasoning", "coding"], participants: [{
      agentId: "agent-one", provider: "agent-one", capabilities: ["reasoning", "coding"],
      declaredCapabilities: ["reasoning", "coding"], verifiedCapabilities: [],
      matchedCapabilities: ["coding"], decision: "selected" as const, reason: "gateway integration test"
    }] })
  });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { providerIds: ["agent-one"], operation: "generate" });
  assert.equal(result.results[0]?.agent, "agent-one");
  assert.equal(result.results[0]?.status, "ok");
  const events = await store.getEvents(result.taskId);
  assert.equal(events.some(event => event.type === "generation_results_recorded"), true);
});


test("gateway execution preserves logical agent identity separately from provider identity", async () => {
  const store = new InMemoryTaskStore();
  const result = await orchestrate("Implement and verify a TypeScript feature", undefined, false, {
    taskStore: store,
    selectParticipants: () => ({
      requiredCapabilities: ["reasoning", "coding"],
      participants: [{ agentId: "logical-agent-7", provider: "provider-x", capabilities: ["reasoning", "coding"],
        declaredCapabilities: ["reasoning", "coding"], verifiedCapabilities: [], matchedCapabilities: ["coding"],
        decision: "selected" as const, reason: "Test-only selected participant" }]
    }),
    agentGateway: { async execute() { return { status: "success" as const, providerId: "provider-x",
      output: { content: "## Evidence\\nEvidence.\\n## Assumptions\\nNone.\\n## Risks\\nLow.\\n## Validation\\nNot run." }, attempts: [] }; } } as any
  });
  const generated = result.results.find(item => item.status === "ok");
  assert.equal(generated?.agent, "logical-agent-7");
  assert.equal(generated?.provider, "provider-x");
  assert.equal(result.artifacts.some(item => item.agent === "logical-agent-7"), true);
});
