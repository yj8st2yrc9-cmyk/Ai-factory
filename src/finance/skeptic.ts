export const SKEPTIC_CONTRACT = "mehy.skeptic.v1" as const;

export interface TrialRecord {
  id: string;
  idea: string;
  change: string;
  recordedAtUtc: string;
}

export interface SkepticReading {
  contractVersion: typeof SKEPTIC_CONTRACT;
  bars: number;
  trials: number;
  tStat: string | null;
  luckBar: string;
  championTStat: string | null;
  championDrawdown: string | null;
  maxDrawdown: string | null;
  promote: boolean;
  verdict: "promuovi" | "boccia" | "non disponibile";
  reason: string;
}

const EULER = 0.5772156649;

const trials: TrialRecord[] = [];
let champion: { id: string; tStat: string; maxDrawdown: string } | null = null;

export function clearTrialsRegister(): void {
  trials.length = 0;
  champion = null;
}

export function recordTrial(idea: string, change: string, recordedAtUtc: string): TrialRecord {
  const record = {
    id: `trial.${trials.length + 1}`,
    idea,
    change,
    recordedAtUtc
  };
  trials.push(record);
  return record;
}

export function listTrials(): readonly TrialRecord[] {
  return trials;
}

export function trialCount(): number {
  return trials.length;
}

export function setChampion(id: string, tStat: string, maxDrawdown: string): void {
  champion = { id, tStat, maxDrawdown };
}

export function readChampion(): { id: string; tStat: string; maxDrawdown: string } | null {
  return champion;
}

/** Acklam approximation of the inverse standard normal CDF. */
export function inverseNormal(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error("inverseNormal requires p in (0,1)");
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  let q: number;
  let r: number;
  if (p < plow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > phigh) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5;
  r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Expected maximum t of N worthless ideas. N=1 has no search premium. */
export function luckBar(trialCountValue: number): string {
  const n = Math.max(1, Math.floor(trialCountValue));
  if (n <= 1) return "0.00000000";
  const expected = (1 - EULER) * inverseNormal(1 - 1 / n) + EULER * inverseNormal(1 - 1 / (n * Math.E));
  return expected.toFixed(8);
}

export function tStatFromReturns(returns: readonly number[]): string | null {
  if (returns.length < 2) return null;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1);
  const std = Math.sqrt(variance);
  if (!Number.isFinite(std) || std === 0) return null;
  return ((mean / std) * Math.sqrt(returns.length)).toFixed(8);
}

export function evaluateSkeptic(input: {
  returns: readonly number[];
  maxDrawdown: string | null;
  asOfUtc: string;
  idea?: string;
}): SkepticReading {
  if (trialCount() === 0) {
    recordTrial(input.idea ?? "signal.momentum.v4", "champion iniziale paper", input.asOfUtc);
  }
  const tStat = tStatFromReturns(input.returns);
  const bar = luckBar(Math.max(trialCount(), 1));
  const currentChampion = champion;
  if (tStat === null) {
    return {
      contractVersion: SKEPTIC_CONTRACT,
      bars: input.returns.length,
      trials: trialCount(),
      tStat: null,
      luckBar: bar,
      championTStat: currentChampion?.tStat ?? null,
      championDrawdown: currentChampion?.maxDrawdown ?? null,
      maxDrawdown: input.maxDrawdown,
      promote: false,
      verdict: "non disponibile",
      reason: "SKEPTIC non ha abbastanza barre per il t-stat. Nessun risultato è promosso."
    };
  }
  const clearsLuck = Number(tStat) > Number(bar);
  const beatsChampion = !currentChampion || Number(tStat) - Number(currentChampion.tStat) > 2;
  const drawdownOk = !currentChampion || !input.maxDrawdown
    ? Boolean(input.maxDrawdown) || !currentChampion
    : Number(input.maxDrawdown) <= 1.2 * Number(currentChampion.maxDrawdown);
  const promote = Boolean(clearsLuck && beatsChampion && drawdownOk && (!currentChampion || input.maxDrawdown));
  if (promote && input.maxDrawdown) setChampion(input.idea ?? "signal.momentum.v4", tStat, input.maxDrawdown);
  return {
    contractVersion: SKEPTIC_CONTRACT,
    bars: input.returns.length,
    trials: trialCount(),
    tStat,
    luckBar: bar,
    championTStat: currentChampion?.tStat ?? null,
    championDrawdown: currentChampion?.maxDrawdown ?? null,
    maxDrawdown: input.maxDrawdown,
    promote,
    verdict: promote ? "promuovi" : "boccia",
    reason: promote
      ? `SKEPTIC promuove: t ${tStat} sopra la luck bar ${bar}.`
      : `SKEPTIC boccia: t ${tStat}, luck bar ${bar}, champion ${currentChampion?.tStat ?? "assente"}.`
  };
}
