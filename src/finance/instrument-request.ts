import { RADAR_SCREEN_INSTRUMENTS } from "./synthetic-tape.js";

export type FinanceInstrumentParse =
  | { status: "named"; instrumentId: string }
  | { status: "default"; instrumentId: string }
  | { status: "unsupported"; requested: string }
  | { status: "ambiguous"; requested: string[] };

const ALIASES: Array<{ instrumentId: string; pattern: RegExp }> = [
  { instrumentId: "BTC-USD", pattern: /\b(btc-usd|xbtusd|bitcoin|btc|xbt)\b/i },
  { instrumentId: "ETH-USD", pattern: /\b(eth-usd|ethereum|ether|eth)\b/i },
  { instrumentId: "SOL-USD", pattern: /\b(sol-usd|solana|sol)\b/i },
  { instrumentId: "DOGE-USD", pattern: /\b(doge-usd|dogecoin|doge)\b/i },
  { instrumentId: "PEPE-USD", pattern: /\b(pepe-usd|pepe)\b/i },
  { instrumentId: "BONK-USD", pattern: /\b(bonk-usd|bonk)\b/i },
  { instrumentId: "WIF-USD", pattern: /\b(wif-usd|dogwifhat|dog wif hat|wif)\b/i }
];

const UNSUPPORTED_NAMES: Array<{ label: string; pattern: RegExp }> = [
  { label: "ADA", pattern: /\b(ada-usd|cardano)\b/i },
  { label: "XRP", pattern: /\b(xrp-usd|ripple|xrp)\b/i },
  { label: "AVAX", pattern: /\b(avax-usd|avalanche|avax)\b/i },
  { label: "DOT", pattern: /\b(dot-usd|polkadot)\b/i },
  { label: "LINK", pattern: /\b(link-usd|chainlink)\b/i },
  { label: "LTC", pattern: /\b(ltc-usd|litecoin|ltc)\b/i },
  { label: "NVDA", pattern: /\b(nvidia|nvda)\b/i },
  { label: "AAPL", pattern: /\b(apple|aapl)\b/i },
  { label: "TSLA", pattern: /\b(tesla|tsla)\b/i }
];

const SUPPORTED = new Set<string>(RADAR_SCREEN_INSTRUMENTS);

function tickerInstrument(ticker: string): string {
  return `${ticker.toUpperCase()}-USD`;
}

/** Reads the instrument named in a finance request. Unknown names stay unsupported. */
export function parseFinanceInstrument(message: string, fallbackInstrumentId: string): FinanceInstrumentParse {
  const named = ALIASES.filter(item => item.pattern.test(message)).map(item => item.instrumentId);
  const unsupported = UNSUPPORTED_NAMES.filter(item => item.pattern.test(message)).map(item => item.label);

  for (const match of message.matchAll(/(?:\$|\b)([A-Za-z]{2,5})-USD\b/g)) {
    const instrumentId = tickerInstrument(match[1]);
    if (SUPPORTED.has(instrumentId)) {
      if (!named.includes(instrumentId)) named.push(instrumentId);
    } else if (!unsupported.includes(match[1].toUpperCase())) {
      unsupported.push(match[1].toUpperCase());
    }
  }

  const uniqueNamed = [...new Set(named)];
  const uniqueUnsupported = [...new Set(unsupported)];
  if (uniqueNamed.length + uniqueUnsupported.length > 1) {
    return { status: "ambiguous", requested: [...uniqueNamed, ...uniqueUnsupported] };
  }
  if (uniqueUnsupported.length === 1) return { status: "unsupported", requested: uniqueUnsupported[0] };
  if (uniqueNamed.length === 1) return { status: "named", instrumentId: uniqueNamed[0] };
  return { status: "default", instrumentId: fallbackInstrumentId };
}
