import "dotenv/config";
import type { AgentId } from "./types.js";

const zeroCostAgentIds = (process.env.EFFECTORY_ZERO_COST_AGENT_IDS ?? "")
  .split(",")
  .map(value => value.trim().toLowerCase())
  .filter((value): value is AgentId => value.length > 0);

export const config = {
  // Bind locally by default; remote hosting must opt in explicitly.
  host: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 3000),
  apiToken: process.env.EFFECTORY_API_TOKEN ?? "",
  timeoutMs: Number(process.env.AGENT_TIMEOUT_MS ?? 45_000),
  // Opt-in allowlist: a configured API key alone never authorizes a provider call.
  // Entries are operator attestations, not proof that provider pricing is free.
  zeroCostAgentIds,
  ollamaEnabled: process.env.EFFECTORY_OLLAMA_ENABLED === "true",
  openai: {
    key: process.env.OPENAI_API_KEY ?? "",
    model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
    baseUrl: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"
  },
  anthropic: {
    key: process.env.ANTHROPIC_API_KEY ?? "",
    model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-20250514",
    baseUrl: "https://api.anthropic.com/v1"
  },
  google: {
    key: process.env.GOOGLE_API_KEY ?? "",
    model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta"
  },
  xai: {
    key: process.env.XAI_API_KEY ?? "",
    model: process.env.GROK_MODEL ?? "grok-3-mini",
    baseUrl: process.env.XAI_BASE_URL ?? "https://api.x.ai/v1"
  },
  firecrawl: {
    apiKey: process.env.FIRECRAWL_API_KEY ?? "",
    keylessEnabled: process.env.FIRECRAWL_KEYLESS_ENABLED === "true"
  },
  muse: {
    key: process.env.MUSE_API_KEY ?? "",
    model: process.env.MUSE_MODEL ?? "",
    baseUrl: process.env.MUSE_BASE_URL ?? ""
  }
};