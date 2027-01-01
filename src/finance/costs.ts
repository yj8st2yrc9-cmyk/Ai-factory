import {
  addDecimal,
  compareDecimal,
  divideDecimal,
  multiplyDecimal
} from "./decimal.js";

export const MIN_SLIPPAGE_PER_SIDE = "0.001";
export const DEFAULT_FEE_BPS = "10";

export interface CostBreakdown {
  feeRate: string;
  spreadRate: string | null;
  slippageRate: string;
  impactRate: string | null;
  totalRate: string | null;
  complete: boolean;
}

function sqrtRatio(sizeUsd: string, volumeUsd: string): string | null {
  const size = Number(sizeUsd);
  const volume = Number(volumeUsd);
  if (!Number.isFinite(size) || !Number.isFinite(volume) || size <= 0 || volume <= 0) return null;
  return Math.sqrt(size / volume).toFixed(8);
}

export function feeRateFromBps(feeBps = DEFAULT_FEE_BPS): string {
  const rate = divideDecimal(feeBps, "10000", 8);
  if (rate === null) throw new Error("Fee rate unavailable");
  return rate;
}

export function floorSlippage(observed: string | null): string {
  if (!observed || compareDecimal(observed, MIN_SLIPPAGE_PER_SIDE) < 0) return MIN_SLIPPAGE_PER_SIDE;
  return observed;
}

/** impact ≈ daily volatility × sqrt(size / daily volume). Missing volume or vol stays unknown. */
export function marketImpactRate(dailyVolatility: string | null, sizeUsd: string, dailyVolumeUsd: string | null): string | null {
  if (!dailyVolatility || !dailyVolumeUsd) return null;
  const root = sqrtRatio(sizeUsd, dailyVolumeUsd);
  if (root === null) return null;
  return multiplyDecimal(dailyVolatility, root, 8);
}

export function buildCostBreakdown(input: {
  spreadRate: string | null;
  observedSlippage: string | null;
  dailyVolatility: string | null;
  sizeUsd: string;
  dailyVolumeUsd: string | null;
  feeBps?: string;
}): CostBreakdown {
  const feeRate = feeRateFromBps(input.feeBps);
  const slippageRate = floorSlippage(input.observedSlippage);
  const impactRate = marketImpactRate(input.dailyVolatility, input.sizeUsd, input.dailyVolumeUsd);
  if (input.spreadRate === null || impactRate === null) {
    return {
      feeRate,
      spreadRate: input.spreadRate,
      slippageRate,
      impactRate,
      totalRate: null,
      complete: false
    };
  }
  const totalRate = addDecimal(addDecimal(addDecimal(feeRate, input.spreadRate, 8), slippageRate, 8), impactRate, 8);
  return {
    feeRate,
    spreadRate: input.spreadRate,
    slippageRate,
    impactRate,
    totalRate,
    complete: true
  };
}

export function applyMinimumSlippagePrice(mid: string, side: "buy" | "sell", vwap: string | null): string {
  const bump = multiplyDecimal(mid, MIN_SLIPPAGE_PER_SIDE, 8);
  const floor = side === "buy" ? addDecimal(mid, bump, 8) : addDecimal(mid, `-${bump}`, 8);
  if (!vwap) return floor;
  if (side === "buy") return compareDecimal(vwap, floor) >= 0 ? vwap : floor;
  return compareDecimal(vwap, floor) <= 0 ? vwap : floor;
}
