import type { AdapterInput, ProviderAdapter } from "../universal-registry.js";

export type FirecrawlRequest =
  | { operation: "search"; query: string; limit?: number }
  | { operation: "scrape"; url: string };

export interface FirecrawlAdapterOptions {
  apiKey?: string;
  /** Explicit opt-in to Firecrawl's rate-limited keyless Search/Scrape endpoints. */
  allowKeyless?: boolean;
  /** Operator attestation only; this does not verify provider pricing. */
  zeroCostAttested?: boolean;
  fetcher?: typeof fetch;
}

const API_BASE = "https://api.firecrawl.dev/v2";
const MAX_RESPONSE_CHARS = 1_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPublicHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2_048) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password) return false;
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
    // Reject IP literals rather than risk forwarding private-network targets to a third party.
    if (host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

/** Strict, side-effect-free request validation shared by runtime and contract tests. */
export function normalizeFirecrawlRequest(value: unknown): FirecrawlRequest {
  if (!isRecord(value) || typeof value.operation !== "string") {
    throw new Error("Firecrawl request must be an object with an operation.");
  }
  if (value.operation === "search") {
    if (typeof value.query !== "string" || !value.query.trim() || value.query.length > 2_000) {
      throw new Error("Firecrawl search requires a query between 1 and 2000 characters.");
    }
    const limit = value.limit === undefined ? 5 : value.limit;
    if (!Number.isInteger(limit) || (limit as number) < 1 || (limit as number) > 10) {
      throw new Error("Firecrawl search limit must be an integer from 1 to 10.");
    }
    return { operation: "search", query: value.query.trim(), limit: limit as number };
  }
  if (value.operation === "scrape") {
    if (!isPublicHttpsUrl(value.url)) {
      throw new Error("Firecrawl scrape accepts only public HTTPS URLs without credentials or IP literals.");
    }
    return { operation: "scrape", url: value.url };
  }
  throw new Error("Unsupported Firecrawl operation.");
}

function requestBody(request: FirecrawlRequest): Record<string, unknown> {
  return request.operation === "search"
    ? { query: request.query, limit: request.limit }
    : { url: request.url, formats: ["markdown"], onlyMainContent: true };
}

/**
 * Provider-neutral Firecrawl connector. No request is made during construction,
 * registration, preflight or contract tests. A live call occurs only through
 * invokeTool after the universal registry's permission and cost gates pass.
 */
export function createFirecrawlAdapter(options: FirecrawlAdapterOptions): ProviderAdapter {
  const apiKey = (options.apiKey ?? "").trim();
  const fetcher = options.fetcher ?? fetch;
  const keylessEnabled = options.allowKeyless === true;
  const configured = apiKey.length > 0 || keylessEnabled;
  const zeroCostAttested = options.zeroCostAttested === true;

  return {
    descriptor: {
      id: "firecrawl",
      name: "Firecrawl",
      kind: "tool_provider",
      capabilities: ["web-search", "web-scrape", "osint-research", "surface-web-osint"],
      transport: "http_api",
      costStatus: zeroCostAttested ? "operator_attested_zero_cost" : "unknown",
      costEvidence: zeroCostAttested ? "operator_allowlist" : "unknown",
      configured,
      enabled: configured,
      availability: "unknown",
      operationGrants: [],
      sideEffectClass: "read_only",
      dataRegion: "Provider-dependent; not verified by Effectory.",
      retention: "Provider-specific; configure zero-data-retention where supported and required.",
      policyNotes: [
        "No credentials or ChatGPT connector session are inherited.",
        "Live calls require an API key, an operator-granted invoke_tool operation and the registry cost policy.",
        "Search and scrape only; crawl, browser interaction and write operations are not exposed.",
        "Provider pricing and quota are not verified by this adapter."
      ]
    },
    invokeTool: async (input: AdapterInput) => {
      if (!configured) throw new Error("Firecrawl is not configured. Set FIRECRAWL_API_KEY or explicitly enable FIRECRAWL_KEYLESS_ENABLED.");
      const request = normalizeFirecrawlRequest(input.context);
      const endpoint = request.operation === "search" ? "/search" : "/scrape";
      const response = await fetcher(API_BASE + endpoint, {
        method: "POST",
        headers: {
          ...(apiKey ? { Authorization: "Bearer " + apiKey } : {}),
          "Content-Type": "application/json"
        },
        body: JSON.stringify(requestBody(request)),
        ...(input.signal ? { signal: input.signal } : {})
      });
      const raw = await response.text();
      if (raw.length > MAX_RESPONSE_CHARS) throw new Error("Firecrawl response exceeded the 1 MB safety limit.");
      if (!response.ok) throw new Error("Firecrawl request failed with HTTP " + response.status + ".");
      let parsed: unknown;
      try { parsed = JSON.parse(raw); }
      catch { throw new Error("Firecrawl returned a non-JSON response."); }
      if (!isRecord(parsed) || parsed.success === false) {
        throw new Error("Firecrawl returned an unsuccessful response.");
      }
      return {
        content: JSON.stringify(parsed),
        metadata: { provider: "firecrawl", operation: request.operation, httpStatus: response.status }
      };
    }
  };
}
