import test from "node:test";
import assert from "node:assert/strict";
import { runMehyBrain } from "./brain.js";
import { decisionAfter } from "./clock.js";
import { readLeverage, type FundingPoint } from "./leverage.js";
import { evaluateMemecoinSafety } from "./memecoin-safety.js";
import { clearOpenRiskBook, readPortfolioRisk, setOpenRisk } from "./portfolio-risk.js";
import { mergeSolanaRug, parseGoPlusSolana, parseRugCheck } from "./solana-rug.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

function history(values: number[]): FundingPoint[] {
  return values.map((relativeFundingRate, index) => ({
    timestampUtc: `2026-12-30T${String(index).padStart(2, "0")}:00:00.000Z`,
    relativeFundingRate
  }));
}

test("extreme relative funding blocks a new long and missing funding does not relax limits", () => {
  const tape = buildSyntheticTape();
  const asOfUtc = decisionAfter(tape.events[40].timestampUtc);
  const calm = readLeverage({
    instrumentId: "SYN-BTC",
    asOfUtc,
    relativeFundingRate: 0.00001,
    observedAtUtc: tape.events[40].timestampUtc,
    history: history(Array.from({ length: 24 }, (_, index) => index * 0.000001)),
    openInterest: 10
  });
  const extreme = readLeverage({
    instrumentId: "SYN-BTC",
    asOfUtc,
    relativeFundingRate: 0.01,
    observedAtUtc: tape.events[40].timestampUtc,
    history: history(Array.from({ length: 24 }, (_, index) => index * 0.000001)),
    openInterest: 10
  });
  const missing = readLeverage({
    instrumentId: "SYN-BTC",
    asOfUtc,
    relativeFundingRate: null,
    observedAtUtc: null,
    history: [],
    openInterest: null
  });
  assert.equal(extreme.crowdedLongs, true);
  assert.equal(missing.status, "non disponibile");
  assert.equal(missing.crowdedLongs, false);
  const blocked = runMehyBrain({ tape, asOfUtc, leverage: extreme });
  const plain = runMehyBrain({ tape, asOfUtc, leverage: calm });
  const absent = runMehyBrain({ tape, asOfUtc, leverage: missing });
  assert.equal(blocked.riskReasons.includes("FUNDING_LONG_AFFOLLATO"), true);
  assert.notEqual(blocked.action, "PAPER_LONG_CANDIDATE");
  assert.equal(absent.riskReasons.includes("FUNDING_NON_DISPONIBILE"), true);
  assert.equal(absent.riskVeto, plain.riskVeto);
});

test("portfolio cap blocks a new entry and higher correlation shrinks the cap", () => {
  clearOpenRiskBook();
  setOpenRisk("ETH-USD", 0.012);
  const tight = readPortfolioRisk({ instrumentId: "BTC-USD", proposedRiskFraction: 0.005, correlation: 0.2 });
  const shrunk = readPortfolioRisk({ instrumentId: "BTC-USD", proposedRiskFraction: 0.005, correlation: 0.95 });
  assert.equal(tight.blocked, true);
  assert.equal(Number(shrunk.totalCap) < Number(tight.totalCap), true);
  const tape = buildSyntheticTape();
  const decision = runMehyBrain({ tape, asOfUtc: decisionAfter(tape.events[40].timestampUtc), correlation: 0.2 });
  assert.equal(decision.riskReasons.includes("PORTAFOGLIO_OLTRE_TETTO"), true);
  assert.notEqual(decision.action, "PAPER_LONG_CANDIDATE");
  clearOpenRiskBook();
});

test("meme RUG still rejects missing freeze, mint, LP and holders", () => {
  const verdict = evaluateMemecoinSafety({
    universe: "meme_high_risk",
    lpLocked: null,
    mintAuthorityRevoked: null,
    freezeAuthorityRevoked: null,
    top10HolderShare: null,
    trades: [],
    asOfUtc: "2026-12-31T12:00:00.000Z"
  });
  assert.equal(verdict.reject, true);
  assert.equal(verdict.reasons.includes("FREEZE_SCONOSCIUTO"), true);
  const merged = mergeSolanaRug(
    parseGoPlusSolana({ result: {} }, "mint", "2026-12-31T12:00:00.000Z"),
    parseRugCheck({}, "2026-12-31T12:00:00.000Z"),
    "2026-12-31T12:01:00.000Z"
  );
  assert.equal(merged, null);
});
