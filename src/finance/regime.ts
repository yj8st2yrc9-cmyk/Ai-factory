export type MarketRegime = "bull" | "range" | "bear_or_turbulent" | "neutral";

export interface RegimeState {
  regime: MarketRegime;
  pending: MarketRegime | null;
  pendingCount: number;
}

export const REGIME_SMA_DAYS = 20;
export const REGIME_VOL_TURBULENT = 0.04;
export const REGIME_HYSTERESIS_BARS = 2;
export const MEME_REGIME_GROUP = ["DOGE-USD", "PEPE-USD", "BONK-USD", "WIF-USD"] as const;

export function classifyRegime(dailyCloses: number[]): MarketRegime {
  if (dailyCloses.length < REGIME_SMA_DAYS + 2) return "neutral";
  const window = dailyCloses.slice(-REGIME_SMA_DAYS);
  const sma = window.reduce((sum, value) => sum + value, 0) / window.length;
  const returns: number[] = [];
  for (let index = 1; index < dailyCloses.length; index += 1) {
    if (dailyCloses[index - 1] > 0) returns.push(dailyCloses[index] / dailyCloses[index - 1] - 1);
  }
  const recent = returns.slice(-REGIME_SMA_DAYS);
  const mean = recent.reduce((sum, value) => sum + value, 0) / recent.length;
  const variance = recent.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, recent.length - 1);
  const vol = Math.sqrt(variance);
  const last = dailyCloses.at(-1) ?? 0;
  if (vol >= REGIME_VOL_TURBULENT || last < sma * 0.98) return "bear_or_turbulent";
  if (last > sma * 1.02) return "bull";
  return "range";
}

export function applyRegimeHysteresis(state: RegimeState, candidate: MarketRegime): RegimeState {
  if (candidate === "neutral") return state;
  if (candidate === state.regime) return { regime: state.regime, pending: null, pendingCount: 0 };
  const pendingCount = state.pending === candidate ? state.pendingCount + 1 : 1;
  if (pendingCount >= REGIME_HYSTERESIS_BARS) return { regime: candidate, pending: null, pendingCount: 0 };
  return { regime: state.regime, pending: candidate, pendingCount };
}

export function regimeBlocksEntry(regime: MarketRegime, instrumentId: string): boolean {
  if (regime === "neutral" || regime === "bull") return false;
  if (regime === "bear_or_turbulent") return true;
  return (MEME_REGIME_GROUP as readonly string[]).includes(instrumentId);
}

const regimeStates = new Map<string, RegimeState>();

export function clearRegimeMemory(): void {
  regimeStates.clear();
}

export function observeRegime(instrumentId: string, dailyCloses: number[]): MarketRegime {
  const candidate = classifyRegime(dailyCloses);
  if (candidate === "neutral") return "neutral";
  const previous = regimeStates.get(instrumentId) ?? { regime: candidate, pending: null, pendingCount: 0 };
  const next = applyRegimeHysteresis(previous, candidate);
  regimeStates.set(instrumentId, next);
  return next.regime;
}

export function dailyClosesFromTrades(trades: Array<{ timestampUtc: string; price: string }>, asOfUtc: string): number[] {
  const byDay = new Map<string, number>();
  for (const trade of trades) {
    if (!(trade.timestampUtc < asOfUtc)) continue;
    byDay.set(trade.timestampUtc.slice(0, 10), Number(trade.price));
  }
  return [...byDay.values()].filter(value => Number.isFinite(value) && value > 0);
}
