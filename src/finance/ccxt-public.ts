export const CCXT_PUBLIC_EXCHANGES = ["binance", "coinbase", "kraken"] as const;
export type CcxtPublicExchangeId = (typeof CCXT_PUBLIC_EXCHANGES)[number];

export interface PublicMarketSnapshot {
  exchange: CcxtPublicExchangeId;
  symbol: string;
  last: string | null;
  bid: string | null;
  ask: string | null;
  bids: Array<[string, string]>;
  asks: Array<[string, string]>;
  trades: Array<{ price: string; amount: string; timestampUtc: string | null }>;
  execution: "none";
}

interface PublicExchange {
  apiKey?: string;
  secret?: string;
  fetchTicker(symbol: string): Promise<{ last?: number; bid?: number; ask?: number }>;
  fetchOrderBook(symbol: string, limit?: number): Promise<{ bids: Array<[number, number]>; asks: Array<[number, number]> }>;
  fetchTrades(symbol: string, since?: number, limit?: number): Promise<Array<{ price?: number; amount?: number; timestamp?: number }>>;
  createOrder?: (...args: unknown[]) => Promise<unknown>;
  cancelOrder?: (...args: unknown[]) => Promise<unknown>;
}

export interface ReadOnlyExchange {
  id: CcxtPublicExchangeId;
  fetchTicker(symbol: string): Promise<{ last: string | null; bid: string | null; ask: string | null }>;
  fetchOrderBook(symbol: string, limit?: number): Promise<{ bids: Array<[string, string]>; asks: Array<[string, string]> }>;
  fetchTrades(symbol: string, limit?: number): Promise<Array<{ price: string; amount: string; timestampUtc: string | null }>>;
  createOrder: never;
  cancelOrder: never;
}

function text(value: number | undefined): string | null {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : null;
}

function deny(method: string): never {
  throw new Error(`CCXT read-only: ${method} is unavailable`);
}

/** Wraps a public ccxt exchange. Credentials and order methods cannot be used. */
export function wrapPublicExchange(id: CcxtPublicExchangeId, exchange: PublicExchange): ReadOnlyExchange {
  if (exchange.apiKey || exchange.secret) throw new Error("CCXT read-only: credentials are unavailable");
  const blocked = new Proxy(exchange, {
    get(target, property, receiver) {
      if (property === "createOrder" || property === "cancelOrder" || property === "apiKey" || property === "secret") {
        return () => deny(String(property));
      }
      return Reflect.get(target, property, receiver);
    }
  });
  return {
    id,
    async fetchTicker(symbol) {
      const ticker = await blocked.fetchTicker(symbol);
      return { last: text(ticker.last), bid: text(ticker.bid), ask: text(ticker.ask) };
    },
    async fetchOrderBook(symbol, limit = 5) {
      const book = await blocked.fetchOrderBook(symbol, limit);
      return {
        bids: book.bids.map(level => [String(level[0]), String(level[1])] as [string, string]),
        asks: book.asks.map(level => [String(level[0]), String(level[1])] as [string, string])
      };
    },
    async fetchTrades(symbol, limit = 20) {
      const trades = await blocked.fetchTrades(symbol, undefined, limit);
      return trades.map(trade => ({
        price: String(trade.price ?? ""),
        amount: String(trade.amount ?? ""),
        timestampUtc: trade.timestamp ? new Date(trade.timestamp).toISOString() : null
      }));
    },
    get createOrder(): never {
      return deny("createOrder");
    },
    get cancelOrder(): never {
      return deny("cancelOrder");
    }
  };
}

export async function openPublicExchange(id: CcxtPublicExchangeId): Promise<ReadOnlyExchange> {
  const ccxt = await import("ccxt");
  const Exchange = ccxt[id];
  if (!Exchange) throw new Error(`CCXT exchange ${id} is unavailable`);
  const exchange = new Exchange({ enableRateLimit: true }) as PublicExchange;
  return wrapPublicExchange(id, exchange);
}

export async function readPublicCrossCheck(
  id: CcxtPublicExchangeId,
  symbol: string,
  exchange?: ReadOnlyExchange
): Promise<PublicMarketSnapshot> {
  const client = exchange ?? await openPublicExchange(id);
  const [ticker, book, trades] = await Promise.all([
    client.fetchTicker(symbol),
    client.fetchOrderBook(symbol, 5),
    client.fetchTrades(symbol, 10)
  ]);
  return {
    exchange: id,
    symbol,
    last: ticker.last,
    bid: ticker.bid,
    ask: ticker.ask,
    bids: book.bids,
    asks: book.asks,
    trades,
    execution: "none"
  };
}
