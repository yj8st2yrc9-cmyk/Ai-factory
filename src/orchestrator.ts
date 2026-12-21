import { agents, getAgent } from "./providers.js";
import { config } from "./config.js";
import type { AgentId, AgentResult } from "./types.js";

const META_BRAIN_PROMPT = `You are Effectory's Meta Brain. You receive a user request and independent answers from specialist AI agents.
Produce one coherent answer: resolve contradictions where evidence allows, preserve useful disagreements, identify uncertainty, and never claim an agent ran if it did not. Do not invent sources or facts. Answer in the same language as the user's request.`;

async function runOne(id: AgentId, prompt: string): Promise<AgentResult> {
  const agent = getAgent(id);
  if (!agent) return { agent: id, provider: id, status: "error", error: "Unknown agent" };
  if (!agent.isConfigured()) return { agent: id, provider: agent.label, status: "inactive", error: "API key/configuration missing" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  const started = Date.now();
  try {
    const content = await agent.run(prompt, controller.signal);
    return { agent: id, provider: agent.label, status: "ok", content, durationMs: Date.now() - started };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown provider error";
    return { agent: id, provider: agent.label, status: "error", error: message, durationMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

export async function orchestrate(message: string, selected?: AgentId[], synthesize = true) {
  const ids = selected?.length ? selected : agents.map(agent => agent.id).filter(id => id !== "muse");
  const results = await Promise.all(ids.map(id => runOne(id, message)));
  const successful = results.filter((r): r is AgentResult & { content: string } => r.status === "ok" && Boolean(r.content));

  if (!synthesize || successful.length === 0) {
    return { answer: successful.map(r => `## ${r.provider}\n${r.content}`).join("\n\n") || "Nessun agente configurato ha risposto.", results };
  }

  const brain = getAgent("openai");
  if (brain?.isConfigured()) {
    const synthesisInput = [
      `USER REQUEST:\n${message}`,
      ...successful.map(r => `AGENT: ${r.provider}\nANSWER:\n${r.content}`)
    ].join("\n\n---\n\n");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const answer = await brain.run(`${META_BRAIN_PROMPT}\n\n${synthesisInput}`, controller.signal);
      return { answer, results };
    } catch {
      // If the Meta Brain provider fails, preserve all successful specialist answers.
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    answer: "Meta Brain non configurato: ecco le risposte separate degli agenti disponibili. Configura OPENAI_API_KEY per attivare la sintesi automatica.",
    results
  };
}