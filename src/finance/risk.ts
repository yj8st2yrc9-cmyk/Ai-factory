import { addDecimal, compareDecimal, divideDecimal, multiplyDecimal, subtractDecimal } from "./decimal.js";

export const RISK_CONTRACT = "mehy.risk.v1" as const;
export const PAPER_RISK_FRACTION = "0.005";
export const HARD_STOP_FRACTION = "0.15";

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
  accountUsd?: string;
  drawdown?: string;
  entryPrice?: string | null;
  stopPrice?: string | null;
  costsComplete?: boolean;
  memeSafetyReasons?: string[];
  atr?: string | null;
  costRate?: string | null;
  fundingCrowdedLongs?: boolean;
  fundingCrowdedShorts?: boolean;
  fundingAvailable?: boolean;
  portfolioBlocked?: boolean;
  regimeBlocked?: boolean;
}

export interface RiskVerdict {
  contractVersion: typeof RISK_CONTRACT;
  veto: boolean;
  reasons: string[];
  paperSizeUsd: string;
  brakeMultiplier: string;
  liveOrder: null;
}

export function drawdownBrake(drawdown: string | undefined): string {
  const value = drawdown ?? "0";
  if (compareDecimal(value, "0.15") >= 0) return "0";
  if (compareDecimal(value, "0.10") >= 0) return "0.25";
  if (compareDecimal(value, "0.05") >= 0) return "0.5";
  return "1";
}

export function hardStopPrice(entryPrice: string): string {
  return multiplyDecimal(entryPrice, subtractDecimal("1", HARD_STOP_FRACTION, 8), 8);
}

/** One stop for the life of a paper position: 2×ATR, never below the −15% hard maximum loss. */
export function positionStopPrice(entryPrice: string, atr?: string | null): string {
  const hard = hardStopPrice(entryPrice);
  if (!atr || compareDecimal(atr, "0") <= 0) return hard;
  const atrStop = subtractDecimal(entryPrice, multiplyDecimal(atr, "2", 8), 8);
  if (compareDecimal(atrStop, hard) < 0) return hard;
  if (compareDecimal(atrStop, entryPrice) >= 0) return hard;
  return atrStop;
}

/** size = (account × 0.5% × brake) / (entry − stop + round-trip costs), returned as USD notional. */
export function riskSizedNotionalUsd(input: {
  accountUsd: string;
  entryPrice: string;
  stopPrice: string;
  brakeMultiplier: string;
  costRate?: string | null;
}): string | null {
  const stopDistance = subtractDecimal(input.entryPrice, input.stopPrice, 8);
  if (compareDecimal(stopDistance, "0") <= 0) return null;
  const costDistance = input.costRate && compareDecimal(input.costRate, "0") > 0
    ? multiplyDecimal(multiplyDecimal(input.entryPrice, input.costRate, 8), "2", 8)
    : "0";
  const lossPerUnit = addDecimal(stopDistance, costDistance, 8);
  const riskUsd = multiplyDecimal(multiplyDecimal(input.accountUsd, PAPER_RISK_FRACTION, 8), input.brakeMultiplier, 8);
  const units = divideDecimal(riskUsd, lossPerUnit, 8);
  if (units === null) return null;
  return multiplyDecimal(units, input.entryPrice, 8);
}

function sizeFromDepth(paperNotionalUsd: string, executableDepthUsd: string | null, maxDepthShare: string, minPaperNotionalUsd: string): { paperSizeUsd: string; reduced: boolean; belowMin: boolean } {
  if (!executableDepthUsd) return { paperSizeUsd: "0", reduced: false, belowMin: false };
  const depthCap = multiplyDecimal(executableDepthUsd, maxDepthShare, 8);
  const paperSizeUsd = compareDecimal(paperNotionalUsd, depthCap) <= 0 ? paperNotionalUsd : depthCap;
  return {
    paperSizeUsd,
    reduced: compareDecimal(paperNotionalUsd, depthCap) > 0,
    belowMin: compareDecimal(paperSizeUsd, minPaperNotionalUsd) < 0
  };
}

/** Single RISK authority for brain, belt and floor. Live orders stay impossible. */
export function evaluateRisk(input: RiskInput): RiskVerdict {
  const reasons: string[] = [];
  const brakeMultiplier = drawdownBrake(input.drawdown);
  const entry = input.entryPrice ?? null;
  const stop = input.stopPrice ?? (entry ? positionStopPrice(entry, input.atr) : null);
  const formulaSize = entry && stop
    ? riskSizedNotionalUsd({
        accountUsd: input.accountUsd ?? "500.00",
        entryPrice: entry,
        stopPrice: stop,
        brakeMultiplier,
        costRate: input.costRate
      })
    : null;
  const accountUsd = input.accountUsd ?? "500.00";
  const uncapped = formulaSize ?? input.paperNotionalUsd;
  const requested = compareDecimal(uncapped, accountUsd) <= 0 ? uncapped : accountUsd;
  const size = sizeFromDepth(requested, input.executableDepthUsd, input.maxDepthShare, input.minPaperNotionalUsd);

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
  if (brakeMultiplier === "0") reasons.push("FRENO_DRAWDOWN");
  else if (brakeMultiplier !== "1") reasons.push("FRENO_DRAWDOWN_RIDOTTO");
  if (input.costsComplete === false) reasons.push("COSTI_INCOMPLETI");
  if (input.fundingAvailable === false) reasons.push("FUNDING_NON_DISPONIBILE");
  if (input.fundingCrowdedLongs) reasons.push("FUNDING_LONG_AFFOLLATO");
  if (input.fundingCrowdedShorts) reasons.push("FUNDING_SHORT_AFFOLLATO");
  if (input.portfolioBlocked) reasons.push("PORTAFOGLIO_OLTRE_TETTO");
  if (input.regimeBlocked) reasons.push("REGIME_SFAVOREVOLE");
  for (const reason of input.memeSafetyReasons ?? []) reasons.push(reason);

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
    reason !== "NO_LIVE_ORDERS" &&
    reason !== "SIZE_RIDOTTA_DA_PROFONDITA" &&
    reason !== "FRENO_DRAWDOWN_RIDOTTO" &&
    reason !== "FUNDING_NON_DISPONIBILE" &&
    reason !== "FUNDING_SHORT_AFFOLLATO"
  );

  return {
    contractVersion: RISK_CONTRACT,
    veto: blocking.length > 0,
    reasons,
    paperSizeUsd: blocking.length > 0 ? "0" : size.paperSizeUsd,
    brakeMultiplier,
    liveOrder: null
  };
}
