import { config } from "./config.js";
import type { Agent, AgentId } from "./types.js";

async function readJson(response: Response): Promise<any> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.error?.message ?? body?.message ?? response.statusText;
    throw new Error(`Provider returned ${response.status}: ${message}`);
  }
  return body;
}

function openAICompatible(id: AgentId, label: string, key: string, model: string, baseUrl: string): Agent {
  const run = async (prompt: string, signal?: AbortSignal): Promise<string> => {
    const data = await readJson(await fetch(`${baseUrl}/chat/completions`, {
      method: "POST", signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "You are an expert AI agent in the Effectory multi-agent system. Give a clear, accurate, useful answer. State uncertainty and do not invent facts." },
          { role: "user", content: prompt }
        ],
        temperature: 0.4
      })
    }));
    return data.choices?.[0]?.message?.content ?? "Provider returned no text.";
  };
  return { id, label, isConfigured: () => Boolean(key), run, review: run, improve: run };
}

export const agents: Agent[] = [
  openAICompatible("openai", "ChatGPT / OpenAI", config.openai.key, config.openai.model, config.openai.baseUrl),
  (() => {
    const run = async (prompt: string, signal?: AbortSignal): Promise<string> => {
      const data = await readJson(await fetch(`${config.anthropic.baseUrl}/messages`, {
        method: "POST", signal,
        headers: { "content-type": "application/json", "x-api-key": config.anthropic.key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model: config.anthropic.model, max_tokens: 1800,
          system: "You are an expert agent in Effectory. Be accurate, concise, and explicit about uncertainty.",
          messages: [{ role: "user", content: prompt }]
        })
      }));
      return (data.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("\n");
    };
    return { id: "claude", label: "Claude / Anthropic", isConfigured: () => Boolean(config.anthropic.key), run, review: run, improve: run };
  })(),
  (() => {
    const run = async (prompt: string, signal?: AbortSignal): Promise<string> => {
      const url = `${config.google.baseUrl}/models/${config.google.model}:generateContent?key=${encodeURIComponent(config.google.key)}`;
      const data = await readJson(await fetch(url, {
        method: "POST", signal, headers: { "content-type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: "You are an expert agent in Effectory. Be accurate and explicit about uncertainty." }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 1800 }
        })
      }));
      return data.candidates?.[0]?.content?.parts?.map((x: any) => x.text ?? "").join("\n") ?? "Provider returned no text.";
    };
    return { id: "gemini", label: "Gemini / Google", isConfigured: () => Boolean(config.google.key), run, review: run, improve: run };
  })(),
  openAICompatible("grok", "Grok / xAI", config.xai.key, config.xai.model, config.xai.baseUrl),
  {
    id: "muse", label: "Muse (API da configurare)",
    isConfigured: () => false,
    async run() {
      throw new Error("Muse non è ancora collegato: serve identificare il fornitore e il formato della sua API.");
    }
  }
];

/** Allows a future provider adapter to join without editing the orchestrator. */
export function registerAgentAdapter(agent: Agent): void {
  if (!agent.id.trim() || !agent.label.trim()) throw new Error("Agent id and label are required");
  if (agents.some(existing => existing.id === agent.id)) throw new Error("Duplicate agent id: " + agent.id);
  agents.push(agent);
}

export function getAgent(id: AgentId): Agent | undefined {
  return agents.find(agent => agent.id === id);
}
