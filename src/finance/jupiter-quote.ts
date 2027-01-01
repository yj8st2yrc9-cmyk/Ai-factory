import { fetchPublicFeedText, type FeedHttpOptions } from "./feed-http.js";

export const JUPITER_QUOTE_ADAPTER = {
  provider: "jupiter_quote",
  execution: "none" as const,
  credentials: "none" as const,
  swap: false as const,
  reason: "Quote pubblica Jupiter in sola lettura. Nessuno swap, nessun wallet, nessuna chiave."
};

export interface JupiterQuoteSnapshot {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  router: string | null;
  feeBps: string | null;
  priceImpact: string | null;
  source: "jupiter.swap.v2.order";
  sourceUrl: string;
  observedAtUtc: string;
  retrievedAtUtc: string;
}

export interface JupiterQuoteRequest {
  inputMint: string;
  outputMint: string;
  amount: string;
}

const SOL_MINT = "So11111111111111111111111111111111111111112";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export const JUPITER_SOL_USDC_QUOTE: JupiterQuoteRequest = {
  inputMint: SOL_MINT,
  outputMint: USDC_MINT,
  amount: "100000000"
};

export function parseJupiterQuote(
  payload: unknown,
  request: JupiterQuoteRequest,
  sourceUrl: string,
  retrievedAtUtc: string
): JupiterQuoteSnapshot | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as { inAmount?: unknown; outAmount?: unknown; router?: unknown; feeBps?: unknown; priceImpactPct?: unknown; transaction?: unknown };
  if (typeof row.inAmount !== "string" || typeof row.outAmount !== "string") return null;
  if (row.transaction) return null;
  return {
    inputMint: request.inputMint,
    outputMint: request.outputMint,
    inAmount: row.inAmount,
    outAmount: row.outAmount,
    router: typeof row.router === "string" ? row.router : null,
    feeBps: typeof row.feeBps === "number" ? String(row.feeBps) : typeof row.feeBps === "string" ? row.feeBps : null,
    priceImpact: typeof row.priceImpactPct === "string" ? row.priceImpactPct : null,
    source: "jupiter.swap.v2.order",
    sourceUrl,
    observedAtUtc: retrievedAtUtc,
    retrievedAtUtc
  };
}

export function jupiterQuoteUrl(request: JupiterQuoteRequest): string {
  const params = new URLSearchParams({
    inputMint: request.inputMint,
    outputMint: request.outputMint,
    amount: request.amount
  });
  return `https://api.jup.ag/swap/v2/order?${params.toString()}`;
}

/** Read-only quote. The request never includes taker, so Jupiter cannot return a swap transaction. */
export async function fetchJupiterQuote(
  request: JupiterQuoteRequest = JUPITER_SOL_USDC_QUOTE,
  http: FeedHttpOptions = {}
): Promise<JupiterQuoteSnapshot | null> {
  const url = jupiterQuoteUrl(request);
  if (url.includes("taker=") || url.includes("/execute") || url.includes("/swap/v2/build")) {
    throw new Error("Jupiter adapter is quote-only");
  }
  const fetched = await fetchPublicFeedText(url, { cacheTtlMs: 15_000, timeoutMs: 8_000, minGapMs: 2_000, ...http });
  return parseJupiterQuote(JSON.parse(fetched.body), request, url, fetched.retrievedAtUtc);
}
