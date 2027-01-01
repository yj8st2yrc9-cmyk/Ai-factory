// market-city.v1 — read-only contract with Grok's data adapter (see spec §5).
// This UI never writes to, nor modifies, the upstream data adapter. It only
// consumes snapshots shaped exactly like this and renders them.
//
// Units: every monetary figure is an INTEGER number of minor currency units
// (cents). pnlPct is in percentage points (e.g. 3.25 means +3.25%). `null`
// always means "missing data" — it is never coerced to 0, and the UI must
// render a distinct "no data" state instead of guessing a value.

export type DataMode = "demo" | "replay" | "paper";
export type FeedStatus = "unavailable" | "delayed" | "fresh";

// The brief does not enumerate marketStatus values explicitly. Assumption
// (stated once, here): a closed-market/pre/after state plus "unknown" for
// when the upstream adapter itself doesn't know. Treated as an opaque
// string everywhere else so an unrecognised value degrades to "unknown"
// instead of crashing the UI.
export type MarketStatus = "open" | "closed" | "pre_market" | "after_hours" | "unknown";

export type FlowType = "simulated_buy" | "simulated_sell" | "fee";

export type BotState = "idle" | "analysing" | "ready" | "blocked" | "offline";

/** The seven fixed Trading Floor roles named in spec §3. Nothing else is rendered as a station. */
export const TRADING_FLOOR_ROLES = [
  "SCOUT",
  "QUANT",
  "FUNDAMENTAL",
  "RISK",
  "SIGNAL",
  "SNIPER",
  "JOURNAL",
] as const;
export type TradingFloorRole = (typeof TRADING_FLOOR_ROLES)[number];

export interface Portfolio {
  currency: string; // ISO 4217, e.g. "USD"
  initialEquity: number; // integer cents
  equity: number; // integer cents
  cash: number; // integer cents
  exposure: number; // integer cents
  realizedPnl: number; // integer cents
  unrealizedPnl: number; // integer cents
}

export interface Position {
  symbol: string;
  sector: string; // free-form sector label (e.g. "technology", "energy", "finance", ...)
  exposure: number; // integer cents
  pnl: number | null; // integer cents
  pnlPct: number | null; // percentage points
}

export interface Bot {
  id: string; // expected to match one of TRADING_FLOOR_ROLES (case-insensitive); unmatched ids are ignored by the floor
  state: BotState;
  updatedAt: string; // ISO UTC
  summary: string | null;
}

export interface Flow {
  id: string;
  at: string; // ISO UTC
  symbol: string | null;
  type: FlowType;
  amount: number; // integer cents, always >= 0; direction comes from `type`
  currency: string;
}

export interface MarketCitySnapshot {
  schemaVersion: "market-city.v1";
  asOf: string; // ISO UTC
  dataMode: DataMode;
  source: string;
  feedStatus: FeedStatus;
  marketStatus: MarketStatus;
  portfolio: Portfolio;
  positions: Position[];
  bots: Bot[];
  flows: Flow[];
}
