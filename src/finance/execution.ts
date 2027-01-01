import type { MehyPaperDecision } from "./paper-decision.js";

export interface ExecutionRequest {
  decision: MehyPaperDecision;
  instrumentId: string;
}

export interface ExecutionResult {
  mode: "paper" | "live";
  accepted: boolean;
  liveOrder: null;
  reason: string;
}

export interface ExecutionAdapter {
  mode: "paper" | "live";
  submit(request: ExecutionRequest): Promise<ExecutionResult>;
}

/** Default path. Simulated only. Never creates a live order. */
export function createPaperExecutionAdapter(): ExecutionAdapter {
  return {
    mode: "paper",
    async submit(request) {
      return {
        mode: "paper",
        accepted: request.decision.execution === "paper",
        liveOrder: null,
        reason: request.decision.execution === "paper" ? "Fill paper simulato" : "Nessuna esecuzione paper"
      };
    }
  };
}

export interface LiveExecutionGate {
  optIn?: string;
  apiKey?: string;
  apiSecret?: string;
}

/**
 * Scaffolding only. This adapter never sends an order.
 * It refuses unless the owner sets the flag and credentials, and even then it refuses
 * because live trading is not implemented in this repository.
 */
export function createLiveExecutionAdapter(gate: LiveExecutionGate = {}): ExecutionAdapter {
  return {
    mode: "live",
    async submit() {
      if (gate.optIn !== "true") {
        throw new Error("Live execution refused: MEHY_LIVE_EXECUTION is not true");
      }
      if (!gate.apiKey || !gate.apiSecret) {
        throw new Error("Live execution refused: broker credentials are missing");
      }
      throw new Error("Live execution refused: real order routing is not implemented");
    }
  };
}

export function selectExecutionAdapter(gate: LiveExecutionGate = {}): ExecutionAdapter {
  if (gate.optIn === "true") return createLiveExecutionAdapter(gate);
  return createPaperExecutionAdapter();
}
