import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";
import { DEFAULT_MEHY_FEEDS } from "./feeds.js";
import {
  clearLiveRadarTapeCache,
  loadLiveRadarTape
} from "./live-radar-tape.js";
import { readRadarTab } from "./radar-report.js";
import { mapRadarScreen, renderRadarHtml } from "./radar-view.js";
import type { KrakenDepthPayload, KrakenTradesPayload } from "./kraken-tape.js";

const depth = (bid: string, ask: string): KrakenDepthPayload => ({
  error: [],
  result: {
    XXBTZUSD: {
      bids: [
        [bid, "1.200", 1798740336],
        ["49000.00000", "0.800", 1798740335]
      ],
      asks: [
        [ask, "1.100", 1798740337],
        ["49100.00000", "0.900", 1798740334]
      ]
    }
  }
});

const trades: KrakenTradesPayload = {
  error: [],
  result: {
    last: "1798740337138386762",
    XXBTZUSD: [
      ["49010.00000", "0.01000000", 1798740300.1, "s", "l", "", 1],
      ["49020.00000", "0.02000000", 1798740310.2, "b", "m", "", 2],
      ["49030.00000", "0.01500000", 1798740320.3, "b", "l", "", 3],
      ["49040.00000", "0.01200000", 1798740330.4, "s", "m", "", 4],
      ["49050.00000", "0.01100000", 1798740335.5, "b", "l", "", 5],
      ["49055.00000", "0.01300000", 1798740338.6, "b", "m", "", 6],
      ["49060.00000", "0.01400000", 1798740340.7, "s", "l", "", 7],
      ["49065.00000", "0.01600000", 1798740342.8, "b", "m", "", 8],
      ["49070.00000", "0.01700000", 1798740344.9, "b", "l", "", 9]
    ]
  }
};

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

test("live Radar tape uses public Kraken trades and depth, with cache", async () => {
  clearLiveRadarTapeCache();
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async input => {
    const url = String(input);
    calls.push(url);
    assert.equal(url.startsWith("https://api.kraken.com/0/public/"), true);
    assert.equal(/key|secret|token/i.test(url), false);
    return jsonResponse(url.includes("/Trades") ? trades : depth("49069.40000", "49069.50000"));
  };
  const first = await loadLiveRadarTape("BTC-USD", {
    fetchImpl,
    minGapMs: 0,
    retries: 0,
    now: () => "2026-12-31T18:05:46.000Z",
    nowMs: () => Date.parse("2026-12-31T18:05:46.000Z")
  });
  const second = await loadLiveRadarTape("BTC-USD", {
    fetchImpl,
    minGapMs: 0,
    retries: 0,
    now: () => "2026-12-31T18:05:50.000Z",
    nowMs: () => Date.parse("2026-12-31T18:05:50.000Z")
  });
  assert.equal(first.market.status, "ready");
  assert.equal(first.tape?.source, "recorded");
  assert.equal(first.tape?.venue, "kraken");
  assert.equal(first.tape?.instrumentId, "BTC-USD");
  assert.equal(first.tape?.events.some(event => event.kind === "trade"), true);
  assert.equal(first.tape?.events.some(event => event.kind === "quote"), true);
  assert.equal(calls.length, 2);
  assert.equal(second.tape?.events.length, first.tape?.events.length);
});

test("missing Kraken data stays unavailable and is never replaced with a synthetic tape", async () => {
  clearLiveRadarTapeCache();
  const missing = await loadLiveRadarTape("BTC-USD", {
    minGapMs: 0,
    retries: 0,
    skipCache: true,
    now: () => "2026-12-31T18:05:46.000Z",
    fetchImpl: async () => jsonResponse({ error: ["EGeneral:Temporary failure"], result: {} })
  });
  assert.equal(missing.tape, null);
  assert.equal(missing.market.status, "unavailable");
  const report = readRadarTab(missing.tape, DEFAULT_MEHY_FEEDS, "live", "BTC-USD", {
    asOfUtc: missing.asOfUtc,
    market: missing.market
  });
  assert.equal(report.tapeSource, "unavailable");
  assert.equal(report.brain.action, "NO_TRADE");
  assert.equal(report.brain.riskVeto, true);
  assert.equal(report.tape.lastTrade, null);
  assert.equal(report.tape.lastQuote, null);
  const model = mapRadarScreen(report, missing.asOfUtc);
  assert.equal(model.price, "non disponibile");
  assert.equal(model.spread, "non disponibile");
  assert.equal(model.depth, "non disponibile");
  assert.equal(model.sourceLabel, "non disponibile");
  assert.equal(model.dataTimestamp, "non disponibile");
  assert.equal(model.bids.length, 0);
  const html = renderRadarHtml(model);
  assert.match(html, /non disponibile/);
  assert.doesNotMatch(html, /97\.240/);
});

test("stale Kraken quotes stay visible as stale and do not become synthetic", async () => {
  clearLiveRadarTapeCache();
  const loaded = await loadLiveRadarTape("BTC-USD", {
    minGapMs: 0,
    retries: 0,
    skipCache: true,
    maxQuoteAgeMs: 60_000,
    now: () => "2026-12-31T18:05:46.000Z",
    nowMs: () => Date.parse("2026-12-31T18:05:46.000Z"),
    fetchImpl: async input => jsonResponse(String(input).includes("/Trades") ? trades : depth("49069.40000", "49069.50000"))
  });
  const stale = await loadLiveRadarTape("BTC-USD", {
    minGapMs: 0,
    retries: 0,
    maxQuoteAgeMs: 60_000,
    now: () => "2026-12-31T18:08:00.000Z",
    nowMs: () => Date.parse("2026-12-31T18:05:50.000Z"),
    fetchImpl: async () => {
      throw new Error("cache should serve the previous public tape");
    }
  });
  assert.equal(loaded.market.status, "ready");
  assert.equal(stale.market.status, "stale");
  assert.equal(stale.tape?.source, "recorded");
  const report = readRadarTab(stale.tape, DEFAULT_MEHY_FEEDS, "live", "BTC-USD", {
    asOfUtc: stale.asOfUtc,
    market: stale.market
  });
  assert.equal(report.tapeSource, "recorded");
  assert.equal(report.brain.riskReasons.includes("QUOTE_STALE"), true);
  const model = mapRadarScreen(report, stale.asOfUtc);
  assert.equal(model.price, "non disponibile");
  assert.equal(model.freshness, "stantio");
  assert.notEqual(model.dataTimestamp, "non disponibile");
});

test("live Radar route feeds the brain with the injected Kraken tape", async () => {
  clearLiveRadarTapeCache();
  const loaded = await loadLiveRadarTape("ETH-USD", {
    minGapMs: 0,
    retries: 0,
    skipCache: true,
    now: () => "2026-12-31T18:05:46.000Z",
    fetchImpl: async input => {
      const url = String(input);
      if (url.includes("/Trades")) {
        return jsonResponse({
          error: [],
          result: {
            last: "1",
            XETHZUSD: [
              ["3398.10000", "0.40000000", 1798740300.1, "s", "l", "", 1],
              ["3398.40000", "0.35000000", 1798740310.2, "b", "m", "", 2],
              ["3398.80000", "0.42000000", 1798740320.3, "b", "l", "", 3],
              ["3399.00000", "0.38000000", 1798740330.4, "s", "m", "", 4],
              ["3399.20000", "0.41000000", 1798740335.5, "b", "l", "", 5],
              ["3399.50000", "0.39000000", 1798740338.6, "b", "m", "", 6],
              ["3399.70000", "0.36000000", 1798740340.7, "s", "l", "", 7],
              ["3399.90000", "0.43000000", 1798740342.8, "b", "m", "", 8],
              ["3400.00000", "0.37000000", 1798740344.9, "b", "l", "", 9]
            ]
          }
        });
      }
      return jsonResponse({
        error: [],
        result: {
          XETHZUSD: {
            bids: [
              ["3400.10000", "1.200", 1798740336],
              ["3399.80000", "0.800", 1798740335]
            ],
            asks: [
              ["3400.20000", "1.100", 1798740337],
              ["3400.50000", "0.900", 1798740334]
            ]
          }
        }
      });
    }
  });
  assert.equal(loaded.market.status, "ready");
  assert.equal(loaded.tape?.instrumentId, "ETH-USD");
  const app = createApp({
    apiToken: "test-token",
    logger: false,
    liveFeeds: true,
    loadFeeds: async () => DEFAULT_MEHY_FEEDS,
    loadLiveTape: async instrumentId => {
      assert.equal(instrumentId, "ETH-USD");
      return loaded;
    }
  });
  try {
    const page = await app.inject({ method: "GET", url: "/radar?strumento=ETH-USD" });
    assert.equal(page.statusCode, 200);
    assert.match(page.body, /Feed live/);
    assert.match(page.body, /Kraken pubblico: trade e book/);
    assert.match(page.body, /Dato:/);
    assert.match(page.body, /3\.400,00|3\.400,10|3\.400,20/);
    assert.doesNotMatch(page.body, /3\.418,00/);
    const data = await app.inject({ method: "GET", url: "/radar/data?strumento=ETH-USD" });
    const body = data.json();
    assert.equal(body.feedMode, "live");
    assert.equal(body.tape.instrumentId, "ETH-USD");
    assert.equal(body.tape.venue, "kraken");
    assert.equal(body.tapeSource, "recorded");
    assert.equal(body.brain.contractVersion, "mehy.brain.v1");
    assert.equal(body.orders.length, 0);
    assert.equal(body.market.status, "ready");
  } finally {
    await app.close();
  }
});

test("offline Radar stays synthetic when live feeds are disabled", async () => {
  const app = createApp({ apiToken: "test-token", logger: false, liveFeeds: false });
  try {
    const page = await app.inject({ method: "GET", url: "/radar?strumento=BTC-USD" });
    assert.equal(page.statusCode, 200);
    assert.match(page.body, /Feed sintetici/);
    assert.match(page.body, /nastro sintetico paper/);
    const data = await app.inject({ method: "GET", url: "/radar/data?strumento=BTC-USD" });
    assert.equal(data.json().tapeSource, "synthetic");
    assert.equal(data.json().tape.venue, "synthetic");
  } finally {
    await app.close();
  }
});
