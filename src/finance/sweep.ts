import { recordTrial, trialCount } from "./skeptic.js";
import type { MarketTape, TapeTrade } from "./market-tape.js";

const LOOKBACKS = [6, 8, 10];
const ENTRIES = ["0.006", "0.008", "0.010"];
const swept = new Set<string>();

export interface SweepResult {
  trialsAdded: number;
  bestLookback: number;
  bestEntry: string;
  bestScore: string | null;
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

/** Compact paper sweep. Every combination is a trial for the luck bar. It does not change the live champion by itself. */
export function runParameterSweep(tape: MarketTape, asOfUtc: string): SweepResult {
  const key = `${tape.instrumentId}.${tape.events.at(-1)?.timestampUtc ?? "none"}`;
  const trades = tape.events.filter((event): event is TapeTrade => event.kind === "trade" && event.timestampUtc < asOfUtc);
  let bestScore: number | null = null;
  let bestLookback = 8;
  let bestEntry = "0.008";
  let added = 0;
  if (!swept.has(key)) {
    for (const lookback of LOOKBACKS) {
      for (const entry of ENTRIES) {
        recordTrial("signal.momentum.sweep", `lookback ${lookback} entry ${entry}`, asOfUtc);
        added += 1;
        const score = momentumScore(trades, lookback, entry);
        if (score !== null && (bestScore === null || score > bestScore)) {
          bestScore = score;
          bestLookback = lookback;
          bestEntry = entry;
        }
      }
    }
    swept.add(key);
  }
  return {
    trialsAdded: added,
    bestLookback,
    bestEntry,
    bestScore: bestScore === null ? null : bestScore.toFixed(8)
  };
}

export function clearSweepMemory(): void {
  swept.clear();
}

export function sweepTrialCount(): number {
  return trialCount();
}
