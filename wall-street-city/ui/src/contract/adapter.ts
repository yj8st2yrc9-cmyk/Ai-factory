// UI-side adapter for the market-city.v1 contract (spec §5).
//
// This file is intentionally the ONLY place that knows how a snapshot arrives
// (demo fixture, or a fetched URL backed by Grok's own data adapter). It never
// writes back, never calls a broker, and never invents a value: a failed or
// malformed read becomes an explicit status the UI must render, not a guess.
//
// IMPORTANT: this does not modify, wrap, or depend on internals of Grok's data
// adapter. In "live" mode it only performs a read-only HTTP GET against a URL
// you configure and validates the JSON body against the schema in ./validate.

import { buildDemoSnapshot, type DemoVariant } from "./fixture";
import type { MarketCitySnapshot } from "./schema";
import { validateMarketCitySnapshotVerbose } from "./validate";

export type FeedConnectionStatus =
  | "loading"
  | "ok"
  | "offline" // network unreachable
  | "session_closed" // HTTP 401/403 — upstream session expired or revoked
  | "invalid" // reachable, but payload failed schema validation
  | "error"; // any other failure

export interface AdapterState {
  status: FeedConnectionStatus;
  snapshot: MarketCitySnapshot | null;
  errors: string[];
  lastAttemptAt: string | null;
}

export type AdapterListener = (state: AdapterState) => void;

export interface MarketCityAdapterOptions {
  /** "demo" ticks a deterministic local fixture; "live" polls `liveUrl`. */
  mode: "demo" | "live";
  demoVariant?: DemoVariant;
  liveUrl?: string;
  pollMs?: number;
}

export class MarketCityAdapter {
  private state: AdapterState = { status: "loading", snapshot: null, errors: [], lastAttemptAt: null };
  private listeners = new Set<AdapterListener>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private tick = 0;
  private readonly options: Required<Omit<MarketCityAdapterOptions, "liveUrl">> & { liveUrl?: string };

  constructor(options: MarketCityAdapterOptions) {
    this.options = {
      mode: options.mode,
      demoVariant: options.demoVariant ?? "positive",
      liveUrl: options.liveUrl,
      pollMs: options.pollMs ?? (options.mode === "demo" ? 8_000 : 4_000),
    };
  }

  subscribe(listener: AdapterListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getState(): AdapterState {
    return this.state;
  }

  start(): void {
    this.poll();
    this.timer = setInterval(() => this.poll(), this.options.pollMs);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  setDemoVariant(variant: DemoVariant): void {
    this.options.demoVariant = variant;
    this.tick = 0;
    void this.poll();
  }

  private emit(next: AdapterState): void {
    this.state = next;
    for (const l of this.listeners) l(next);
  }

  private async poll(): Promise<void> {
    const lastAttemptAt = new Date().toISOString();
    if (this.options.mode === "demo") {
      const snapshot = buildDemoSnapshot(this.options.demoVariant, this.tick++);
      // Even demo data is run through the real validator — a broken fixture must fail loudly too.
      const result = validateMarketCitySnapshotVerbose(snapshot);
      if (!result.ok) {
        this.emit({ status: "invalid", snapshot: null, errors: result.errors, lastAttemptAt });
        return;
      }
      this.emit({ status: "ok", snapshot, errors: [], lastAttemptAt });
      return;
    }

    if (!this.options.liveUrl) {
      this.emit({ status: "error", snapshot: this.state.snapshot, errors: ["live mode requires liveUrl"], lastAttemptAt });
      return;
    }

    try {
      const res = await fetch(this.options.liveUrl, { method: "GET", cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        this.emit({ status: "session_closed", snapshot: this.state.snapshot, errors: [`HTTP ${res.status}`], lastAttemptAt });
        return;
      }
      if (!res.ok) {
        this.emit({ status: "error", snapshot: this.state.snapshot, errors: [`HTTP ${res.status}`], lastAttemptAt });
        return;
      }
      const body: unknown = await res.json();
      const result = validateMarketCitySnapshotVerbose(body);
      if (!result.ok) {
        this.emit({ status: "invalid", snapshot: this.state.snapshot, errors: result.errors, lastAttemptAt });
        return;
      }
      this.emit({ status: "ok", snapshot: body as MarketCitySnapshot, errors: [], lastAttemptAt });
    } catch (err) {
      // Covers "rete assente" (fetch rejects on no connectivity) and any JSON parse failure.
      const message = err instanceof Error ? err.message : String(err);
      this.emit({ status: "offline", snapshot: this.state.snapshot, errors: [message], lastAttemptAt });
    }
  }
}
