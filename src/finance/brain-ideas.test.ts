import test from "node:test";
import assert from "node:assert/strict";
import { readIndicators } from "./indicators.js";
import { runDebate } from "./debate.js";
import { readInvestorLenses } from "./lenses.js";
import { buildTearSheet } from "./tearsheet.js";
import { wrapPublicExchange } from "./ccxt-public.js";
import { parseSecCompanyFacts } from "./live-feeds.js";
import { runMehyBrain } from "./brain.js";
import { replayTape } from "./replay.js";
import { buildSyntheticTape } from "./synthetic-tape.js";
import { decisionAfter } from "./clock.js";
import { clearTrialsRegister, trialCount } from "./skeptic.js";
import { clearSweepMemory } from "./sweep.js";

test("native indicators read RSI, MACD, bands, ATR and VWAP from the tape", () => {
  const tape = buildSyntheticTape();
  const trades = tape.events.filter(event => event.kind === "trade");
  const quotes = tape.events.filter(event => event.kind === "quote");
  const reading = readIndicators(trades, quotes);
  assert.ok(reading.sma);
  assert.ok(reading.rsi);
  assert.ok(reading.atr);
  assert.ok(reading.vwap);
  assert.ok(reading.bollingerUpper);
});

test("bull and bear debate uses specialist evidence", () => {
  const debate = runDebate({
    scoutOk: true,
    liquidityOk: true,
    momentum: "0.02",
    rsi: "55",
    rugOppose: false,
    memeBlocked: false,
    macdHistogram: "0.1"
  });
  assert.equal(debate.winner, "BULL");
  const blocked = runDebate({
    scoutOk: false,
    liquidityOk: false,
    momentum: "-0.02",
    rsi: "80",
    rugOppose: true,
    memeBlocked: true,
    macdHistogram: "-0.1"
  });
  assert.equal(blocked.winner, "BEAR");
});

test("investor lenses stay non disponibile without SEC data", () => {
  const lenses = readInvestorLenses({
    fundamental: null,
    indicators: readIndicators([], []),
    socialPosts: null
  });
  assert.equal(lenses.find(lens => lens.name === "valore")?.stance, "non disponibile");
  assert.equal(lenses.find(lens => lens.name === "sentiment")?.stance, "non disponibile");
});

test("SEC parser keeps assets, liabilities and cash when present", () => {
  const snapshot = parseSecCompanyFacts({
    facts: {
      "us-gaap": {
        Revenues: { units: { USD: [{ val: 10, filed: "2026-11-01", form: "10-K" }] } },
        NetIncomeLoss: { units: { USD: [{ val: 2, filed: "2026-11-01", form: "10-K" }] } },
        Assets: { units: { USD: [{ val: 30, filed: "2026-11-01", form: "10-K" }] } },
        Liabilities: { units: { USD: [{ val: 12, filed: "2026-11-01", form: "10-K" }] } },
        Cash: { units: { USD: [{ val: 4, filed: "2026-11-01", form: "10-K" }] } }
      }
    }
  }, "AAPL", "https://data.sec.gov/example", "2026-12-31T00:00:00.000Z");
  assert.equal(snapshot?.assetsUsd, "30");
  assert.equal(snapshot?.liabilitiesUsd, "12");
  assert.equal(snapshot?.cashUsd, "4");
});

test("tear sheet reports Sharpe, drawdown and exposure", () => {
  const sheet = buildTearSheet({
    equity: ["100", "101", "99", "102"],
    closedPnls: ["2", "-1", "3"],
    barsInPosition: 2,
    bars: 4,
    maxDrawdown: "0.02"
  });
  assert.ok(sheet.sharpe);
  assert.equal(sheet.winRate, "0.66666667");
  assert.equal(sheet.exposure, "0.50000000");
  assert.equal(sheet.maxDrawdown, "0.02");
});

test("ccxt wrapper exposes public reads and blocks orders and credentials", async () => {
  const exchange = wrapPublicExchange("kraken", {
    async fetchTicker() { return { last: 100, bid: 99, ask: 101 }; },
    async fetchOrderBook() { return { bids: [[99, 1]], asks: [[101, 1]] }; },
    async fetchTrades() { return [{ price: 100, amount: 0.1, timestamp: 1798800000000 }]; }
  });
  const ticker = await exchange.fetchTicker("BTC/USD");
  assert.equal(ticker.last, "100");
  assert.throws(() => exchange.createOrder, /createOrder/);
  assert.throws(() => exchange.cancelOrder, /cancelOrder/);
  assert.throws(() => wrapPublicExchange("binance", {
    apiKey: "nope",
    async fetchTicker() { return {}; },
    async fetchOrderBook() { return { bids: [], asks: [] }; },
    async fetchTrades() { return []; }
  }), /credentials/);
});

test("brain records the debate and replay publishes a tear sheet", () => {
  clearTrialsRegister();
  clearSweepMemory();
  const tape = buildSyntheticTape();
  const decision = runMehyBrain({ tape, asOfUtc: decisionAfter(tape.events[40].timestampUtc) });
  assert.match(decision.debate.summary, /BULL/);
  assert.equal(decision.lenses.length, 4);
  assert.ok(decision.indicators.rsi);
  assert.equal(decision.order, null);
  const replay = replayTape(tape);
  assert.ok(replay.tearSheet.maxDrawdown);
  assert.equal(trialCount() >= 9, true);
  assert.equal(replay.orders.length, 0);
});
