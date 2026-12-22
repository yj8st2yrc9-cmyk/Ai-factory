import "dotenv/config";
import type { AgentId } from "./types.js";

const knownAgentIds: AgentId[] = ["openai", "claude", "gemini", "grok", "muse"];
const zeroCostAgentIds = (process.env.EFFECTORY_ZERO_COST_AGENT_IDS ?? "")
  .split(",")
  .map(value => value.trim().toLowerCase())
  .filter((value): value is AgentId => knownAgentIds.includes(value as AgentId));

export const config = {
  host: process.env.HOST ?? "0.0.0.0",
  port: Number(process.env.PORT ?? 3000),
  timeoutMs: Number(process.env.AGENT_TIMEOUT_MS ?? 45_000),
  // Opt-in allowlist: a configured API key alone never authorizes a provider call.
  zeroCostAgentIds,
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
  muse: {
    key: process.env.MUSE_API_KEY ?? "",
    model: process.env.MUSE_MODEL ?? "",
    baseUrl: process.env.MUSE_BASE_URL ?? ""
  }
};
