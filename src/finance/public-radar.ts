export type UniverseId = "liquid_spot" | "meme_high_risk";

export interface RadarInstrument {
  krakenPair: string;
  instrumentId: string;
  universe: UniverseId;
}

export const RADAR_UNIVERSE: readonly RadarInstrument[] = [
  { krakenPair: "XXBTZUSD", instrumentId: "BTC-USD", universe: "liquid_spot" },
  { krakenPair: "XETHZUSD", instrumentId: "ETH-USD", universe: "liquid_spot" },
  { krakenPair: "SOLUSD", instrumentId: "SOL-USD", universe: "liquid_spot" },
  { krakenPair: "XDGUSD", instrumentId: "DOGE-USD", universe: "meme_high_risk" },
  { krakenPair: "PEPEUSD", instrumentId: "PEPE-USD", universe: "meme_high_risk" },
  { krakenPair: "BONKUSD", instrumentId: "BONK-USD", universe: "meme_high_risk" },
  { krakenPair: "WIFUSD", instrumentId: "WIF-USD", universe: "meme_high_risk" }
];

export const TRADING212_ADAPTER = {
  provider: "trading212",
  status: "unavailable" as const,
  execution: "none" as const,
  reason:
    "The official Trading 212 API needs an account key and can place orders. No key is read and no public tape is invented."
};

export const EQUITY_ADAPTER = {
  provider: "alpaca",
  status: "unavailable" as const,
  execution: "none" as const,
  reason: "No keyless equity tape is configured. Alpaca is not called."
};

export interface RadarConfig {
  minObservedQuoteNotionalUsd: string;
}

export const DEFAULT_RADAR_CONFIG: RadarConfig = {
  minObservedQuoteNotionalUsd: "100000"
};

export interface MarketObservation {
  instrumentId: string;
  market: "crypto_spot";
  universe: UniverseId;
  venue: "kraken";
  currency: "USD";
  provider: "kraken_public_ticker";
  eventTimestampUtc: null;
  observedAtUtc: string;
  quality: "partial";
  delay: "unknown";
  coverage: "top_of_book_and_session_stats";
  units: {
    price: "USD_per_base";
    volume: "base_asset_24h";
    spread: "proportion_of_mid";
    notional: "approximate_usd";
  };
  bid: string;
  ask: string;
  last: string;
  sessionOpen: string;
  sessionMove: string | null;
  baseVolume24h: string;
  observedQuoteNotional24h: string;
  spread: string;
  liquidityClass: "observed_notional_ok" | "insufficient_observed_notional";
  executableDepth: null;
  isOpportunity: false;
  exclusionReason: string | null;
}

interface KrakenTickerRow {
  a: [string, string, string];
  b: [string, string, string];
  c: [string, string];
  v: [string, string];
  o: string;
}

export interface KrakenTickerPayload {
  error: string[];
  result: Record<string, KrakenTickerRow>;
}

interface Scaled {
  n: bigint;
  scale: number;
}

function scaled(value: string): Scaled {
  if (!/^\d+(\.\d+)?$/.test(value)) throw new Error(`Invalid decimal: ${value}`);
  const [whole, fraction = ""] = value.split(".");
  return { n: BigInt(whole + fraction), scale: fraction.length };
}

function align(left: Scaled, right: Scaled): { a: bigint; b: bigint; scale: number } {
  const scale = Math.max(left.scale, right.scale);
  return {
    a: left.n * 10n ** BigInt(scale - left.scale),
    b: right.n * 10n ** BigInt(scale - right.scale),
    scale
  };
}

function compare(left: string, right: string): number {
  const aligned = align(scaled(left), scaled(right));
  if (aligned.a > aligned.b) return 1;
  if (aligned.a < aligned.b) return -1;
  return 0;
}

function formatScaled(n: bigint, scale: number, places: number): string {
  const negative = n < 0n;
  const abs = negative ? -n : n;
  const text = abs.toString().padStart(scale + 1, "0");
  const cut = text.length - scale;
  const whole = text.slice(0, cut);
  const fraction = text.slice(cut).padEnd(places, "0").slice(0, places);
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function divide(numerator: Scaled, denominator: Scaled, places: number): string | null {
  if (denominator.n === 0n) return null;
  const factor = 10n ** BigInt(places);
  const num = numerator.n * factor * 10n ** BigInt(denominator.scale);
  const den = denominator.n * 10n ** BigInt(numerator.scale);
  const quotient = (num + den / 2n) / den;
  return formatScaled(quotient, places, places);
}

function multiply(left: string, right: string, places: number): string {
  const a = scaled(left);
  const b = scaled(right);
  return formatScaled(a.n * b.n, a.scale + b.scale, places);
}

export function parseKrakenTicker(
  payload: KrakenTickerPayload,
  observedAtUtc: string,
  config: RadarConfig = DEFAULT_RADAR_CONFIG
): MarketObservation[] {
  if (!Number.isFinite(Date.parse(observedAtUtc))) throw new Error("observedAtUtc must be an ISO timestamp");
  if (payload.error.length > 0) throw new Error(`Kraken error: ${payload.error.join(", ")}`);

  return RADAR_UNIVERSE.map(instrument => {
    const row = payload.result[instrument.krakenPair];
    if (!row) throw new Error(`Missing Kraken pair ${instrument.krakenPair}`);
    const bid = row.b[0];
    const ask = row.a[0];
    const last = row.c[0];
    const sessionOpen = row.o;
    const baseVolume24h = row.v[1];
    const bidAsk = align(scaled(ask), scaled(bid));
    const spreadWidth: Scaled = { n: bidAsk.a - bidAsk.b, scale: bidAsk.scale };
    const mid: Scaled = { n: bidAsk.a + bidAsk.b, scale: bidAsk.scale + 1 };
    const spread = divide(spreadWidth, mid, 8);
    if (spread === null) throw new Error(`Spread unavailable for ${instrument.instrumentId}`);
    const openMoveNumerator = align(scaled(last), scaled(sessionOpen));
    const sessionMove = divide(
      { n: openMoveNumerator.a - openMoveNumerator.b, scale: openMoveNumerator.scale },
      scaled(sessionOpen),
      8
    );
    const observedQuoteNotional24h = multiply(baseVolume24h, last, 2);
    const enough = compare(observedQuoteNotional24h, config.minObservedQuoteNotionalUsd) >= 0;
    return {
      instrumentId: instrument.instrumentId,
      market: "crypto_spot",
      universe: instrument.universe,
      venue: "kraken",
      currency: "USD",
      provider: "kraken_public_ticker",
      eventTimestampUtc: null,
      observedAtUtc,
      quality: "partial",
      delay: "unknown",
      coverage: "top_of_book_and_session_stats",
      units: {
        price: "USD_per_base",
        volume: "base_asset_24h",
        spread: "proportion_of_mid",
        notional: "approximate_usd"
      },
      bid,
      ask,
      last,
      sessionOpen,
      sessionMove,
      baseVolume24h,
      observedQuoteNotional24h,
      spread,
      liquidityClass: enough ? "observed_notional_ok" : "insufficient_observed_notional",
      executableDepth: null,
      isOpportunity: false,
      exclusionReason: enough
        ? null
        : `Observed 24h notional is below ${config.minObservedQuoteNotionalUsd} USD. This is not executable depth.`
    };
  });
}

export async function fetchKrakenReadOnly(observedAtUtc = new Date().toISOString()): Promise<{
  execution: "none";
  trading212: typeof TRADING212_ADAPTER;
  equities: typeof EQUITY_ADAPTER;
  observations: MarketObservation[];
}> {
  const pairs = RADAR_UNIVERSE.map(item => item.krakenPair).join(",");
  const response = await fetch(`https://api.kraken.com/0/public/Ticker?pair=${pairs}`);
  if (!response.ok) throw new Error(`Kraken HTTP ${response.status}`);
  const payload = await response.json() as KrakenTickerPayload;
  return {
    execution: "none",
    trading212: TRADING212_ADAPTER,
    equities: EQUITY_ADAPTER,
    observations: parseKrakenTicker(payload, observedAtUtc)
  };
}
