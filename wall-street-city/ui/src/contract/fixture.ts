// Deterministic, declaredly-synthetic demo fixture for market-city.v1 (spec §5, §8).
// `source` is always "demo-fixture" and `dataMode` is always "demo" so the UI (and anyone
// reading a snapshot) can never mistake this for real market or portfolio data.
//
// Three required demo scenarios (spec §8: "demo positiva/negativa e mercato chiuso"):
//   buildDemoSnapshot("positive", tick)
//   buildDemoSnapshot("negative", tick)
//   buildDemoSnapshot("closed",   tick)
//
// `tick` is an integer frame counter, not wall-clock time: the same (variant, tick) pair
// always produces byte-identical output, which is what makes this fixture deterministic
// and unit-testable (see tests/contract.test.ts).

import { mulberry32, pick, rangeInt } from "../utils/prng";
import type { Bot, Flow, MarketCitySnapshot, Position } from "./schema";
import { TRADING_FLOOR_ROLES } from "./schema";

export type DemoVariant = "positive" | "negative" | "closed";

const SECTORS = ["technology", "energy", "industry", "finance", "healthcare", "other"] as const;

const SYMBOLS_BY_SECTOR: Record<(typeof SECTORS)[number], string[]> = {
  technology: ["MHY-TEC", "NOVA", "QBIT", "SYNX"],
  energy: ["VOLT", "HLIX", "GRID"],
  industry: ["FORG", "TRAK", "MILL"],
  finance: ["LDGR", "VAULT", "COIN"],
  healthcare: ["CURA", "GENE"],
  other: ["MISC"],
};

const BASE_EPOCH = Date.UTC(2026, 0, 1, 9, 30, 0); // fixed demo epoch — never wall-clock

function isoAt(tick: number, offsetMinutes: number): string {
  return new Date(BASE_EPOCH + tick * 60_000 + offsetMinutes * 60_000).toISOString();
}

function buildPositions(rng: () => number, bias: number): Position[] {
  const positions: Position[] = [];
  for (const sector of SECTORS) {
    for (const symbol of SYMBOLS_BY_SECTOR[sector]) {
      const exposure = rangeInt(rng, 40_000, 2_400_000); // 400€ .. 24 000€, in cents
      const pnlPct = Number((bias + (rng() - 0.5) * 6).toFixed(2));
      const pnl = Math.round((exposure * pnlPct) / 100);
      positions.push({ symbol, sector, exposure, pnl, pnlPct });
    }
  }
  return positions;
}

function buildBots(rng: () => number, variant: DemoVariant): Bot[] {
  const states = ["idle", "analysing", "ready", "blocked", "offline"] as const;
  return TRADING_FLOOR_ROLES.map((role, i) => {
    // RISK goes "blocked" in the negative scenario to demonstrate the veto room (spec §3).
    // SNIPER never goes beyond "ready" here — it only ever observes, never executes.
    let state: (typeof states)[number];
    if (role === "RISK") state = variant === "negative" ? "blocked" : "ready";
    else if (role === "SNIPER") state = pick(rng, ["idle", "analysing", "ready"] as const);
    else state = pick(rng, states);

    return {
      id: role,
      state,
      updatedAt: isoAt(0, i),
      summary:
        state === "offline"
          ? null
          : `${role.toLowerCase()} demo summary — synthetic, not a real observation`,
    };
  });
}

function buildFlows(rng: () => number, tick: number, variant: DemoVariant): Flow[] {
  if (variant === "closed") return []; // closed market: no new simulated activity
  const flowCount = Math.min(tick, 6); // one additional flow accrues per tick, capped
  const flows: Flow[] = [];
  for (let i = 0; i < flowCount; i++) {
    const sector = pick(rng, SECTORS);
    const symbol = pick(rng, SYMBOLS_BY_SECTOR[sector]);
    const type = pick(rng, ["simulated_buy", "simulated_sell", "fee"] as const);
    const amount = type === "fee" ? rangeInt(rng, 50, 900) : rangeInt(rng, 5_000, 180_000);
    flows.push({
      id: `demo-flow-${i}`,
      at: isoAt(i, 0),
      symbol: type === "fee" ? null : symbol,
      type,
      amount,
      currency: "EUR",
    });
  }
  return flows;
}

export function buildDemoSnapshot(variant: DemoVariant, tick = 0): MarketCitySnapshot {
  const rng = mulberry32(variant === "positive" ? 1001 : variant === "negative" ? 2002 : 3003);
  const bias = variant === "positive" ? 4 : variant === "negative" ? -4 : 0;

  const initialEquity = 10_000_000; // 100 000.00 in the portfolio currency
  const drift = variant === "positive" ? tick * 18_000 : variant === "negative" ? -tick * 14_000 : 0;
  const equity = Math.max(0, initialEquity + drift);
  const cash = Math.round(equity * 0.22);
  const exposure = equity - cash;
  const unrealizedPnl = equity - initialEquity;
  const realizedPnl = variant === "closed" ? 0 : Math.round(unrealizedPnl * 0.3);

  return {
    schemaVersion: "market-city.v1",
    asOf: isoAt(tick, 0),
    dataMode: "demo",
    source: "demo-fixture",
    feedStatus: variant === "closed" ? "delayed" : "fresh",
    marketStatus: variant === "closed" ? "closed" : "open",
    portfolio: {
      currency: "EUR",
      initialEquity,
      equity,
      cash,
      exposure,
      realizedPnl,
      unrealizedPnl,
    },
    positions: buildPositions(rng, bias),
    bots: buildBots(rng, variant),
    flows: buildFlows(rng, tick, variant),
  };
}
