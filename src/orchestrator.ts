import { getAgent } from "./providers.js";
import { config } from "./config.js";
import { selectParticipants } from "./collaboration.js";
import type { AgentId, AgentResult } from "./types.js";

const META_BRAIN_PROMPT = `You are Effectory's Meta Brain. You receive independent proposals and peer reviews from participating AI agents.
Return BOTH: one recommended result and the strongest alternatives. Evaluate evidence, correctness, task fit, feasibility, safety and validation. Do not decide by majority vote or verbosity. Preserve disagreements and minority views. Never invent sources or claim an agent ran if it did not. Answer in the same language as the user's request.`;

async function runOne(id: AgentId, prompt: string): Promise<AgentResult> {
  const agent = getAgent(id);
  if (!agent) return { agent: id, provider: id, status: "error", error: "Unknown agent" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  const started = Date.now();
  try {
    const content = await agent.run(prompt, controller.signal);
    return { agent: id, provider: agent.label, status: "ok", content, durationMs: Date.now() - started };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown provider error";
    const status = /429|quota|rate.?limit|resource_exhausted|insufficient_quota/i.test(message)
      ? "quota_exhausted" as const : "error" as const;
    return { agent: id, provider: agent.label, status, error: message, durationMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

export async function orchestrate(message: string, selected?: AgentId[], synthesize = true) {
  const selection = selectParticipants(message, selected);
  const participants = selection.participants;
  const eligibleIds = participants.filter(item => item.decision === "selected").map(item => item.agentId);

  const taskBrief = [
    "EFFECTORY TASK BRIEF",
    "Independent generation phase: do not assume other agents' answers exist.",
    "Provide a proposed solution, reasoning, assumptions, risks, and alternatives.",
    "Do not claim external actions or tests that you did not perform.",
    `REQUIRED CAPABILITIES: ${selection.requiredCapabilities.join(", ")}`,
    `USER REQUEST:\n${message}`
  ].join("\n\n");

  // Phase 1: every eligible provider receives the same brief concurrently.
  const results = await Promise.all(eligibleIds.map(id => runOne(id, taskBrief)));
  const successful = results.filter((r): r is AgentResult & { content: string } => r.status === "ok" && Boolean(r.content));

  // Phase 2: proposals are shared only after independent generation has finished.
  const reviewTargets = successful;
  const reviewResults = await Promise.all(successful.map(reviewer => {
    const others = reviewTargets.filter(proposal => proposal.agent !== reviewer.agent);
    if (!others.length) return Promise.resolve(null);
    const reviewBrief = [
      "EFFECTORY PEER REVIEW",
      "Review the other agents' independent proposals. Do not review or rank your own proposal.",
      "Identify concrete strengths, weaknesses, factual gaps, risks, and testable improvements.",
      "Explain disagreements with reasons. Do not defer to provider reputation or majority opinion.",
      `ORIGINAL USER REQUEST:\n${message}`,
      ...others.map(proposal => `PROPOSAL FROM ${proposal.provider}:\n${proposal.content}`)
    ].join("\n\n---\n\n");
    return runOne(reviewer.agent, reviewBrief);
  }));
  const reviews = reviewResults.filter((item): item is AgentResult => item !== null);

  if (!synthesize || successful.length === 0) {
    return {
      answer: successful.map(r => `## ${r.provider}\n${r.content}`).join("\n\n") || "Nessun agente autorizzato dalla policy gratuita ha risposto.",
      requiredCapabilities: selection.requiredCapabilities,
      participants,
      results,
      reviews
    };
  }

  // Meta synthesis is another provider call and must pass the same zero-cost gate.
  const brain = eligibleIds.includes("openai") ? getAgent("openai") : undefined;
  if (brain) {
    const synthesisInput = [
      `USER REQUEST:\n${message}`,
      ...successful.map(r => `AGENT PROPOSAL: ${r.provider}\n${r.content}`),
      ...reviews.filter(r => r.status === "ok").map(r => `PEER REVIEW: ${r.provider}\n${r.content}`)
    ].join("\n\n---\n\n");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const answer = await brain.run(`${META_BRAIN_PROMPT}\n\n${synthesisInput}`, controller.signal);
      return { answer, requiredCapabilities: selection.requiredCapabilities, participants, results, reviews };
    } catch {
      // Preserve all successful proposals and reviews if Meta synthesis fails.
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    answer: successful.map(r => `## ${r.provider}\n${r.content}`).join("\n\n"),
    requiredCapabilities: selection.requiredCapabilities,
    participants,
    results,
    reviews,
    metaStatus: "not_run_cost_policy_or_provider_unavailable"
  };
}
