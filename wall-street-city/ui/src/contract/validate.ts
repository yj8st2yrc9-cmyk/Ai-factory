import type {
  Bot,
  Flow,
  MarketCitySnapshot,
  Portfolio,
  Position,
} from "./schema";

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

const DATA_MODES = new Set(["demo", "replay", "paper"]);
const FEED_STATUSES = new Set(["unavailable", "delayed", "fresh"]);
const FLOW_TYPES = new Set(["simulated_buy", "simulated_sell", "fee"]);
const BOT_STATES = new Set(["idle", "analysing", "ready", "blocked", "offline"]);

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isIntegerCents(v: unknown): v is number {
  return isFiniteNumber(v) && Number.isInteger(v);
}

function isNullableIntegerCents(v: unknown): v is number | null {
  return v === null || isIntegerCents(v);
}

function isIsoString(v: unknown): v is string {
  if (typeof v !== "string" || v.length === 0) return false;
  const t = Date.parse(v);
  return Number.isFinite(t);
}

function validatePortfolio(p: unknown, errors: string[]): p is Portfolio {
  if (typeof p !== "object" || p === null) {
    errors.push("portfolio: missing or not an object");
    return false;
  }
  const o = p as Record<string, unknown>;
  if (typeof o.currency !== "string" || o.currency.length === 0) errors.push("portfolio.currency: expected non-empty string");
  for (const key of ["initialEquity", "equity", "cash", "exposure", "realizedPnl", "unrealizedPnl"] as const) {
    if (!isIntegerCents(o[key])) errors.push(`portfolio.${key}: expected integer cents`);
  }
  return errors.length === 0;
}

function validatePosition(p: unknown, index: number, errors: string[]): p is Position {
  if (typeof p !== "object" || p === null) {
    errors.push(`positions[${index}]: not an object`);
    return false;
  }
  const o = p as Record<string, unknown>;
  const before = errors.length;
  if (typeof o.symbol !== "string" || o.symbol.length === 0) errors.push(`positions[${index}].symbol: expected non-empty string`);
  if (typeof o.sector !== "string" || o.sector.length === 0) errors.push(`positions[${index}].sector: expected non-empty string`);
  if (!isIntegerCents(o.exposure)) errors.push(`positions[${index}].exposure: expected integer cents`);
  if (!isNullableIntegerCents(o.pnl)) errors.push(`positions[${index}].pnl: expected integer cents or null`);
  if (!(o.pnlPct === null || isFiniteNumber(o.pnlPct))) errors.push(`positions[${index}].pnlPct: expected number or null`);
  return errors.length === before;
}

function validateBot(b: unknown, index: number, errors: string[]): b is Bot {
  if (typeof b !== "object" || b === null) {
    errors.push(`bots[${index}]: not an object`);
    return false;
  }
  const o = b as Record<string, unknown>;
  const before = errors.length;
  if (typeof o.id !== "string" || o.id.length === 0) errors.push(`bots[${index}].id: expected non-empty string`);
  if (typeof o.state !== "string" || !BOT_STATES.has(o.state)) errors.push(`bots[${index}].state: expected one of ${[...BOT_STATES].join("|")}`);
  if (!isIsoString(o.updatedAt)) errors.push(`bots[${index}].updatedAt: expected ISO timestamp`);
  if (!(o.summary === null || typeof o.summary === "string")) errors.push(`bots[${index}].summary: expected string or null`);
  return errors.length === before;
}

function validateFlow(f: unknown, index: number, errors: string[]): f is Flow {
  if (typeof f !== "object" || f === null) {
    errors.push(`flows[${index}]: not an object`);
    return false;
  }
  const o = f as Record<string, unknown>;
  const before = errors.length;
  if (typeof o.id !== "string" || o.id.length === 0) errors.push(`flows[${index}].id: expected non-empty string`);
  if (!isIsoString(o.at)) errors.push(`flows[${index}].at: expected ISO timestamp`);
  if (!(o.symbol === null || typeof o.symbol === "string")) errors.push(`flows[${index}].symbol: expected string or null`);
  if (typeof o.type !== "string" || !FLOW_TYPES.has(o.type)) errors.push(`flows[${index}].type: expected one of ${[...FLOW_TYPES].join("|")}`);
  if (!isIntegerCents(o.amount) || (o.amount as number) < 0) errors.push(`flows[${index}].amount: expected non-negative integer cents`);
  if (typeof o.currency !== "string" || o.currency.length === 0) errors.push(`flows[${index}].currency: expected non-empty string`);
  return errors.length === before;
}

/**
 * Validates an unknown payload against market-city.v1 without mutating or
 * guessing any value. On failure the caller must show the feed's error
 * state (see ui/fallback-2d and contract/adapter) rather than render
 * partial/fabricated data.
 */
export function validateMarketCitySnapshot(input: unknown): input is MarketCitySnapshot {
  const { ok } = validateMarketCitySnapshotVerbose(input);
  return ok;
}

export function validateMarketCitySnapshotVerbose(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (typeof input !== "object" || input === null) {
    return { ok: false, errors: ["snapshot: not an object"] };
  }
  const o = input as Record<string, unknown>;

  if (o.schemaVersion !== "market-city.v1") {
    errors.push(`schemaVersion: expected "market-city.v1", got ${JSON.stringify(o.schemaVersion)}`);
  }
  if (!isIsoString(o.asOf)) errors.push("asOf: expected ISO UTC timestamp");
  if (typeof o.dataMode !== "string" || !DATA_MODES.has(o.dataMode)) errors.push(`dataMode: expected one of ${[...DATA_MODES].join("|")}`);
  if (typeof o.source !== "string" || o.source.length === 0) errors.push("source: expected non-empty string");
  if (typeof o.feedStatus !== "string" || !FEED_STATUSES.has(o.feedStatus)) errors.push(`feedStatus: expected one of ${[...FEED_STATUSES].join("|")}`);
  if (typeof o.marketStatus !== "string" || o.marketStatus.length === 0) errors.push("marketStatus: expected non-empty string");

  validatePortfolio(o.portfolio, errors);

  if (!Array.isArray(o.positions)) {
    errors.push("positions: expected array");
  } else {
    o.positions.forEach((p, i) => validatePosition(p, i, errors));
  }

  if (!Array.isArray(o.bots)) {
    errors.push("bots: expected array");
  } else {
    o.bots.forEach((b, i) => validateBot(b, i, errors));
  }

  if (!Array.isArray(o.flows)) {
    errors.push("flows: expected array");
  } else {
    o.flows.forEach((f, i) => validateFlow(f, i, errors));
  }

  return { ok: errors.length === 0, errors };
}

/** Normalises an unrecognised marketStatus to "unknown" instead of crashing — see schema.ts note. */
export function normalizeMarketStatus(value: string): "open" | "closed" | "pre_market" | "after_hours" | "unknown" {
  switch (value) {
    case "open":
    case "closed":
    case "pre_market":
    case "after_hours":
      return value;
    default:
      return "unknown";
  }
}
