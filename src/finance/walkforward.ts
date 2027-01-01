import type { TapeTrade } from "./market-tape.js";

export const WALK_FORWARD_IN_SAMPLE = 24;
export const WALK_FORWARD_OUT_SAMPLE = 12;
export const WALK_FORWARD_STEP = 12;

const LOOKBACKS = [6, 8, 10];
const ENTRIES = ["0.006", "0.008", "0.010"];

export interface WalkForwardWindow {
  inSampleStart: number;
  inSampleEnd: number;
  outSampleStart: number;
  outSampleEnd: number;
  bestLookback: number;
  bestEntry: string;
  inSampleDeflatedSharpe: string | null;
  outSampleDeflatedSharpe: string | null;
}

export interface WalkForwardResult {
  windows: WalkForwardWindow[];
  inSampleDeflatedSharpe: string | null;
  outSampleDeflatedSharpe: string | null;
}

function moments(returns: number[]): { sharpe: number; skew: number; kurtosis: number } | null {
  if (returns.length < 3) return null;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1);
  const std = Math.sqrt(variance);
  if (!std) return null;
  const skew = returns.reduce((sum, value) => sum + ((value - mean) / std) ** 3, 0) / returns.length;
  const kurtosis = returns.reduce((sum, value) => sum + ((value - mean) / std) ** 4, 0) / returns.length;
  return { sharpe: (mean / std) * Math.sqrt(returns.length), skew, kurtosis };
}

/** Deflated Sharpe: skew/kurtosis correction, then subtract the search premium from trial count. */
export function deflatedSharpe(returns: number[], trials: number): number | null {
  const stats = moments(returns);
  if (!stats) return null;
  const denom = Math.sqrt(Math.max(1e-8, 1 - stats.skew * stats.sharpe + ((stats.kurtosis - 1) / 4) * stats.sharpe ** 2));
  const corrected = stats.sharpe / denom;
  const premium = trials <= 1 ? 0 : Math.sqrt(2 * Math.log(trials));
  return corrected - premium;
}

function strategyReturns(trades: TapeTrade[], lookback: number, entry: string, start: number, end: number): number[] {
  const returns: number[] = [];
  for (let index = Math.max(lookback, start); index < end; index += 1) {
    if (index - lookback < start) continue;
    const first = Number(trades[index - lookback].price);
    const last = Number(trades[index - 1].price);
    const next = Number(trades[index].price);
    if (first <= 0 || last <= 0) continue;
    const momentum = last / first - 1;
    returns.push(momentum >= Number(entry) ? next / last - 1 : 0);
  }
  return returns;
}

export function walkForwardWindows(tradeCount: number): Array<{ inSampleStart: number; inSampleEnd: number; outSampleStart: number; outSampleEnd: number }> {
  const windows = [];
  for (let start = 0; start + WALK_FORWARD_IN_SAMPLE + WALK_FORWARD_OUT_SAMPLE <= tradeCount; start += WALK_FORWARD_STEP) {
    const inSampleEnd = start + WALK_FORWARD_IN_SAMPLE;
    windows.push({
      inSampleStart: start,
      inSampleEnd,
      outSampleStart: inSampleEnd,
      outSampleEnd: inSampleEnd + WALK_FORWARD_OUT_SAMPLE
    });
  }
  return windows;
}

export function runWalkForward(trades: TapeTrade[]): WalkForwardResult {
  const windows: WalkForwardWindow[] = [];
  const trials = LOOKBACKS.length * ENTRIES.length;
  for (const window of walkForwardWindows(trades.length)) {
    let best: { lookback: number; entry: string; score: number } | null = null;
    for (const lookback of LOOKBACKS) {
      for (const entry of ENTRIES) {
        const score = deflatedSharpe(strategyReturns(trades, lookback, entry, window.inSampleStart, window.inSampleEnd), trials);
        if (score !== null && (!best || score > best.score)) best = { lookback, entry, score };
      }
    }
    const chosen = best ?? { lookback: 8, entry: "0.008", score: Number.NaN };
    const out = deflatedSharpe(strategyReturns(trades, chosen.lookback, chosen.entry, window.outSampleStart, window.outSampleEnd), trials);
    windows.push({
      ...window,
      bestLookback: chosen.lookback,
      bestEntry: chosen.entry,
      inSampleDeflatedSharpe: Number.isFinite(chosen.score) ? chosen.score.toFixed(8) : null,
      outSampleDeflatedSharpe: out === null ? null : out.toFixed(8)
    });
  }
  const last = windows.at(-1);
  return {
    windows,
    inSampleDeflatedSharpe: last?.inSampleDeflatedSharpe ?? null,
    outSampleDeflatedSharpe: last?.outSampleDeflatedSharpe ?? null
  };
}
