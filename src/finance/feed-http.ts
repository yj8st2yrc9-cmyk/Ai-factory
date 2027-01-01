export const MEHY_FEED_USER_AGENT = "MehyResearch/0.1 (paper-only; read-only public data)";

const ALLOWED_HOSTS = new Set([
  "www.sec.gov",
  "data.sec.gov",
  "api.fiscaldata.treasury.gov",
  "data-api.ecb.europa.eu",
  "api.bls.gov",
  "api.gdeltproject.org",
  "api.llama.fi",
  "coins.llama.fi",
  "yields.llama.fi",
  "api.jup.ag",
  "futures.kraken.com",
  "api.gopluslabs.io",
  "api.rugcheck.xyz"
]);

export interface FeedHttpOptions {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  nowMs?: () => number;
  cacheTtlMs?: number;
  retries?: number;
  minGapMs?: number;
  timeoutMs?: number;
}

interface CacheEntry {
  expiresAtMs: number;
  body: string;
  retrievedAtUtc: string;
}

const cache = new Map<string, CacheEntry>();
let lastRequestAtMs = 0;

async function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise(resolve => setTimeout(resolve, ms));
}

export function clearFeedHttpCache(): void {
  cache.clear();
  lastRequestAtMs = 0;
}

export async function fetchPublicFeedText(url: string, options: FeedHttpOptions = {}): Promise<{ body: string; retrievedAtUtc: string }> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error(`Feed host is not allowlisted: ${parsed.hostname}`);
  }
  const nowMs = options.nowMs ?? (() => Date.now());
  const cached = cache.get(url);
  if (cached && cached.expiresAtMs > nowMs()) {
    return { body: cached.body, retrievedAtUtc: cached.retrievedAtUtc };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const retries = options.retries ?? 2;
  const minGapMs = options.minGapMs ?? 400;
  const cacheTtlMs = options.cacheTtlMs ?? 15 * 60_000;
  const timeoutMs = options.timeoutMs ?? 8_000;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const wait = lastRequestAtMs === 0 ? 0 : Math.max(0, minGapMs - (nowMs() - lastRequestAtMs));
    if (wait > 0) await sleep(wait);
    lastRequestAtMs = nowMs();
    try {
      const response = await fetchImpl(url, {
        headers: {
          "user-agent": MEHY_FEED_USER_AGENT,
          accept: "application/json,text/csv,text/plain,*/*"
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (response.status === 429 || response.status >= 500) {
        throw new Error(`Feed retryable HTTP ${response.status}`);
      }
      if (!response.ok) throw new Error(`Feed HTTP ${response.status} for ${parsed.hostname}`);
      const body = await response.text();
      const retrievedAtUtc = new Date(nowMs()).toISOString();
      cache.set(url, { body, retrievedAtUtc, expiresAtMs: nowMs() + cacheTtlMs });
      return { body, retrievedAtUtc };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === retries) break;
      await sleep(500 * 2 ** attempt);
    }
  }
  throw lastError ?? new Error("Public feed fetch failed");
}
