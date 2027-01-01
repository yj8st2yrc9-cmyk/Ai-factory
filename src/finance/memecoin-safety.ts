import { compareDecimal, divideDecimal, multiplyDecimal } from "./decimal.js";
import type { TapeTrade } from "./market-tape.js";

export interface MemecoinSafetyInput {
  universe: "liquid_spot" | "meme_high_risk" | "verification";
  lpLocked: boolean | null;
  mintAuthorityRevoked: boolean | null;
  freezeAuthorityRevoked?: boolean | null;
  top10HolderShare: string | null;
  trades: readonly TapeTrade[];
  asOfUtc: string;
}

export interface MemecoinSafetyVerdict {
  applies: boolean;
  reject: boolean;
  reasons: string[];
  volumeRatio: string | null;
}

const WINDOW_MS = 30 * 60_000;

function notionalBetween(trades: readonly TapeTrade[], startMs: number, endMs: number): string {
  let total = "0";
  for (const trade of trades) {
    const time = Date.parse(trade.timestampUtc);
    if (time >= startMs && time < endMs) {
      total = (Number(total) + Number(multiplyDecimal(trade.price, trade.size, 8))).toFixed(8);
    }
  }
  return total;
}

export function volumeSpikeRatio(trades: readonly TapeTrade[], asOfUtc: string): string | null {
  const asOf = Date.parse(asOfUtc);
  if (!Number.isFinite(asOf) || trades.length === 0) return null;
  const recent = notionalBetween(trades, asOf - WINDOW_MS, asOf);
  const previous = notionalBetween(trades, asOf - 2 * WINDOW_MS, asOf - WINDOW_MS);
  if (compareDecimal(previous, "0") <= 0) return null;
  return divideDecimal(recent, previous, 8);
}

/** Unknown safety fields reject. Nothing is treated as safe by default. */
export function evaluateMemecoinSafety(input: MemecoinSafetyInput): MemecoinSafetyVerdict {
  if (input.universe !== "meme_high_risk") {
    return { applies: false, reject: false, reasons: [], volumeRatio: null };
  }
  const reasons: string[] = [];
  if (input.lpLocked !== true) reasons.push(input.lpLocked === null ? "LP_SCONOSCIUTO" : "LP_NON_BLOCCATA");
  if (input.mintAuthorityRevoked !== true) {
    reasons.push(input.mintAuthorityRevoked === null ? "MINT_SCONOSCIUTO" : "MINT_NON_REVOCATA");
  }
  if (input.freezeAuthorityRevoked !== true) {
    reasons.push(input.freezeAuthorityRevoked == null ? "FREEZE_SCONOSCIUTO" : "FREEZE_NON_REVOCATA");
  }
  if (input.top10HolderShare === null) reasons.push("HOLDER_SCONOSCIUTO");
  else if (compareDecimal(input.top10HolderShare, "0.25") >= 0) reasons.push("HOLDER_SOPRA_SOGLIA");
  const volumeRatio = volumeSpikeRatio(input.trades, input.asOfUtc);
  if (volumeRatio === null) reasons.push("VOLUME_SCONOSCIUTO");
  else if (compareDecimal(volumeRatio, "3") < 0) reasons.push("VOLUME_SOTTO_SOGLIA");
  return { applies: true, reject: reasons.length > 0, reasons, volumeRatio };
}
