import { fetchPublicFeedText, type FeedHttpOptions } from "./feed-http.js";
import { fetchKrakenPublicJson, createKrakenFetchState } from "./kraken-fetch.js";
import {
  readLeverage,
  recordOpenInterest,
  type FundingPoint,
  type LeverageReading
} from "./leverage.js";
import { averagePairwiseCorrelation } from "./portfolio-risk.js";
import {
  mergeSolanaRug,
  parseGoPlusSolana,
  parseRugCheck,
  recordHolderShare,
  SOLANA_MEME_MINTS,
  type SolanaRugReading
} from "./solana-rug.js";

const FUTURES_SYMBOL: Record<string, string> = {
  "BTC-USD": "PF_XBTUSD",
  "ETH-USD": "PF_ETHUSD",
  "SOL-USD": "PF_SOLUSD",
  "DOGE-USD": "PF_DOGEUSD",
  "PEPE-USD": "PF_PEPEUSD",
  "BONK-USD": "PF_BONKUSD",
  "WIF-USD": "PF_WIFUSD"
};

const OHLC_PAIR: Record<string, string> = {
  "BTC-USD": "XBTUSD",
  "ETH-USD": "ETHUSD",
  "SOL-USD": "SOLUSD",
  "DOGE-USD": "XDGUSD",
  "PEPE-USD": "PEPEUSD",
  "BONK-USD": "BONKUSD",
  "WIF-USD": "WIFUSD"
};

export interface LiveRiskContext {
  leverage: LeverageReading;
  correlation: number | null;
  rug: SolanaRugReading | null;
}

function returnsFromOhlc(payload: { result?: Record<string, unknown> }): number[] {
  const key = Object.keys(payload.result ?? {}).find(item => item !== "last");
  const rows = key && Array.isArray(payload.result?.[key]) ? payload.result?.[key] as unknown[] : [];
  const closes = rows.flatMap(row => Array.isArray(row) && row[4] !== undefined ? [Number(row[4])] : []).filter(value => value > 0);
  const returns: number[] = [];
  for (let index = 1; index < closes.length; index += 1) returns.push(closes[index] / closes[index - 1] - 1);
  return returns.slice(-24);
}

export async function loadLiveRiskContext(instrumentId: string, asOfUtc: string, http: FeedHttpOptions = {}): Promise<LiveRiskContext> {
  const symbol = FUTURES_SYMBOL[instrumentId];
  let leverage = readLeverage({
    instrumentId,
    asOfUtc,
    relativeFundingRate: null,
    observedAtUtc: null,
    history: [],
    openInterest: null
  });
  if (symbol) {
    try {
      const tickers = JSON.parse((await fetchPublicFeedText("https://futures.kraken.com/derivatives/api/v3/tickers", http)).body) as {
        tickers?: Array<{ symbol?: string; relativeFundingRate?: number; openInterest?: number; lastTime?: string }>;
      };
      const ticker = tickers.tickers?.find(item => item.symbol === symbol);
      const historyPayload = JSON.parse((await fetchPublicFeedText(`https://futures.kraken.com/derivatives/api/v4/historicalfundingrates?symbol=${symbol}`, http)).body) as {
        rates?: Array<{ timestamp?: string; relativeFundingRate?: number }>;
      };
      const history: FundingPoint[] = (historyPayload.rates ?? []).flatMap(rate =>
        rate.timestamp && typeof rate.relativeFundingRate === "number"
          ? [{ timestampUtc: rate.timestamp, relativeFundingRate: rate.relativeFundingRate }]
          : []
      );
      if (ticker?.openInterest !== undefined && ticker.lastTime) {
        recordOpenInterest({ instrumentId, observedAtUtc: ticker.lastTime, openInterest: ticker.openInterest });
      }
      leverage = readLeverage({
        instrumentId,
        asOfUtc,
        relativeFundingRate: typeof ticker?.relativeFundingRate === "number" ? ticker.relativeFundingRate : null,
        observedAtUtc: ticker?.lastTime ?? null,
        history,
        openInterest: typeof ticker?.openInterest === "number" ? ticker.openInterest : null
      });
    } catch {
      leverage = readLeverage({
        instrumentId,
        asOfUtc,
        relativeFundingRate: null,
        observedAtUtc: null,
        history: [],
        openInterest: null
      });
    }
  }

  let correlation: number | null = null;
  try {
    const state = createKrakenFetchState();
    const series: number[][] = [];
    for (const pair of Object.values(OHLC_PAIR)) {
      const payload = await fetchKrakenPublicJson<{ error?: string[]; result?: Record<string, unknown> }>(
        `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=60`,
        state,
        { fetchImpl: http.fetchImpl, retries: 1, minGapMs: 0 }
      );
      const returns = returnsFromOhlc(payload);
      if (returns.length >= 8) series.push(returns);
    }
    correlation = averagePairwiseCorrelation(series);
  } catch {
    correlation = null;
  }

  let rug: SolanaRugReading | null = null;
  const mint = SOLANA_MEME_MINTS[instrumentId];
  if (mint) {
    try {
      const goplusUrl = `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${mint}`;
      const rugUrl = `https://api.rugcheck.xyz/v1/tokens/${mint}/report`;
      const goplusFetch = await fetchPublicFeedText(goplusUrl, http);
      const rugFetch = await fetchPublicFeedText(rugUrl, { ...http, cacheTtlMs: 60_000 });
      rug = mergeSolanaRug(
        parseGoPlusSolana(JSON.parse(goplusFetch.body), mint, goplusFetch.retrievedAtUtc),
        parseRugCheck(JSON.parse(rugFetch.body), rugFetch.retrievedAtUtc),
        asOfUtc
      );
      if (rug?.top10HolderShare && rug.observedAtUtc) recordHolderShare(instrumentId, rug.observedAtUtc, rug.top10HolderShare);
    } catch {
      rug = null;
    }
  }

  return { leverage, correlation, rug };
}
