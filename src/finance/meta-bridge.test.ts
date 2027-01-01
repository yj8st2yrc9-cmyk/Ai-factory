import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MEHY_FEEDS } from "./feeds.js";
import { parseFinanceInstrument } from "./instrument-request.js";
import { runMehyFinanceRequest } from "./meta-bridge.js";
import type { LiveRadarTapeResult } from "./live-radar-tape.js";
import { buildRadarSyntheticTape } from "./synthetic-tape.js";

test("finance requests resolve Italian and English instrument names", () => {
  assert.deepEqual(parseFinanceInstrument("Analizza ethereum sul Radar", "BTC-USD"), { status: "named", instrumentId: "ETH-USD" });
  assert.deepEqual(parseFinanceInstrument("paper trading su Solana", "BTC-USD"), { status: "named", instrumentId: "SOL-USD" });
  assert.deepEqual(parseFinanceInstrument("Radar Mehy", "SYN-BTC"), { status: "default", instrumentId: "SYN-BTC" });
  assert.equal(parseFinanceInstrument("Analizza cardano", "BTC-USD").status, "unsupported");
});

test("offline finance requests stay synthetic and name the instrument", async () => {
  const result = await runMehyFinanceRequest("Analizza ethereum in paper trading", { liveFeeds: false });
  assert.equal(result.instrumentId, "ETH-USD");
  assert.equal(result.dataSource, "nastro sintetico paper");
  assert.equal(result.blocked, false);
  assert.equal(result.brain.instrumentId, "ETH-USD");
  assert.match(result.summary, /Strumento ETH-USD/);
  assert.match(result.summary, /nastro sintetico paper/);
  assert.match(result.summary, /Timestamp dato:/);
  assert.match(result.summary, /RISK/);
  assert.equal(result.brain.order, null);
});

test("live finance requests use the Kraken tape for the named instrument", async () => {
  const tape = buildRadarSyntheticTape("SOL-USD");
  const liveTape: LiveRadarTapeResult = {
    instrumentId: "SOL-USD",
    tape: { ...tape, venue: "kraken", source: "recorded" },
    asOfUtc: "2026-12-31T12:20:00.000Z",
    market: {
      status: "ready",
      source: "Kraken pubblico: trade e book",
      sourceUrl: "https://api.kraken.com/0/public/",
      observedAtUtc: tape.events.at(-1)?.timestampUtc ?? null,
      reason: null
    }
  };
  const result = await runMehyFinanceRequest("Analizza solana", {
    liveFeeds: true,
    loadFeeds: async () => DEFAULT_MEHY_FEEDS,
    loadLiveTape: async instrumentId => {
      assert.equal(instrumentId, "SOL-USD");
      return liveTape;
    }
  });
  assert.equal(result.instrumentId, "SOL-USD");
  assert.equal(result.brain.instrumentId, "SOL-USD");
  assert.equal(result.brain.venue, "kraken");
  assert.equal(result.dataSource, "Kraken pubblico: trade e book");
  assert.match(result.summary, /Kraken pubblico: trade e book/);
  assert.doesNotMatch(result.summary, /nastro sintetico/);
});

test("missing, stale or unsupported live data blocks the decision", async () => {
  const missing = await runMehyFinanceRequest("Analizza bitcoin", {
    liveFeeds: true,
    loadFeeds: async () => DEFAULT_MEHY_FEEDS,
    loadLiveTape: async () => ({
      instrumentId: "BTC-USD",
      tape: null,
      asOfUtc: "2026-12-31T12:20:00.000Z",
      market: {
        status: "unavailable",
        source: "Kraken pubblico: trade e book",
        sourceUrl: "https://api.kraken.com/0/public/",
        observedAtUtc: null,
        reason: "Kraken non ha restituito trade pubblici"
      }
    })
  });
  assert.equal(missing.blocked, true);
  assert.equal(missing.brain.action, "NO_TRADE");
  assert.equal(missing.brain.instrumentId, "none");
  assert.match(missing.summary, /Decisione bloccata/);
  assert.match(missing.summary, /Kraken non ha restituito trade pubblici/);
  assert.doesNotMatch(missing.summary, /sintetico/);

  const stale = await runMehyFinanceRequest("Analizza ETH", {
    liveFeeds: true,
    loadFeeds: async () => DEFAULT_MEHY_FEEDS,
    loadLiveTape: async () => ({
      instrumentId: "ETH-USD",
      tape: buildRadarSyntheticTape("ETH-USD"),
      asOfUtc: "2026-12-31T13:00:00.000Z",
      market: {
        status: "stale",
        source: "Kraken pubblico: trade e book",
        sourceUrl: "https://api.kraken.com/0/public/",
        observedAtUtc: "2026-12-31T12:10:00.000Z",
        reason: "Il nastro Kraken è stantio"
      }
    })
  });
  assert.equal(stale.blocked, true);
  assert.match(stale.summary, /stantio/);
  assert.equal(stale.brain.venue, "none");

  const unsupported = await runMehyFinanceRequest("Analizza cardano in paper trading", { liveFeeds: true });
  assert.equal(unsupported.blocked, true);
  assert.match(unsupported.summary, /non supportato/);
});
