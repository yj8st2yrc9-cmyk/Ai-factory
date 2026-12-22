export type MarketDomain =
  | "equities" | "etfs" | "forex" | "commodities" | "crypto"
  | "bonds" | "derivatives" | "macro" | "rates" | "multi_asset";

export interface SleeveAllocation {
  id: string;
  label: string;
  market: MarketDomain;
  weight: number;
}

export interface PaperPosition {
  symbol: string;
  quantity: number;
  averageEntryPrice: number;
}

export interface PaperSleeve {
  id: string;
  label: string;
  market: MarketDomain;
  initialCash: number;
  cash: number;
  positions: PaperPosition[];
}

export interface PaperTradeEvent {
  id: string;
  decisionId: string;
  authority: "meta";
  sleeveId: string;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  referencePrice: number;
  notional: number;
  fee: number;
  realizedPnl: number;
  cashAfter: number;
  timestamp: string;
}

export interface PaperBook {
  mode: "paper";
  currency: string;
  initialCapital: number;
  sleeves: PaperSleeve[];
  events: PaperTradeEvent[];
}

export interface MetaPaperOrder {
  authority: "meta";
  decisionId: string;
  sleeveId: string;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  referencePrice: number;
  feeBps: number;
  timestamp: string;
}
