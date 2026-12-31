import { compareDecimal, multiplyDecimal } from "./decimal.js";

export const RISK_CONTRACT = "mehy.risk.v1" as const;

export interface RiskInput {
  tapePresent: boolean;
  windowEmpty: boolean;
  hasTimestamps: boolean;
  hasDepth: boolean;
  quotePresent: boolean;
  tradePresent: boolean;
  spread: string | null;
  maxSpread: string;
  quoteAgeMs: number | null;
  maxQuoteAgeMs: number;
  executableDepthUsd: string | null;
  minExecutableDepthUsd: string;
  paperNotionalUsd: string;
  maxDepthShare: string;
  minPaperNotionalUsd: string;
  buyFillComplete: boolean | null;
  sellFillComplete: boolean | null;
  universe: "liquid_spot" | "meme_high_risk" | "verification";
  momentumComplete: boolean;
  sniperReady: boolean | null;
  rugOppose: boolean;
  shillCampaign: boolean;
  currencyUsd: boolean;
  qualityComplete: boolean;
  lpLocked: boolean | null;
  devSupplyShare: string | null;
  topHolderCluster: string | null;
  socialPosts: number | null;
  requestedLiveExecution: boolean;
}

export interface RiskVerdict {
  contractVersion: typeof RISK_CONTRACT;
  veto: boolean;
  reasons: string[];
  paperSizeUsd: string;
  liveOrder: null;
}

function sizeFromDepth(input: RiskInput): { paperSizeUsd: string; reduced: boolean; belowMin: boolean } {
  if (!input.executableDepthUsd) return { paperSizeUsd: "0", reduced: false, belowMin: false };
  const depthCap = multiplyDecimal(input.executableDepthUsd, input.maxDepthShare, 8);
  const paperSizeUsd = compareDecimal(input.paperNotionalUsd, depthCap) <= 0 ? input.paperNotionalUsd : depthCap;
  return {
    paperSizeUsd,
    reduced: compareDecimal(input.paperNotionalUsd, depthCap) > 0,
    belowMin: compareDecimal(paperSizeUsd, input.minPaperNotionalUsd) < 0
  };
}

/** Single RISK authority for brain, belt and floor. Live orders stay impossible. */
export function evaluateRisk(input: RiskInput): RiskVerdict {
  const reasons: string[] = [];
  const size = sizeFromDepth(input);

  if (!input.tapePresent) reasons.push("TAPE_ABSENT");
  if (input.windowEmpty) reasons.push("FINESTRA_VUOTA");
  if (input.tapePresent && !input.hasTimestamps) reasons.push("TIMESTAMP_ASSENTE");
  if (input.tapePresent && !input.hasDepth) reasons.push("PROFONDITA_ASSENTE");
  if (input.tapePresent && !input.quotePresent) reasons.push("QUOTE_ASSENTE");
  if (input.tapePresent && !input.tradePresent) reasons.push("TRADE_ASSENTE");
  if (!input.qualityComplete) reasons.push("NASTRO_PARZIALE");
  if (!input.currencyUsd) reasons.push("VALUTA_NON_USD");
  if (input.spread === null) reasons.push("SPREAD_ASSENTE");
  else if (compareDecimal(input.spread, input.maxSpread) > 0) reasons.push("SPREAD_OLTRE_SOGLIA");
  if (input.quoteAgeMs !== null && input.quoteAgeMs > input.maxQuoteAgeMs) reasons.push("QUOTE_STALE");
  if (size.reduced) reasons.push("SIZE_RIDOTTA_DA_PROFONDITA");
  if (size.belowMin) reasons.push("SIZE_SOTTO_MINIMO");
  if (input.buyFillComplete === false || input.sellFillComplete === false) reasons.push("PROFONDITA_INSUFFICIENTE");
  if (input.executableDepthUsd && compareDecimal(input.executableDepthUsd, input.minExecutableDepthUsd) < 0) {
    reasons.push("PROFONDITA_SOTTO_MINIMO");
  }
  if (input.universe === "meme_high_risk") reasons.push("MEME_NON_OPERABILE");
  if (!input.momentumComplete) reasons.push("MOMENTUM_INCOMPLETO");
  if (input.sniperReady === false) reasons.push("SNIPER_BOOK_NON_PRONTO");
  if (input.rugOppose && input.universe !== "meme_high_risk") reasons.push("RUG_BOOK_DEBOLE");
  if (input.shillCampaign) reasons.push("SHILL_CAMPAGNA");

  const integrityRequired = input.universe !== "liquid_spot";
  if (integrityRequired) {
    if (input.lpLocked === null) reasons.push("LP_SCONOSCIUTO");
    if (input.devSupplyShare === null) reasons.push("DEV_SCONOSCIUTO");
    if (input.topHolderCluster === null) reasons.push("WHALE_SCONOSCIUTO");
    if (input.socialPosts === null) reasons.push("SHILL_SCONOSCIUTO");
  }

  if (input.requestedLiveExecution) reasons.push("EXECUTION_REQUESTED");
  reasons.push("NO_LIVE_ORDERS");

  const blocking = reasons.filter(reason =>
    reason !== "NO_LIVE_ORDERS" && reason !== "SIZE_RIDOTTA_DA_PROFONDITA"
  );

  return {
    contractVersion: RISK_CONTRACT,
    veto: blocking.length > 0,
    reasons,
    paperSizeUsd: blocking.length > 0 ? "0" : size.paperSizeUsd,
    liveOrder: null
  };
}
