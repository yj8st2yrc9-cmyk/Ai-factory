import type { AdapterInput, ProviderAdapter } from "../universal-registry.js";

// Deliberately fixed. Neither chat prompts nor environment URLs can change the
// destination, request a model pull, or switch to a cloud tag.
export const OLLAMA_MODEL = "qwen3:1.7b";
const ORIGIN = "http://127.0.0.1:11434";
const MODEL_ID = "8f68893c685c"; // Reviewed local manifest prefix on the Ollama model card.

interface OllamaOptions {
  enabled: boolean;
  zeroCostAttested: boolean;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function localModel(entry: unknown): boolean {
  return isObject(entry) && entry.name === OLLAMA_MODEL &&
    (entry.model === undefined || entry.model === OLLAMA_MODEL) &&
    typeof entry.digest === "string" && entry.digest.startsWith(MODEL_ID) && /^[a-f0-9]{64}$/.test(entry.digest) &&
    isObject(entry.details) && entry.details.format === "gguf" &&
    !entry.remote_host && !entry.remote_model;
}

export function createOllamaAdapter(options: OllamaOptions): ProviderAdapter {
  const { enabled, zeroCostAttested, timeoutMs, fetchImpl = fetch } = options;

  async function request(path: "/api/tags" | "/api/chat", signal: AbortSignal, payload?: object): Promise<unknown> {
    signal.throwIfAborted();
    try {
      const response = await fetchImpl(ORIGIN + path, {
        method: payload ? "POST" : "GET",
        redirect: "error", signal,
        ...(payload ? { headers: { "content-type": "application/json" }, body: JSON.stringify(payload) } : {})
      });
      if (!response.ok) throw new Error();
      return await response.json();
    } catch {
      // Never pass daemon error bodies, prompts or raw transport errors into task logs.
      if (signal.aborted) throw new Error("OLLAMA_ABORTED");
      throw new Error(path === "/api/tags" ? "OLLAMA_UNREACHABLE" : "OLLAMA_CHAT_FAILED");
    }
  }

  async function installed(signal: AbortSignal): Promise<boolean> {
    const tags = await request("/api/tags", signal);
    return isObject(tags) && Array.isArray(tags.models) && tags.models.some(localModel);
  }

  const invoke = async ({ prompt, signal }: AdapterInput, review = false) => {
    if (!enabled || !zeroCostAttested) throw new Error("OLLAMA_BLOCKED");
    if (!prompt.trim()) throw new Error("OLLAMA_EMPTY_PROMPT");
    const deadline = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
    // The dynamic chat path calls the method directly. Re-check the installed
    // model on every operation, even when registry availability was cached.
    if (!await installed(combined)) throw new Error("OLLAMA_LOCAL_MODEL_MISSING_OR_CHANGED");
    const result = await request("/api/chat", combined, {
      model: OLLAMA_MODEL,
      stream: false,
      think: false,
      ...(review ? { format: "json" } : {}),
      messages: [{ role: "user", content: prompt }],
      options: { temperature: 0.2 }
    });
    if (!isObject(result) || result.error || result.model !== OLLAMA_MODEL || result.done !== true ||
        (result.done_reason !== undefined && result.done_reason !== "stop") ||
        !isObject(result.message) || result.message.role !== "assistant" ||
        typeof result.message.content !== "string" || !result.message.content.trim()) {
      throw new Error("OLLAMA_INVALID_OR_INCOMPLETE_RESPONSE");
    }
    return { content: result.message.content.trim() };
  };

  return {
    descriptor: {
      id: "ollama", name: "Ollama / Qwen3 1.7B", kind: "model_agent", transport: "local",
      capabilities: ["reasoning", "analysis", "coding", "review", "documentation", "data"],
      configured: enabled, enabled, availability: "unknown", sideEffectClass: "read_only",
      costStatus: zeroCostAttested ? "operator_attested_zero_cost" : "unknown",
      costEvidence: zeroCostAttested ? "operator_allowlist" : "unknown",
      dataRegion: "Loopback on the Effectory server",
      retention: "Controlled by the local operator",
      policyNotes: ["Requires local Qwen3 weights and a trusted daemon with cloud disabled.", "No automatic model downloads."]
    },
    checkAvailability: async () => {
      if (!enabled || !zeroCostAttested) return "unavailable";
      try {
        return await installed(AbortSignal.timeout(Math.min(timeoutMs, 5000))) ? "available" : "unavailable";
      } catch { return "unavailable"; }
    },
    generate: input => invoke(input),
    review: input => invoke(input, true),
    improve: input => invoke(input)
  };
}
