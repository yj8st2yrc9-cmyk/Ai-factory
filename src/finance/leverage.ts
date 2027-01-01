export const FUNDING_HISTORY_MIN = 20;
export const FUNDING_EXTREME_PERCENTILE = 0.95;
export const FUNDING_CROWDED_SHORT_PERCENTILE = 0.05;
export const FUNDING_EXTREME_Z = 2;
export const LEVERAGE_MAX_AGE_MS = 2 * 60 * 60_000;

export interface FundingPoint {
  timestampUtc: string;
  relativeFundingRate: number;
}

export interface OpenInterestPoint {
  instrumentId: string;
  observedAtUtc: string;
  openInterest: number;
}

export interface LeverageReading {
  instrumentId: string;
  status: "ready" | "non disponibile";
  relativeFundingRate: string | null;
  percentile: string | null;
  zScore: string | null;
  openInterest: string | null;
  openInterestChange: string | null;
  crowdedLongs: boolean;
  crowdedShorts: boolean;
  observedAtUtc: string | null;
  reason: string;
}

const oiHistory: OpenInterestPoint[] = [];

export function clearOpenInterestHistory(): void {
  oiHistory.length = 0;
}

export function recordOpenInterest(point: OpenInterestPoint): void {
  const last = [...oiHistory].reverse().find(item => item.instrumentId === point.instrumentId);
  if (last && last.observedAtUtc === point.observedAtUtc) return;
  oiHistory.push(point);
}

export function openInterestHistory(instrumentId: string, asOfUtc: string): OpenInterestPoint[] {
  return oiHistory.filter(item => item.instrumentId === instrumentId && item.observedAtUtc < asOfUtc);
}

function percentileRank(history: number[], value: number): number {
  const below = history.filter(item => item <= value).length;
  return below / history.length;
}

function zScore(history: number[], value: number): number | null {
  if (history.length < 2) return null;
  const mean = history.reduce((sum, item) => sum + item, 0) / history.length;
  const variance = history.reduce((sum, item) => sum + (item - mean) ** 2, 0) / (history.length - 1);
  const std = Math.sqrt(variance);
  if (!std) return null;
  return (value - mean) / std;
}

/** Extreme funding uses relativeFundingRate against its own history. Missing data does not relax limits. */
export function readLeverage(input: {
  instrumentId: string;
  asOfUtc: string;
  relativeFundingRate: number | null;
  observedAtUtc: string | null;
  history: FundingPoint[];
  openInterest: number | null;
}): LeverageReading {
  const history = input.history
    .filter(point => point.timestampUtc < input.asOfUtc)
    .map(point => point.relativeFundingRate)
    .filter(value => Number.isFinite(value));
  const age = input.observedAtUtc ? Date.parse(input.asOfUtc) - Date.parse(input.observedAtUtc) : null;
  if (
    input.relativeFundingRate === null ||
    !Number.isFinite(input.relativeFundingRate) ||
    history.length < FUNDING_HISTORY_MIN ||
    age === null ||
    !Number.isFinite(age) ||
    age > LEVERAGE_MAX_AGE_MS ||
    age < 0
  ) {
    return {
      instrumentId: input.instrumentId,
      status: "non disponibile",
      relativeFundingRate: input.relativeFundingRate === null ? null : String(input.relativeFundingRate),
      percentile: null,
      zScore: null,
      openInterest: input.openInterest === null ? null : String(input.openInterest),
      openInterestChange: null,
      crowdedLongs: false,
      crowdedShorts: false,
      observedAtUtc: input.observedAtUtc,
      reason: "Funding o storico non disponibile o stantio"
    };
  }
  const percentile = percentileRank(history, input.relativeFundingRate);
  const z = zScore(history, input.relativeFundingRate);
  const crowdedLongs = percentile >= FUNDING_EXTREME_PERCENTILE || (z !== null && z >= FUNDING_EXTREME_Z);
  const crowdedShorts = percentile <= FUNDING_CROWDED_SHORT_PERCENTILE || (z !== null && z <= -FUNDING_EXTREME_Z);
  const prior = openInterestHistory(input.instrumentId, input.asOfUtc);
  const previous = prior.at(-1);
  const change = previous && input.openInterest !== null && previous.openInterest > 0
    ? ((input.openInterest - previous.openInterest) / previous.openInterest).toFixed(8)
    : null;
  return {
    instrumentId: input.instrumentId,
    status: "ready",
    relativeFundingRate: input.relativeFundingRate.toFixed(12),
    percentile: percentile.toFixed(4),
    zScore: z === null ? null : z.toFixed(4),
    openInterest: input.openInterest === null ? null : String(input.openInterest),
    openInterestChange: change,
    crowdedLongs,
    crowdedShorts,
    observedAtUtc: input.observedAtUtc,
    reason: crowdedLongs
      ? "Funding relativo estremo: long affollati"
      : crowdedShorts
        ? "Funding relativo estremo: short affollati"
        : "Funding relativo nella propria storia"
  };
}
