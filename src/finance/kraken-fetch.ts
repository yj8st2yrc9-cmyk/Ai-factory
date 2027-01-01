export interface KrakenFetchOptions {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  retries?: number;
  minGapMs?: number;
  nowMs?: () => number;
  timeoutMs?: number;
}

export interface KrakenFetchState {
  lastRequestAtMs: number;
}

const DEFAULT_RETRIES = 3;
const DEFAULT_GAP_MS = 350;

export function createKrakenFetchState(): KrakenFetchState {
  return { lastRequestAtMs: 0 };
}

async function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise(resolve => setTimeout(resolve, ms));
}

function isRateLimit(status: number, errors: string[] | undefined): boolean {
  if (status === 429) return true;
  return Boolean(errors?.some(error => /rate limit|too many requests/i.test(error)));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/**
 * Public Kraken GET with spacing, retries and backoff.
 * No credentials are attached.
 */
export async function fetchKrakenPublicJson<T extends { error?: string[] }>(
  url: string,
  state: KrakenFetchState,
  options: KrakenFetchOptions = {}
): Promise<T> {
  if (!url.startsWith("https://api.kraken.com/0/public/")) {
    throw new Error("Only public Kraken market-data URLs are allowed");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const retries = options.retries ?? DEFAULT_RETRIES;
  const minGapMs = options.minGapMs ?? DEFAULT_GAP_MS;
  const nowMs = options.nowMs ?? (() => Date.now());
  const timeoutMs = options.timeoutMs ?? 8_000;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const wait = state.lastRequestAtMs === 0 ? 0 : Math.max(0, minGapMs - (nowMs() - state.lastRequestAtMs));
    if (wait > 0) await sleep(wait);
    state.lastRequestAtMs = nowMs();
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      const payload = await response.json() as T;
      const errors = Array.isArray(payload.error) ? payload.error : [];
      if (isRateLimit(response.status, errors) || isRetryableStatus(response.status)) {
        throw new Error(`Kraken retryable HTTP ${response.status}${errors.length ? `: ${errors.join(", ")}` : ""}`);
      }
      if (!response.ok) throw new Error(`Kraken HTTP ${response.status}`);
      if (errors.length > 0) throw new Error(`Kraken error: ${errors.join(", ")}`);
      return payload;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === retries) break;
      await sleep(400 * 2 ** attempt);
    }
  }
  throw lastError ?? new Error("Kraken public fetch failed");
}
