export type AgentId = "openai" | "claude" | "gemini" | "grok" | "muse";

export interface AgentResult {
  agent: AgentId;
  provider: string;
  status: "ok" | "inactive" | "error" | "quota_exhausted";
  phase?: "generation" | "review" | "improvement";
  content?: string;
  error?: string;
  durationMs?: number;
}

export interface Agent {
  id: AgentId;
  label: string;
  isConfigured(): boolean;
  run(prompt: string, signal?: AbortSignal): Promise<string>;
}

export interface ChatRequest {
  message: string;
  agents?: AgentId[];
  synthesize?: boolean;
}
