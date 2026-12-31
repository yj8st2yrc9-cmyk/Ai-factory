import test from "node:test";
import assert from "node:assert/strict";
import { LIBRARY_INVENTORY, installedLibraries } from "./library-inventory.js";
import {
  EQUITY_ADAPTER,
  RADAR_UNIVERSE,
  TRADING212_ADAPTER,
  parseKrakenTicker,
  type KrakenTickerPayload
} from "./public-radar.js";

const payload: KrakenTickerPayload = {
  error: [],
  result: {
    XXBTZUSD: row("49000.0", "49010.0", "49100.0", "50000.0", "10.5"),
    XETHZUSD: row("1500.00", "1501.00", "1502.00", "1600.00", "100.25"),
    SOLUSD: row("59.32", "59.33", "59.33", "60.35", "500000"),
    XDGUSD: row("0.04586", "0.04588", "0.04593", "0.04703", "80000000"),
    PEPEUSD: row("0.000003725", "0.000003726", "0.000003726", "0.000003980", "600000000000"),
    BONKUSD: row("0.000001875", "0.000001878", "0.000001873", "0.000001948", "100000000000"),
    WIFUSD: row("0.10", "0.11", "0.1142", "0.1183", "10")
  }
};

function row(bid: string, ask: string, last: string, open: string, volume: string) {
  return {
    a: [ask, "1", "1"] as [string, string, string],
    b: [bid, "1", "1"] as [string, string, string],
    c: [last, "1"] as [string, string],
    v: ["1", volume] as [string, string],
    o: open
  };
}

test("keeps USD pairs, refuses to call a move an opportunity, and separates universes", () => {
  const observations = parseKrakenTicker(payload, "2026-12-31T17:32:00.000Z");
  assert.equal(observations.length, RADAR_UNIVERSE.length);
  assert.equal(observations.every(item => item.currency === "USD"), true);
  assert.equal(observations.every(item => item.isOpportunity === false), true);
  assert.equal(observations.every(item => item.eventTimestampUtc === null), true);
  assert.equal(observations.every(item => item.executableDepth === null), true);
  const btc = observations.find(item => item.instrumentId === "BTC-USD");
  const pepe = observations.find(item => item.instrumentId === "PEPE-USD");
  const wif = observations.find(item => item.instrumentId === "WIF-USD");
  assert.equal(btc?.universe, "liquid_spot");
  assert.equal(pepe?.universe, "meme_high_risk");
  assert.equal(btc?.sessionMove?.startsWith("-"), true);
  assert.equal(wif?.liquidityClass, "insufficient_observed_notional");
  assert.match(wif?.exclusionReason ?? "", /not executable depth/);
  assert.equal(pepe?.liquidityClass, "observed_notional_ok");
});

test("does not install the listed repositories or connect Trading 212", () => {
  assert.equal(LIBRARY_INVENTORY.length, 37);
  assert.deepEqual(installedLibraries(), []);
  assert.equal(LIBRARY_INVENTORY.find(item => item.url.endsWith("backtrader"))?.license, "GPL-3.0");
  assert.equal(LIBRARY_INVENTORY.find(item => item.url.endsWith("agentkit"))?.decision, "reject_install");
  assert.equal(TRADING212_ADAPTER.status, "unavailable");
  assert.equal(TRADING212_ADAPTER.execution, "none");
  assert.equal(EQUITY_ADAPTER.status, "unavailable");
});
