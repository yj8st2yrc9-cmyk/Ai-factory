import test from "node:test";
import assert from "node:assert/strict";
import { createPaperBook, executeMetaPaperOrder, getPaperBookSummary } from "./paper-ledger.js";
import type { MetaPaperOrder, SleeveAllocation } from "./types.js";

const allocations: SleeveAllocation[] = [
  "equities", "etfs", "forex", "commodities", "crypto",
  "bonds", "derivatives", "macro", "rates", "multi_asset"
].map((market, index) => ({
  id: `sleeve-${index + 1}`,
  label: `Market ${index + 1}`,
  market: market as SleeveAllocation["market"],
  weight: 0.1
}));

const baseOrder: MetaPaperOrder = {
  authority: "meta",
  decisionId: "meta-decision-001",
  sleeveId: "sleeve-1",
  symbol: "AAPL",
  side: "buy",
  quantity: 1,
  referencePrice: 100,
  feeBps: 10,
  timestamp: "2026-12-22T00:00:00.000Z"
};

test("splits one €500 virtual book into ten €50 market sleeves", () => {
  const book = createPaperBook(500, allocations);
  const summary = getPaperBookSummary(book);
  assert.equal(summary.sleeveCount, 10);
  assert.equal(summary.totalAllocatedInitialCash, 500);
  assert.equal(summary.totalCash, 500);
  assert.equal(summary.tradeCount, 0);
});

test("only Meta-authorized simulated orders are accepted and ledger is immutable", () => {
  const book = createPaperBook(500, allocations);
  const next = executeMetaPaperOrder(book, baseOrder);
  assert.equal(book.events.length, 0);
  assert.equal(next.events.length, 1);
  assert.equal(next.sleeves[0].cash, 39.9);
  assert.equal(next.sleeves[0].positions[0].symbol, "AAPL");
  assert.equal(next.sleeves[0].positions[0].quantity, 1);
});

test("blocks insufficient cash and short selling", () => {
  const book = createPaperBook(500, allocations);
  assert.throws(() => executeMetaPaperOrder(book, { ...baseOrder, quantity: 2 }), /Insufficient paper cash/);
  assert.throws(() => executeMetaPaperOrder(book, { ...baseOrder, side: "sell" }), /short selling is disabled/);
});

test("records realized P&L and fees after a simulated round trip", () => {
  const book = createPaperBook(500, allocations);
  const bought = executeMetaPaperOrder(book, baseOrder);
  const sold = executeMetaPaperOrder(bought, {
    ...baseOrder,
    decisionId: "meta-decision-002",
    side: "sell",
    referencePrice: 110
  });
  assert.equal(sold.sleeves[0].positions.length, 0);
  assert.equal(sold.events[1].realizedPnl, 9.79);
  assert.equal(getPaperBookSummary(sold).tradeCount, 2);
});

test("rejects orders without Meta authority at runtime", () => {
  const book = createPaperBook(500, allocations);
  assert.throws(
    () => executeMetaPaperOrder(book, { ...baseOrder, authority: "agent" } as unknown as MetaPaperOrder),
    /Only Meta Brain/
  );
});
