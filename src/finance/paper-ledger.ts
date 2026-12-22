import type {
  MetaPaperOrder,
  PaperBook,
  PaperPosition,
  PaperSleeve,
  SleeveAllocation
} from "./types.js";

function finitePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a finite positive number`);
  }
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function findPosition(positions: PaperPosition[], symbol: string): PaperPosition | undefined {
  return positions.find(position => position.symbol === symbol);
}

/**
 * Creates one virtual book split into market sleeves. Allocations are fractions
 * of the single total capital; no additional Meta portfolio is created.
 */
export function createPaperBook(
  initialCapital: number,
  allocations: SleeveAllocation[],
  currency = "EUR"
): PaperBook {
  finitePositive(initialCapital, "initialCapital");
  if (!allocations.length) throw new Error("At least one sleeve allocation is required");

  const ids = new Set<string>();
  const totalWeight = allocations.reduce((sum, allocation) => {
    if (!allocation.id.trim() || !allocation.label.trim()) throw new Error("Sleeve id and label are required");
    if (ids.has(allocation.id)) throw new Error(`Duplicate sleeve id: ${allocation.id}`);
    ids.add(allocation.id);
    if (!Number.isFinite(allocation.weight) || allocation.weight <= 0) {
      throw new Error(`Invalid allocation weight for ${allocation.id}`);
    }
    return sum + allocation.weight;
  }, 0);

  if (Math.abs(totalWeight - 1) > 1e-8) {
    throw new Error("Sleeve weights must sum to 1");
  }

  const sleeves: PaperSleeve[] = allocations.map(allocation => {
    const cash = roundMoney(initialCapital * allocation.weight);
    return {
      id: allocation.id,
      label: allocation.label,
      market: allocation.market,
      initialCash: cash,
      cash,
      positions: []
    };
  });

  // Correct any cent-rounding remainder in the final sleeve, preserving total capital.
  const allocated = roundMoney(sleeves.reduce((sum, sleeve) => sum + sleeve.initialCash, 0));
  const remainder = roundMoney(initialCapital - allocated);
  sleeves[sleeves.length - 1].initialCash = roundMoney(sleeves[sleeves.length - 1].initialCash + remainder);
  sleeves[sleeves.length - 1].cash = sleeves[sleeves.length - 1].initialCash;

  return { mode: "paper", currency, initialCapital: roundMoney(initialCapital), sleeves, events: [] };
}

/**
 * Applies a simulated fill only when the order carries Meta Brain authority.
 * This function has no broker connection and cannot place a live order.
 */
export function executeMetaPaperOrder(book: PaperBook, order: MetaPaperOrder): PaperBook {
  if (order.authority !== "meta") throw new Error("Only Meta Brain may authorize portfolio orders");
  if (!order.decisionId.trim()) throw new Error("decisionId is required");
  if (!order.timestamp.trim()) throw new Error("timestamp is required");
  if (!/^[A-Z0-9._:/-]{1,32}$/.test(order.symbol.trim().toUpperCase())) {
    throw new Error("Invalid instrument symbol");
  }
  finitePositive(order.quantity, "quantity");
  finitePositive(order.referencePrice, "referencePrice");
  if (!Number.isFinite(order.feeBps) || order.feeBps < 0 || order.feeBps > 10_000) {
    throw new Error("feeBps must be between 0 and 10000");
  }

  const sleeveIndex = book.sleeves.findIndex(sleeve => sleeve.id === order.sleeveId);
  if (sleeveIndex < 0) throw new Error(`Unknown sleeve: ${order.sleeveId}`);

  const sleeve = book.sleeves[sleeveIndex];
  const symbol = order.symbol.trim().toUpperCase();
  const notional = roundMoney(order.quantity * order.referencePrice);
  const fee = roundMoney(notional * order.feeBps / 10_000);
  const positions = sleeve.positions.map(position => ({ ...position }));
  const existing = findPosition(positions, symbol);
  let cash = sleeve.cash;
  let realizedPnl = 0;

  if (order.side === "buy") {
    const totalCost = roundMoney(notional + fee);
    if (totalCost > cash + 1e-8) throw new Error("Insufficient paper cash in sleeve");
    cash = roundMoney(cash - totalCost);
    if (existing) {
      const totalQuantity = existing.quantity + order.quantity;
      existing.averageEntryPrice = ((existing.quantity * existing.averageEntryPrice) + totalCost) / totalQuantity;
      existing.quantity = totalQuantity;
    } else {
      positions.push({ symbol, quantity: order.quantity, averageEntryPrice: totalCost / order.quantity });
    }
  } else {
    if (!existing || order.quantity > existing.quantity + 1e-8) {
      throw new Error("Paper sell quantity exceeds the position; short selling is disabled");
    }
    realizedPnl = roundMoney((order.referencePrice - existing.averageEntryPrice) * order.quantity - fee);
    cash = roundMoney(cash + notional - fee);
    existing.quantity = Math.max(0, existing.quantity - order.quantity);
    if (existing.quantity <= 1e-8) {
      const index = positions.findIndex(position => position.symbol === symbol);
      positions.splice(index, 1);
    }
  }

  const updatedSleeve: PaperSleeve = { ...sleeve, cash, positions };
  const sleeves = book.sleeves.map((item, index) => index === sleeveIndex ? updatedSleeve : item);
  const event = {
    id: `${order.decisionId}:${book.events.length + 1}`,
    decisionId: order.decisionId,
    authority: "meta" as const,
    sleeveId: order.sleeveId,
    symbol,
    side: order.side,
    quantity: order.quantity,
    referencePrice: order.referencePrice,
    notional,
    fee,
    realizedPnl,
    cashAfter: cash,
    timestamp: order.timestamp
  };

  return { ...book, sleeves, events: [...book.events, event] };
}

export function getPaperBookSummary(book: PaperBook) {
  return {
    mode: book.mode,
    currency: book.currency,
    initialCapital: book.initialCapital,
    totalCash: roundMoney(book.sleeves.reduce((sum, sleeve) => sum + sleeve.cash, 0)),
    totalAllocatedInitialCash: roundMoney(book.sleeves.reduce((sum, sleeve) => sum + sleeve.initialCash, 0)),
    sleeveCount: book.sleeves.length,
    tradeCount: book.events.length,
    realizedPnl: roundMoney(book.events.reduce((sum, event) => sum + event.realizedPnl, 0))
  };
}
