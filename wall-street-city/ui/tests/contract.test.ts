import assert from "node:assert/strict";
import { test } from "node:test";

import { buildDemoSnapshot } from "../src/contract/fixture";
import { validateMarketCitySnapshotVerbose } from "../src/contract/validate";
import { equityRatio, formatMoney, formatPct } from "../src/utils/money";

test("positive demo snapshot validates against market-city.v1", () => {
  const snapshot = buildDemoSnapshot("positive", 2);
  const result = validateMarketCitySnapshotVerbose(snapshot);
  assert.equal(result.ok, true, result.errors.join("; "));
  assert.equal(snapshot.schemaVersion, "market-city.v1");
  assert.equal(snapshot.dataMode, "demo");
  assert.equal(snapshot.source, "demo-fixture");
});

test("negative demo snapshot puts RISK in 'blocked' and still validates", () => {
  const snapshot = buildDemoSnapshot("negative", 1);
  const result = validateMarketCitySnapshotVerbose(snapshot);
  assert.equal(result.ok, true, result.errors.join("; "));
  const risk = snapshot.bots.find((b) => b.id === "RISK");
  assert.ok(risk, "RISK bot must be present");
  assert.equal(risk!.state, "blocked");
});

test("closed-market demo snapshot reports no new flows and a closed market", () => {
  const snapshot = buildDemoSnapshot("closed", 4);
  const result = validateMarketCitySnapshotVerbose(snapshot);
  assert.equal(result.ok, true, result.errors.join("; "));
  assert.equal(snapshot.marketStatus, "closed");
  assert.deepEqual(snapshot.flows, []);
});

test("fixture is deterministic for the same (variant, tick)", () => {
  const a = buildDemoSnapshot("positive", 3);
  const b = buildDemoSnapshot("positive", 3);
  assert.deepEqual(a, b);
});

test("validator rejects a snapshot missing required fields", () => {
  const result = validateMarketCitySnapshotVerbose({ schemaVersion: "market-city.v1" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
});

test("validator rejects fabricated/invalid enum values instead of coercing them", () => {
  const snapshot = buildDemoSnapshot("positive", 0);
  const corrupted = { ...snapshot, feedStatus: "totally-fresh-trust-me" };
  const result = validateMarketCitySnapshotVerbose(corrupted);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.startsWith("feedStatus")));
});

test("money + pct formatting", () => {
  assert.equal(formatMoney(123456, "EUR", "en-US"), "€1,234.56");
  assert.equal(formatPct(3.256), "+3.26%");
  assert.equal(formatPct(null), "—");
  assert.equal(equityRatio(12_000_000, 10_000_000), 1.2);
});
