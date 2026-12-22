export type AgentId = string;

export interface AgentResult {
  agent: AgentId;
  provider: string;
  status: "ok" | "inactive" | "error" | "quota_exhausted" | "unsupported_operation" | "timed_out";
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
  review?(prompt: string, signal?: AbortSignal): Promise<string>;
  improve?(prompt: string, signal?: AbortSignal): Promise<string>;
}

export interface ChatRequest {
  message: string;
  agents?: AgentId[];
  synthesize?: boolean;
}