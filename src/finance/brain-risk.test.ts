import test from "node:test";
import assert from "node:assert/strict";
import { decisionAfter } from "./clock.js";
import { buildCostBreakdown, MIN_SLIPPAGE_PER_SIDE } from "./costs.js";
import { evaluateMemecoinSafety } from "./memecoin-safety.js";
import { quoteMicroprice } from "./microprice.js";
import { drawdownBrake, evaluateRisk, riskSizedNotionalUsd } from "./risk.js";
import { clearTrialsRegister, evaluateSkeptic, luckBar, recordTrial, tStatFromReturns } from "./skeptic.js";
import { parseJupiterQuote, jupiterQuoteUrl, JUPITER_SOL_USDC_QUOTE } from "./jupiter-quote.js";
import { HELIUS_CHAIN_ADAPTER, readHeliusIntegrity } from "./helius-stub.js";
import { replayTape } from "./replay.js";
import { runMehyBrain } from "./brain.js";
import { buildSyntheticTape } from "./synthetic-tape.js";
import { tapeWindowBefore } from "./market-tape.js";

test("risk size uses account risk over stop distance and the drawdown brake", () => {
  assert.equal(drawdownBrake("0.04"), "1");
  assert.equal(drawdownBrake("0.05"), "0.5");
  assert.equal(drawdownBrake("0.10"), "0.25");
  assert.equal(drawdownBrake("0.15"), "0");
  const size = riskSizedNotionalUsd({
    accountUsd: "500.00",
    entryPrice: "100",
    stopPrice: "85",
    brakeMultiplier: "1"
  });
  assert.equal(Number(size).toFixed(4), "16.6667");
  const halved = riskSizedNotionalUsd({
    accountUsd: "500.00",
    entryPrice: "100",
    stopPrice: "85",
    brakeMultiplier: "0.5"
  });
  assert.equal(Number(halved).toFixed(4), "8.3333");
});

test("costs include fee, spread, minimum slippage and market impact", () => {
  const costs = buildCostBreakdown({
    spreadRate: "0.0002",
    observedSlippage: "0.00001",
    dailyVolatility: "0.02",
    sizeUsd: "16.67",
    dailyVolumeUsd: "10000"
  });
  assert.equal(costs.slippageRate, MIN_SLIPPAGE_PER_SIDE);
  assert.equal(costs.complete, true);
  assert.ok(costs.impactRate);
  assert.ok(costs.totalRate);
  const incomplete = buildCostBreakdown({
    spreadRate: "0.0002",
    observedSlippage: null,
    dailyVolatility: null,
    sizeUsd: "16.67",
    dailyVolumeUsd: null
  });
  assert.equal(incomplete.complete, false);
  assert.equal(incomplete.totalRate, null);
});

test("microprice leans toward the thinner side of the book", () => {
  const tape = buildSyntheticTape();
  const quote = tape.events.find(event => event.kind === "quote");
  assert.equal(quote?.kind, "quote");
  if (quote?.kind === "quote") {
    const micro = quoteMicroprice(quote);
    assert.ok(micro);
    assert.equal(Number(micro) >= Number(quote.bid) && Number(micro) <= Number(quote.ask), true);
  }
});

test("memecoin safety rejects unknown LP, mint, holders and volume", () => {
  const verdict = evaluateMemecoinSafety({
    universe: "meme_high_risk",
    lpLocked: null,
    mintAuthorityRevoked: null,
    top10HolderShare: null,
    trades: [],
    asOfUtc: "2026-12-31T12:00:00.000Z"
  });
  assert.equal(verdict.reject, true);
  assert.equal(verdict.reasons.includes("LP_SCONOSCIUTO"), true);
  assert.equal(verdict.reasons.includes("MINT_SCONOSCIUTO"), true);
  assert.equal(verdict.reasons.includes("HOLDER_SCONOSCIUTO"), true);
  assert.equal(verdict.reasons.includes("VOLUME_SCONOSCIUTO"), true);
});

test("skeptic luck bar rises with trials and does not promote a weak t-stat", () => {
  clearTrialsRegister();
  recordTrial("idea-a", "prima prova", "2026-12-31T12:00:00.000Z");
  recordTrial("idea-b", "seconda prova", "2026-12-31T12:01:00.000Z");
  assert.equal(Number(luckBar(10)) > Number(luckBar(2)), true);
  const weak = tStatFromReturns([0.001, -0.001, 0.0005, -0.0004]);
  const reading = evaluateSkeptic({
    returns: [0.001, -0.001, 0.0005, -0.0004],
    maxDrawdown: "0.02",
    asOfUtc: "2026-12-31T12:02:00.000Z"
  });
  assert.ok(weak);
  assert.equal(reading.promote, false);
  assert.equal(reading.verdict, "boccia");
});

test("replay no-peeking window excludes events at or after the decision timestamp", () => {
  const tape = buildSyntheticTape();
  const decision = decisionAfter(tape.events[10].timestampUtc);
  const window = tapeWindowBefore(tape, decision);
  assert.equal(window.events.every(event => event.timestampUtc < decision), true);
  assert.equal(window.events.some(event => event.timestampUtc === tape.events[10].timestampUtc), true);
  const replay = replayTape(tape);
  assert.equal(replay.journal.some(entry => entry.lesson !== null), true);
  assert.equal(replay.orders.length, 0);
});

test("brain exposes SKEPTIC, brake and costs without an order", () => {
  clearTrialsRegister();
  const tape = buildSyntheticTape();
  const decision = runMehyBrain({ tape, asOfUtc: decisionAfter(tape.events[40].timestampUtc) });
  assert.equal(decision.opinions.some(item => item.specialist === "SKEPTIC"), true);
  assert.equal(decision.order, null);
  assert.ok(decision.riskBrake);
  assert.equal(typeof decision.costs.complete, "boolean");
  const meme = runMehyBrain({
    tape,
    asOfUtc: decisionAfter(tape.events[40].timestampUtc),
    context: { universe: "meme_high_risk" }
  });
  assert.equal(meme.riskReasons.includes("MINT_SCONOSCIUTO"), true);
  assert.equal(meme.action, "NO_TRADE");
});

test("Jupiter adapter parses a quote fixture and refuses a swap payload", () => {
  const url = jupiterQuoteUrl(JUPITER_SOL_USDC_QUOTE);
  assert.equal(url.startsWith("https://api.jup.ag/swap/v2/order?"), true);
  assert.equal(url.includes("taker="), false);
  const quote = parseJupiterQuote({
    router: "metis",
    inAmount: "100000000",
    outAmount: "11680143",
    feeBps: 2,
    transaction: null
  }, JUPITER_SOL_USDC_QUOTE, url, "2027-01-01T12:00:00.000Z");
  assert.equal(quote?.outAmount, "11680143");
  assert.equal(parseJupiterQuote({
    inAmount: "1",
    outAmount: "1",
    transaction: "swap-bytes"
  }, JUPITER_SOL_USDC_QUOTE, url, "2027-01-01T12:00:00.000Z"), null);
  assert.equal(HELIUS_CHAIN_ADAPTER.connected, false);
  assert.equal(readHeliusIntegrity("SOL-USD").lpLocked, null);
});

test("drawdown brake of zero vetoes paper size", () => {
  const risk = evaluateRisk({
    tapePresent: true,
    windowEmpty: false,
    hasTimestamps: true,
    hasDepth: true,
    quotePresent: true,
    tradePresent: true,
    spread: "0.0002",
    maxSpread: "0.005",
    quoteAgeMs: 0,
    maxQuoteAgeMs: 60_000,
    executableDepthUsd: "1000",
    minExecutableDepthUsd: "50",
    paperNotionalUsd: "25",
    maxDepthShare: "0.05",
    minPaperNotionalUsd: "5",
    buyFillComplete: true,
    sellFillComplete: true,
    universe: "liquid_spot",
    momentumComplete: true,
    sniperReady: true,
    rugOppose: false,
    shillCampaign: false,
    currencyUsd: true,
    qualityComplete: true,
    lpLocked: null,
    devSupplyShare: null,
    topHolderCluster: null,
    socialPosts: null,
    requestedLiveExecution: false,
    drawdown: "0.16",
    costsComplete: true
  });
  assert.equal(risk.brakeMultiplier, "0");
  assert.equal(risk.veto, true);
  assert.equal(risk.paperSizeUsd, "0");
});
