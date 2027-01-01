export const TOTAL_OPEN_RISK_CAP = 0.015;
export const MEME_GROUP_RISK_CAP = 0.0075;
export const CORRELATION_SHRINK_START = 0.7;
export const CORRELATION_SHRINK_FULL = 0.9;
export const MEME_RISK_GROUP = ["DOGE-USD", "PEPE-USD", "BONK-USD", "WIF-USD"] as const;

export interface OpenRiskPosition {
  instrumentId: string;
  riskFraction: number;
}

export interface PortfolioRiskReading {
  openRisk: string;
  memeOpenRisk: string;
  totalCap: string;
  memeCap: string;
  correlation: string | null;
  shrink: string;
  remaining: string;
  blocked: boolean;
  reason: string;
}

const book: OpenRiskPosition[] = [];

export function clearOpenRiskBook(): void {
  book.length = 0;
}

export function setOpenRisk(instrumentId: string, riskFraction: number): void {
  const index = book.findIndex(item => item.instrumentId === instrumentId);
  if (riskFraction <= 0) {
    if (index >= 0) book.splice(index, 1);
    return;
  }
  if (index >= 0) book[index] = { instrumentId, riskFraction };
  else book.push({ instrumentId, riskFraction });
}

export function listOpenRisk(): readonly OpenRiskPosition[] {
  return book;
}

export function correlationShrink(correlation: number | null): number {
  if (correlation === null || !Number.isFinite(correlation)) return 1;
  if (correlation <= CORRELATION_SHRINK_START) return 1;
  if (correlation >= CORRELATION_SHRINK_FULL) return 0.5;
  const span = CORRELATION_SHRINK_FULL - CORRELATION_SHRINK_START;
  return 1 - 0.5 * ((correlation - CORRELATION_SHRINK_START) / span);
}

export function readPortfolioRisk(input: {
  instrumentId: string;
  proposedRiskFraction: number;
  correlation: number | null;
  positions?: readonly OpenRiskPosition[];
}): PortfolioRiskReading {
  const positions = input.positions ?? book;
  const shrink = correlationShrink(input.correlation);
  const totalCap = TOTAL_OPEN_RISK_CAP * shrink;
  const memeCap = MEME_GROUP_RISK_CAP * shrink;
  const openRisk = positions.reduce((sum, item) => sum + item.riskFraction, 0);
  const memeOpenRisk = positions
    .filter(item => (MEME_RISK_GROUP as readonly string[]).includes(item.instrumentId))
    .reduce((sum, item) => sum + item.riskFraction, 0);
  const meme = (MEME_RISK_GROUP as readonly string[]).includes(input.instrumentId);
  const remainingTotal = Math.max(0, totalCap - openRisk);
  const remainingMeme = meme ? Math.max(0, memeCap - memeOpenRisk) : remainingTotal;
  const remaining = Math.min(remainingTotal, remainingMeme);
  const blocked = input.proposedRiskFraction > remaining + 1e-12;
  return {
    openRisk: openRisk.toFixed(6),
    memeOpenRisk: memeOpenRisk.toFixed(6),
    totalCap: totalCap.toFixed(6),
    memeCap: memeCap.toFixed(6),
    correlation: input.correlation === null ? null : input.correlation.toFixed(4),
    shrink: shrink.toFixed(4),
    remaining: remaining.toFixed(6),
    blocked,
    reason: blocked ? "Il rischio aperto supera il tetto di portafoglio" : "Rischio aperto dentro il tetto"
  };
}

/** Average pairwise correlation of aligned return series. Missing series stay null. */
export function averagePairwiseCorrelation(series: number[][]): number | null {
  if (series.length < 2) return null;
  const length = Math.min(...series.map(item => item.length));
  if (length < 8) return null;
  const clipped = series.map(item => item.slice(-length));
  const correlations: number[] = [];
  for (let left = 0; left < clipped.length; left += 1) {
    for (let right = left + 1; right < clipped.length; right += 1) {
      const value = pearson(clipped[left], clipped[right]);
      if (value !== null) correlations.push(value);
    }
  }
  if (!correlations.length) return null;
  return correlations.reduce((sum, value) => sum + value, 0) / correlations.length;
}

function pearson(left: number[], right: number[]): number | null {
  const n = Math.min(left.length, right.length);
  if (n < 8) return null;
  const a = left.slice(-n);
  const b = right.slice(-n);
  const meanA = a.reduce((sum, value) => sum + value, 0) / n;
  const meanB = b.reduce((sum, value) => sum + value, 0) / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let index = 0; index < n; index += 1) {
    const da = a[index] - meanA;
    const db = b[index] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  if (denA <= 0 || denB <= 0) return null;
  return num / Math.sqrt(denA * denB);
}
