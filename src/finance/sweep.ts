import { listTrials, recordTrial, trialCount } from "./skeptic.js";
import type { MarketTape, TapeTrade } from "./market-tape.js";

const LOOKBACKS = [6, 8, 10];
const ENTRIES = ["0.006", "0.008", "0.010"];
const MAX_CACHE = 32;

export interface SweepResult {
  trialsAdded: number;
  bestLookback: number;
  bestEntry: string;
  bestScore: string | null;
}

const registered = new Set<string>();
const cache = new Map<string, SweepResult>();

function comboId(lookback: number, entry: string): string {
  return `lookback ${lookback} entry ${entry}`;
}

function momentumScore(trades: TapeTrade[], lookback: number, entry: string): number | null {
  if (trades.length < lookback + 2) return null;
  const returns: number[] = [];
  for (let index = lookback; index < trades.length; index += 1) {
    const first = Number(trades[index - lookback].price);
    const last = Number(trades[index - 1].price);
    const next = Number(trades[index].price);
    if (first <= 0 || last <= 0) continue;
    const momentum = last / first - 1;
    const realized = next / last - 1;
    returns.push(momentum >= Number(entry) ? realized : 0);
  }
  if (returns.length < 2) return null;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1);
  const std = Math.sqrt(variance);
  if (!std) return null;
  return (mean / std) * Math.sqrt(returns.length);
}

function remember(key: string, result: SweepResult): SweepResult {
  cache.set(key, result);
  if (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return result;
}

/**
 * Compact paper sweep. The nine combinations are independent trials only once.
 * Later refreshes recompute the score from data strictly before asOfUtc and
 * return the same result for the same tape and decision timestamp.
 */
export function runParameterSweep(tape: MarketTape, asOfUtc: string): SweepResult {
  const trades = tape.events.filter((event): event is TapeTrade => event.kind === "trade" && event.timestampUtc < asOfUtc);
  const key = `${tape.instrumentId}|${asOfUtc}|${trades.length}|${trades.at(-1)?.timestampUtc ?? "none"}`;
  const cached = cache.get(key);
  if (cached) return cached;

  let bestScore: number | null = null;
  let bestLookback = 8;
  let bestEntry = "0.008";
  let added = 0;
  for (const lookback of LOOKBACKS) {
    for (const entry of ENTRIES) {
      const id = comboId(lookback, entry);
      const already = registered.has(id) || listTrials().some(trial => trial.idea === "signal.momentum.sweep" && trial.change === id);
      if (!already) {
        recordTrial("signal.momentum.sweep", id, asOfUtc);
        registered.add(id);
        added += 1;
      } else {
        registered.add(id);
      }
      const score = momentumScore(trades, lookback, entry);
      if (score !== null && (bestScore === null || score > bestScore)) {
        bestScore = score;
        bestLookback = lookback;
        bestEntry = entry;
      }
    }
  }
  return remember(key, {
    trialsAdded: added,
    bestLookback,
    bestEntry,
    bestScore: bestScore === null ? null : bestScore.toFixed(8)
  });
}

export function clearSweepMemory(): void {
  registered.clear();
  cache.clear();
}

export function sweepTrialCount(): number {
  return trialCount();
}
