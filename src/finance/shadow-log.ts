import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { BRAIN_CONTRACT } from "./brain.js";
import type { AssessmentAction } from "./assessment.js";

export const SHADOW_LOG_CONTRACT = "mehy.shadow.log.v1" as const;
/** Durable paper track-record. Lives in the repo working tree, not in dist/ or a cache folder. */
export const DEFAULT_SHADOW_LOG_PATH = "data/mehy/shadow-decisions.jsonl";
export const SHADOW_STARTING_CASH_USD = "500.00";
export const SHADOW_FEE_BPS = "10";

export interface ShadowFillRecord {
  side: "buy" | "sell";
  timestampUtc: string;
  filledNotionalUsd: string;
  filledSize: string;
  vwap: string;
  feeUsd: string;
  complete: boolean;
}

export interface ShadowLogRecord {
  contractVersion: typeof SHADOW_LOG_CONTRACT;
  recordedAtUtc: string;
  instrumentId: string;
  eventKey: string;
  modelVersion: typeof BRAIN_CONTRACT;
  snapshotTimestampUtc: string | null;
  snapshotPrice: string | null;
  btcPrice: string | null;
  action: AssessmentAction;
  decisionId: string;
  reasons: string[];
  risk: {
    veto: boolean;
    reasons: string[];
    brake: string;
    paperSizeUsd: string;
  };
  fill: ShadowFillRecord | null;
  stopPrice: string | null;
  execution: "paper" | "none";
  liveOrder: null;
  paperOnly: true;
}

export function resolveShadowLogPath(explicit?: string | null): string {
  const chosen = explicit?.trim() || process.env.MEHY_SHADOW_LOG?.trim() || DEFAULT_SHADOW_LOG_PATH;
  return isAbsolute(chosen) ? chosen : resolve(process.cwd(), chosen);
}

export function isEphemeralLogPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return /(^|\/)(dist|node_modules|\.cache|tmp|temp)(\/|$)/i.test(normalized)
    || normalized.startsWith("/tmp/")
    || normalized.startsWith("/var/tmp/");
}

export function appendShadowRecord(path: string, record: ShadowLogRecord): void {
  if (isEphemeralLogPath(path)) {
    throw new Error(`Shadow log path is not durable: ${path}`);
  }
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, `${JSON.stringify(record)}\n`, { encoding: "utf8" });
}

export function loadShadowLog(path: string): ShadowLogRecord[] {
  if (!existsSync(path)) return [];
  const text = readFileSync(path, "utf8");
  const records: ShadowLogRecord[] = [];
  for (const [index, line] of text.split("\n").entries()) {
    if (!line.trim()) continue;
    const parsed = JSON.parse(line) as ShadowLogRecord;
    if (parsed.contractVersion !== SHADOW_LOG_CONTRACT || parsed.liveOrder !== null || parsed.paperOnly !== true) {
      throw new Error(`Shadow log line ${index + 1} is not a paper record`);
    }
    records.push(parsed);
  }
  return records;
}
