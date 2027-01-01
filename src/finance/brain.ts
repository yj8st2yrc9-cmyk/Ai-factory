import {
  DEFAULT_ASSESSMENT_CONTEXT,
  readMomentum,
  type AssessmentAction,
  type AssessmentContext,
  type AssessmentSpecialist,
  type SignalReading
} from "./assessment.js";
import { createJournalRecord, type MehyJournalRecord } from "./journal.js";
import { buildPaperDecision, type MehyPaperDecision } from "./paper-decision.js";
import { drawdownBrake, evaluateRisk, positionStopPrice } from "./risk.js";
import { MEHY_SPECIALISTS } from "./specialists.js";
import { buildCostBreakdown, type CostBreakdown } from "./costs.js";
import { quoteMicroprice } from "./microprice.js";
import { evaluateMemecoinSafety } from "./memecoin-safety.js";
import { evaluateSkeptic, recordTrial, trialCount, type SkepticReading } from "./skeptic.js";
import { HELIUS_CHAIN_ADAPTER, readHeliusIntegrity } from "./helius-stub.js";
import { readIndicators, type IndicatorReading } from "./indicators.js";
import { runDebate, type DebateResult } from "./debate.js";
import { readInvestorLenses, type InvestorLens } from "./lenses.js";
import { runParameterSweep } from "./sweep.js";
import type { LeverageReading } from "./leverage.js";
import { readPortfolioRisk } from "./portfolio-risk.js";
import { holderShareChange } from "./solana-rug.js";
import { dailyClosesFromTrades, observeRegime, regimeBlocksEntry, type MarketRegime } from "./regime.js";
import { activeLessons, type ActiveLesson, type ClosedLesson } from "./lessons.js";
import {
  reviewSealedAssessments,
  reviseAfterReview,
  visibleDissent,
  type FinancePeerReview,
  type SpecialistRevision
} from "./peer-review.js";
import {
  addDecimal,
  compareDecimal,
  divideDecimal,
  multiplyDecimal,
  subtractDecimal
} from "./decimal.js";
import { DEFAULT_MEHY_FEEDS, type MehyFeeds } from "./feeds.js";
import {
  lastQuote,
  quoteSpread,
  snapshotTape,
  tapeWindowBefore,
  walkBook,
  type MarketTape,
  type TapeQuote,
  type TapeTrade
} from "./market-tape.js";

export const BRAIN_CONTRACT = "mehy.brain.v1" as const;

export type SpecialistStance = "support" | "oppose" | "review" | "abstain";

export interface SpecialistOpinion {
  specialist: AssessmentSpecialist;
  status: "valid" | "review_required" | "unavailable";
  stance: SpecialistStance;
  statement: string;
  facts: Record<string, string | null>;
}

export interface MehyBrainInput {
  tape: MarketTape | null;
  asOfUtc: string;
  context?: Partial<AssessmentContext>;
  feeds?: MehyFeeds;
  requestedLiveExecution?: boolean;
  collaboration?: boolean;
  priorLessons?: ClosedLesson[];
  leverage?: LeverageReading | null;
  correlation?: number | null;
  institutional?: import("./sec-13f.js").InstitutionalReading | null;
  regime?: import("./regime.js").MarketRegime | null;
}

export interface MehyBrainDecision {
  contractVersion: typeof BRAIN_CONTRACT;
  execution: "none";
  paperOnly: true;
  instrumentId: string;
  venue: string;
  asOfUtc: string;
  action: AssessmentAction;
  order: null;
  sizeUsd: "0";
  paperSizeUsd: string;
  chiefProposal: AssessmentAction;
  opinions: SpecialistOpinion[];
  signal: SignalReading;
  riskReasons: string[];
  riskVeto: boolean;
  journalId: string;
  journal: string[];
  journalRecord: MehyJournalRecord;
  paperDecision: MehyPaperDecision;
  feeds: {
    fundamental: string;
    macro: string;
    social: string;
    chain: string;
  };
  costs: CostBreakdown;
  skeptic: SkepticReading;
  riskBrake: string;
  microprice: string | null;
  debate: DebateResult;
  lenses: InvestorLens[];
  indicators: IndicatorReading;
  positionStopPrice: string | null;
  exitBlockedReason: string | null;
  peerReviews: FinancePeerReview[];
  revisions: SpecialistRevision[];
  dissent: string[];
  activeLessons: ActiveLesson[];
  leverage: LeverageReading | null;
  portfolioRisk: ReturnType<typeof readPortfolioRisk> | null;
  institutional: import("./sec-13f.js").InstitutionalReading | null;
  regime: import("./regime.js").MarketRegime;
}

function visibleEvents(tape: MarketTape | null, asOfUtc: string) {
  if (!tape) return [];
  return tapeWindowBefore(tape, asOfUtc).events;
}

function tradesOf(tape: MarketTape | null, asOfUtc: string): TapeTrade[] {
  return visibleEvents(tape, asOfUtc).filter((event): event is TapeTrade => event.kind === "trade");
}

function quotesOf(tape: MarketTape | null, asOfUtc: string): TapeQuote[] {
  return visibleEvents(tape, asOfUtc).filter((event): event is TapeQuote => event.kind === "quote");
}

function tradeReturns(trades: TapeTrade[]): number[] {
  const returns: number[] = [];
  for (let index = 1; index < trades.length; index += 1) {
    const previous = Number(trades[index - 1].price);
    const current = Number(trades[index].price);
    if (previous > 0 && Number.isFinite(current)) returns.push(current / previous - 1);
  }
  return returns;
}

function realizedVolatility(returns: number[]): string | null {
  if (returns.length < 2) return null;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1);
  const std = Math.sqrt(variance);
  return Number.isFinite(std) ? std.toFixed(8) : null;
}

function medianSize(trades: TapeTrade[]): string | null {
  if (!trades.length) return null;
  const sizes = trades.map(trade => trade.size).sort(compareDecimal);
  return sizes[Math.floor(sizes.length / 2)] ?? null;
}

function tradeNotional(trades: TapeTrade[]): string {
  return trades.reduce((sum, trade) => addDecimal(sum, multiplyDecimal(trade.price, trade.size, 8), 8), "0");
}

function imbalance(trades: TapeTrade[]): string | null {
  let buy = "0";
  let sell = "0";
  for (const trade of trades) {
    const notional = multiplyDecimal(trade.price, trade.size, 8);
    if (trade.side === "buy") buy = addDecimal(buy, notional, 8);
    if (trade.side === "sell") sell = addDecimal(sell, notional, 8);
  }
  const total = addDecimal(buy, sell, 8);
  if (compareDecimal(total, "0") <= 0) return null;
  return divideDecimal(subtractDecimal(buy, sell, 8), total, 8);
}

function bookImbalance(quote: TapeQuote): string | null {
  const bid = quote.bids.reduce((sum, level) => addDecimal(sum, multiplyDecimal(level.price, level.size, 8), 8), "0");
  const ask = quote.asks.reduce((sum, level) => addDecimal(sum, multiplyDecimal(level.price, level.size, 8), 8), "0");
  const larger = compareDecimal(bid, ask) >= 0 ? bid : ask;
  const smaller = compareDecimal(bid, ask) >= 0 ? ask : bid;
  if (compareDecimal(larger, "0") <= 0) return null;
  return divideDecimal(smaller, larger, 8);
}

function opinion(
  specialist: AssessmentSpecialist,
  status: SpecialistOpinion["status"],
  stance: SpecialistStance,
  statement: string,
  facts: Record<string, string | null> = {}
): SpecialistOpinion {
  return { specialist, status, stance, statement, facts };
}

export function runMehyBrain(input: MehyBrainInput): MehyBrainDecision {
  const context: AssessmentContext = { ...DEFAULT_ASSESSMENT_CONTEXT, ...input.context };
  const feeds = input.feeds ?? DEFAULT_MEHY_FEEDS;
  const tape = input.tape;
  const asOfUtc = input.asOfUtc;
  const visible = visibleEvents(tape, asOfUtc);
  const snapshot = tape && visible.length ? snapshotTape({ ...tape, events: visible }, asOfUtc) : null;
  const quote = lastQuote(visible);
  const quotes = quotesOf(tape, asOfUtc);
  const trades = tradesOf(tape, asOfUtc);
  const signal = readMomentum(visible, context.momentumLookbackTrades);
  const microprice = quote ? quoteMicroprice(quote) : null;
  const returns = tradeReturns(trades);
  const opinions: SpecialistOpinion[] = [];

  const scoutOk = Boolean(snapshot?.hasTimestamps && snapshot.hasDepth && quote);
  opinions.push(opinion(
    "SCOUT",
    scoutOk ? "valid" : "review_required",
    scoutOk ? "support" : "oppose",
    scoutOk
      ? `SCOUT vede ${snapshot?.eventCount} eventi, spread ${snapshot?.spread}, profondità ${snapshot?.executableDepthUsd} USD su ${tape?.venue}.`
      : "SCOUT non ha un nastro con timestamp e profondità. Nessuna quota è stata inventata.",
    {
      eventCount: snapshot ? String(snapshot.eventCount) : null,
      spread: snapshot?.spread ?? null,
      executableDepthUsd: snapshot?.executableDepthUsd ?? null
    }
  ));

  const tradedNotional = tradeNotional(trades);
  const fundamentalFeed = feeds.fundamental.read(tape?.instrumentId ?? "none", asOfUtc);
  const liquidityOk = Boolean(snapshot?.executableDepthUsd && compareDecimal(snapshot.executableDepthUsd, context.minExecutableDepthUsd) >= 0);
  opinions.push(opinion(
    "FUNDAMENTAL",
    liquidityOk ? "valid" : "review_required",
    liquidityOk ? "support" : "oppose",
    fundamentalFeed
      ? `FUNDAMENTAL legge ${fundamentalFeed.source} (${fundamentalFeed.sourceUrl}) al ${fundamentalFeed.observedAtUtc}: ricavi ${fundamentalFeed.revenueUsd ?? "n/d"}, utili ${fundamentalFeed.earningsUsd ?? "n/d"}, form ${fundamentalFeed.latestForm ?? "n/d"}. Liquidità del nastro ${snapshot?.executableDepthUsd ?? "assente"} USD.`
      : `FUNDAMENTAL non ha filing utilizzabile. Dal nastro: volume scambiato ${tradedNotional} USD, profondità ${snapshot?.executableDepthUsd ?? "assente"} USD. Feed: ${feeds.fundamental.reason}`,
    {
      tradedNotionalUsd: tradedNotional,
      executableDepthUsd: snapshot?.executableDepthUsd ?? null,
      filings: fundamentalFeed ? fundamentalFeed.source : null,
      revenueUsd: fundamentalFeed?.revenueUsd ?? null,
      earningsUsd: fundamentalFeed?.earningsUsd ?? null,
      observedAtUtc: fundamentalFeed?.observedAtUtc ?? null,
      institutional: input.institutional?.status === "ready" ? input.institutional.reason : "non disponibile",
      institutionalLag: input.institutional?.lagLabel ?? "segnale lento: il 13F arriva fino a 45 giorni dopo la fine del trimestre"
    }
  ));
  opinions[opinions.length - 1].statement = `${opinions[opinions.length - 1].statement} 13F: ${input.institutional?.status === "ready" ? `${input.institutional.reason} ${input.institutional.lagLabel}.` : "non disponibile."}`;

  const macroFeed = feeds.macro.read(asOfUtc);
  opinions.push(opinion(
    "MACRO",
    macroFeed ? "valid" : "unavailable",
    macroFeed ? "review" : "abstain",
    macroFeed
      ? `MACRO legge ${macroFeed.source} al ${macroFeed.observedAtUtc}: BCE ${macroFeed.ecbDepositRate ?? "n/d"}, T-bill ${macroFeed.treasuryBillRate ?? "n/d"}, USD/EUR ${macroFeed.usdPerEur ?? "n/d"}, CPI ${macroFeed.cpiIndex ?? "n/d"}.`
      : `MACRO si astiene: ${feeds.macro.reason} La volatilità del nastro non è un dato macro.`,
    {
      policyRate: macroFeed?.policyRate ?? null,
      nextEvent: macroFeed?.nextEvent ?? null,
      treasuryBillRate: macroFeed?.treasuryBillRate ?? null,
      ecbDepositRate: macroFeed?.ecbDepositRate ?? null,
      cpiIndex: macroFeed?.cpiIndex ?? null,
      observedAtUtc: macroFeed?.observedAtUtc ?? null
    }
  ));

  const socialFeed = feeds.social.read(tape?.instrumentId ?? "none", asOfUtc);
  opinions.push(opinion(
    "SHILL",
    socialFeed ? "valid" : "unavailable",
    socialFeed?.campaignSuspected ? "oppose" : socialFeed ? "review" : "abstain",
    socialFeed
      ? `SHILL legge ${socialFeed.source} al ${socialFeed.observedAtUtc}: ${socialFeed.postCount ?? 0} articoli, tono ${socialFeed.tone ?? "n/d"}, campagna ${socialFeed.campaignSuspected === null ? "non misurata" : socialFeed.campaignSuspected ? "sospetta" : "non segnalata"}.`
      : `SHILL si astiene: ${feeds.social.reason}. I print non dimostrano una campagna.`,
    {
      postCount: socialFeed?.postCount === null || socialFeed?.postCount === undefined ? null : String(socialFeed.postCount),
      observedAtUtc: socialFeed?.observedAtUtc ?? null,
      sourceUrl: socialFeed?.sourceUrl ?? null
    }
  ));

  const median = medianSize(trades);
  const lastTrade = trades.at(-1) ?? null;
  const largePrint = Boolean(median && lastTrade && compareDecimal(lastTrade.size, multiplyDecimal(median, "5", 8)) > 0);
  opinions.push(opinion(
    "WHALE",
    trades.length ? "valid" : "unavailable",
    largePrint ? "review" : trades.length ? "support" : "abstain",
    largePrint
      ? `WHALE vede un print ${lastTrade?.size} sopra 5 volte la mediana ${median}. Non è un'identità di wallet.`
      : trades.length
        ? `WHALE misura ${trades.length} print, mediana ${median}. Nessuna identità di wallet è inferita.`
        : "WHALE non ha print. Nessuna posizione non osservata è inferita.",
    { medianSize: median, lastSize: lastTrade?.size ?? null, largePrint: largePrint ? "yes" : "no", holderShareChange: holderShareChange(tape?.instrumentId ?? "none", asOfUtc) }
  ));

  const chain = feeds.chain.read(tape?.instrumentId ?? "none", asOfUtc);
  const helius = readHeliusIntegrity(tape?.instrumentId ?? "none");
  const imbalanceBook = quote ? bookImbalance(quote) : null;
  const thinBook = Boolean(imbalanceBook && compareDecimal(imbalanceBook, "0.15") < 0);
  const memeSafety = evaluateMemecoinSafety({
    universe: context.universe,
    lpLocked: chain?.lpLocked ?? helius.lpLocked,
    mintAuthorityRevoked: chain?.mintAuthorityRevoked ?? helius.mintAuthorityRevoked,
    freezeAuthorityRevoked: chain?.freezeAuthorityRevoked ?? null,
    top10HolderShare: chain?.top10HolderShare ?? helius.top10HolderShare,
    trades,
    asOfUtc
  });
  const memeBlocked = context.universe === "meme_high_risk" && (!chain || memeSafety.reject);
  opinions.push(opinion(
    "RUG",
    memeBlocked || thinBook ? "review_required" : quote ? "valid" : "unavailable",
    memeBlocked || thinBook ? "oppose" : quote ? "support" : "abstain",
    memeBlocked
      ? `RUG blocca l'universo meme: ${feeds.chain.reason}`
      : thinBook
        ? `RUG vede un book sbilanciato: rapporto lato corto/lungo ${imbalanceBook}.`
        : quote
          ? `RUG misura il book: rapporto ${imbalanceBook ?? "n/d"}, spread ${quoteSpread(quote)}. ${chain ? `Chain ${chain.source} al ${chain.observedAtUtc}, TVL ${chain.tvlUsd ?? "n/d"}. LP lock, mint, holder e volume restano ${chain.lpLocked === null || chain.mintAuthorityRevoked === null || chain.top10HolderShare === null ? "sconosciuti" : "letti"}.` : feeds.chain.reason} ${HELIUS_CHAIN_ADAPTER.reason}`
          : "RUG non ha un book da misurare.",
    {
      bookImbalance: imbalanceBook,
      lpLocked: chain?.lpLocked === null || chain?.lpLocked === undefined ? null : String(chain.lpLocked),
      mintAuthorityRevoked: (chain?.mintAuthorityRevoked ?? helius.mintAuthorityRevoked) === null ? null : String(chain?.mintAuthorityRevoked ?? helius.mintAuthorityRevoked),
      top10HolderShare: chain?.top10HolderShare ?? helius.top10HolderShare,
      volumeRatio: memeSafety.volumeRatio,
      tvlUsd: chain?.tvlUsd ?? null,
      observedAtUtc: chain?.observedAtUtc ?? null,
      memeBlocked: memeBlocked ? "yes" : "no"
    }
  ));

  const indicators = readIndicators(trades, quotes);
  const lenses = readInvestorLenses({
    fundamental: fundamentalFeed,
    indicators,
    socialPosts: socialFeed?.postCount ?? null
  });
  const debate = runDebate({
    scoutOk,
    liquidityOk,
    momentum: signal.momentum,
    rsi: indicators.rsi,
    rugOppose: memeBlocked || thinBook,
    memeBlocked,
    macdHistogram: indicators.macdHistogram
  });
  if (tape) runParameterSweep(tape, asOfUtc);

  let chiefProposal: AssessmentAction = "NO_TRADE";
  if (scoutOk && !memeBlocked && liquidityOk && debate.winner !== "BEAR") chiefProposal = "HOLD";
  opinions.push(opinion(
    "CHIEF",
    "valid",
    chiefProposal === "NO_TRADE" ? "oppose" : "review",
    `CHIEF pesa il dibattito ${debate.summary} BULL: ${debate.bull.argument}. BEAR: ${debate.bear.argument}. Propone ${chiefProposal}. Non può scavalcare RISK.`,
    { proposal: chiefProposal, debate: debate.winner, bull: String(debate.bull.score), bear: String(debate.bear.score) }
  ));

  const flow = imbalance(trades);
  const signalSupportsLong = Boolean(signal.momentum && compareDecimal(signal.momentum, context.momentumEntry) >= 0);
  const signalSupportsExit = Boolean(signal.momentum && compareDecimal(signal.momentum, context.momentumExit) <= 0);
  opinions.push(opinion(
    "SIGNAL",
    signal.momentum === null ? "review_required" : "valid",
    signal.momentum === null ? "review" : signalSupportsLong ? "support" : "review",
    signal.momentum === null
      ? `SIGNAL ${"signal.momentum.v4"} richiede ${context.momentumLookbackTrades} trade con timestamp.`
      : `SIGNAL momentum ${signal.momentum}, RSI ${indicators.rsi ?? "n/d"}, MACD ${indicators.macdHistogram ?? "n/d"}, SMA ${indicators.sma ?? "n/d"}, VWAP ${indicators.vwap ?? "n/d"}, microprice ${microprice ?? "n/d"}.`,
    { momentum: signal.momentum, imbalance: flow, microprice, rsi: indicators.rsi, macd: indicators.macdHistogram, atr: indicators.atr, vwap: indicators.vwap }
  ));

  let paperSizeUsd = "0";
  if (snapshot?.executableDepthUsd) {
    const depthCap = multiplyDecimal(snapshot.executableDepthUsd, context.maxDepthShare, 8);
    paperSizeUsd = compareDecimal(context.paperNotionalUsd, depthCap) <= 0 ? context.paperNotionalUsd : depthCap;
  }
  const sized = compareDecimal(paperSizeUsd, "0") > 0 ? paperSizeUsd : context.paperNotionalUsd;
  const buyFill = quote ? walkBook(quote, "buy", sized) : null;
  const sellFill = quote ? walkBook(quote, "sell", sized) : null;
  const quoteAge = quote ? Date.parse(asOfUtc) - Date.parse(quote.timestampUtc) : null;
  const sniperReady = Boolean(
    quote &&
    buyFill?.complete &&
    sellFill?.complete &&
    compareDecimal(quoteSpread(quote), context.maxSpread) <= 0 &&
    quoteAge !== null &&
    quoteAge <= context.maxQuoteAgeMs
  );
  opinions.push(opinion(
    "SNIPER",
    sniperReady ? "valid" : "review_required",
    sniperReady ? "support" : "oppose",
    sniperReady
      ? `SNIPER: book paper pronto per ${sized} USD, microprice ${microprice ?? "n/d"}. Nessun ordine.`
      : "SNIPER: book paper non pronto. Nessun ordine.",
    { ready: sniperReady ? "yes" : "no", paperSizeUsd: sized, microprice }
  ));

  const previousQuote = quotes.length >= 2 ? quotes[quotes.length - 2] : null;
  const spreadWidened = Boolean(
    quote && previousQuote && compareDecimal(quoteSpread(quote), multiplyDecimal(quoteSpread(previousQuote), "2", 8)) > 0
  );
  const mark = quote?.bid ?? null;
  const stopPrice = context.paperStopPrice
    ?? (context.paperEntryPrice ? positionStopPrice(context.paperEntryPrice, indicators.atr) : null);
  const peakPrice = context.paperPeakPrice ?? null;
  const hardStopHit = Boolean(context.inPaperPosition && mark && stopPrice && compareDecimal(mark, stopPrice) <= 0);
  const trailPrice = context.paperPeakPrice ? multiplyDecimal(context.paperPeakPrice, "0.95", 8) : null;
  const trailHit = Boolean(
    context.inPaperPosition &&
    mark &&
    context.paperEntryPrice &&
    peakPrice &&
    context.paperEntryPrice &&
    compareDecimal(peakPrice, context.paperEntryPrice) > 0 &&
    trailPrice &&
    compareDecimal(mark, trailPrice) <= 0
  );
  const brakeExit = context.inPaperPosition && drawdownBrake(context.paperDrawdown ?? "0") === "0";
  const exitNow = context.inPaperPosition && (signalSupportsExit || spreadWidened || !sniperReady || hardStopHit || trailHit || brakeExit);
  opinions.push(opinion(
    "EXIT",
    "valid",
    exitNow ? "oppose" : context.inPaperPosition ? "support" : "abstain",
    exitNow
      ? "EXIT propone un'uscita paper: momentum, spread o book non pronto. Nessun ordine di chiusura."
      : context.inPaperPosition
        ? "EXIT tiene la posizione paper. Realizzato e non realizzato restano separati."
        : "EXIT: nessuna posizione paper.",
    { exitNow: exitNow ? "yes" : "no", spreadWidened: spreadWidened ? "yes" : "no", hardStopHit: hardStopHit ? "yes" : "no", trailHit: trailHit ? "yes" : "no" }
  ));

  const observedVolume = tradeNotional(trades);
  const costs = buildCostBreakdown({
    spreadRate: quote ? quoteSpread(quote) : null,
    observedSlippage: buyFill?.slippage ?? null,
    dailyVolatility: realizedVolatility(returns),
    sizeUsd: sized,
    dailyVolumeUsd: compareDecimal(observedVolume, "0") > 0 ? observedVolume : null
  });
  if (trialCount() === 0) recordTrial("signal.momentum.v4", "pipeline mehy.brain.v1", asOfUtc);
  const skeptic = evaluateSkeptic({
    returns,
    maxDrawdown: context.paperDrawdown ?? "0",
    asOfUtc,
    idea: "signal.momentum.v4"
  });
  opinions.push(opinion(
    "SKEPTIC",
    skeptic.verdict === "non disponibile" ? "unavailable" : "valid",
    skeptic.promote ? "review" : "oppose",
    skeptic.reason,
    {
      tStat: skeptic.tStat,
      luckBar: skeptic.luckBar,
      trials: String(skeptic.trials),
      verdict: skeptic.verdict
    }
  ));

  const collaboration = input.collaboration !== false;
  const sealed = opinions.map(item => ({ ...item, facts: { ...item.facts } }));
  const peerReviews = collaboration ? reviewSealedAssessments(sealed) : [];
  const lessons = collaboration
    ? activeLessons(input.priorLessons ?? [], tape?.instrumentId ?? "none", asOfUtc)
    : [];
  const revised = collaboration ? reviseAfterReview(sealed, peerReviews, lessons) : { opinions: sealed, revisions: [] };
  opinions.length = 0;
  opinions.push(...revised.opinions);
  const revisedSignal = opinions.find(item => item.specialist === "SIGNAL");
  const revisedSniper = opinions.find(item => item.specialist === "SNIPER");
  const signalAllowsLong = signalSupportsLong && revisedSignal?.stance === "support";
  const sniperAllowsLong = sniperReady && revisedSniper?.stance === "support";
  if (collaboration) {
    const revisedScout = opinions.find(item => item.specialist === "SCOUT");
    const revisedRug = opinions.find(item => item.specialist === "RUG");
    const chief = opinions.find(item => item.specialist === "CHIEF");
    chiefProposal = revisedScout?.stance === "support" && revisedRug?.stance !== "oppose" && liquidityOk && debate.winner !== "BEAR"
      ? "HOLD"
      : "NO_TRADE";
    if (chief) {
      chief.statement = `${chief.statement} Dopo la peer review CHIEF propone ${chiefProposal}.`;
      chief.facts = { ...chief.facts, proposal: chiefProposal };
    }
  }

  const regime: MarketRegime = input.regime ?? observeRegime(tape?.instrumentId ?? "none", dailyClosesFromTrades(trades, asOfUtc));

  const portfolio = readPortfolioRisk({
    instrumentId: tape?.instrumentId ?? "none",
    proposedRiskFraction: 0.005 * Number(drawdownBrake(context.paperDrawdown ?? "0")),
    correlation: input.correlation ?? null
  });

  const risk = evaluateRisk({
    tapePresent: Boolean(tape),
    windowEmpty: Boolean(tape && visible.length === 0),
    hasTimestamps: snapshot?.hasTimestamps ?? false,
    hasDepth: snapshot?.hasDepth ?? false,
    quotePresent: Boolean(quote),
    tradePresent: trades.length > 0,
    spread: quote ? quoteSpread(quote) : null,
    maxSpread: context.maxSpread,
    quoteAgeMs: quoteAge,
    maxQuoteAgeMs: context.maxQuoteAgeMs,
    executableDepthUsd: snapshot?.executableDepthUsd ?? null,
    minExecutableDepthUsd: context.minExecutableDepthUsd,
    paperNotionalUsd: context.paperNotionalUsd,
    maxDepthShare: context.maxDepthShare,
    minPaperNotionalUsd: context.minPaperNotionalUsd,
    buyFillComplete: buyFill ? buyFill.complete : null,
    sellFillComplete: sellFill ? sellFill.complete : null,
    universe: context.universe,
    momentumComplete: signal.momentum !== null,
    sniperReady: scoutOk ? sniperReady : null,
    rugOppose: opinions.find(item => item.specialist === "RUG")?.stance === "oppose" || sealed.find(item => item.specialist === "RUG")?.stance === "oppose",
    shillCampaign: Boolean(socialFeed?.campaignSuspected),
    currencyUsd: tape?.currency === "USD" || !tape,
    qualityComplete: tape ? tape.quality === "complete" : false,
    lpLocked: chain?.lpLocked ?? null,
    devSupplyShare: chain?.devSupplyShare ?? null,
    topHolderCluster: chain?.topHolderCluster ?? null,
    socialPosts: socialFeed?.postCount ?? null,
    requestedLiveExecution: Boolean(input.requestedLiveExecution),
    accountUsd: context.paperAccountUsd ?? "500.00",
    drawdown: context.paperDrawdown ?? "0",
    entryPrice: quote?.ask ?? lastTrade?.price ?? null,
    stopPrice: context.paperStopPrice ?? null,
    atr: indicators.atr,
    costRate: costs.totalRate,
    costsComplete: costs.complete,
    memeSafetyReasons: memeSafety.reasons,
    fundingAvailable: input.leverage ? input.leverage.status === "ready" : undefined,
    fundingCrowdedLongs: Boolean(input.leverage?.crowdedLongs) && !context.inPaperPosition,
    fundingCrowdedShorts: Boolean(input.leverage?.crowdedShorts),
    portfolioBlocked: portfolio.blocked && !context.inPaperPosition,
    regimeBlocked: regimeBlocksEntry(regime, tape?.instrumentId ?? "none") && !context.inPaperPosition
  });
  const riskReasons = risk.reasons;
  const riskVeto = risk.veto;
  paperSizeUsd = risk.paperSizeUsd;
  opinions.push(opinion(
    "RISK",
    "valid",
    riskVeto ? "oppose" : "support",
    `RISK ${riskVeto ? "veta" : "lascia passare solo un candidato paper"}: ${riskReasons.join(", ")}. Size paper ${riskVeto ? "0" : paperSizeUsd} USD.`,
    { veto: riskVeto ? "yes" : "no", paperSizeUsd: riskVeto ? "0" : paperSizeUsd }
  ));

  const quoteFresh = Boolean(quote && quoteAge !== null && quoteAge <= context.maxQuoteAgeMs && quoteAge >= 0);
  const sellLiquid = Boolean(sellFill?.complete);
  let exitBlockedReason: string | null = null;
  if (context.inPaperPosition && exitNow) {
    if (!quote || !mark) exitBlockedReason = "USCITA_PREZZO_ASSENTE";
    else if (!quoteFresh) exitBlockedReason = "USCITA_PREZZO_STANTIO";
    else if (!sellLiquid) exitBlockedReason = "USCITA_LIQUIDITA_INSUFFICIENTE";
  }

  let action: AssessmentAction = "NO_TRADE";
  if (context.inPaperPosition && exitNow && !exitBlockedReason) action = "PAPER_EXIT_CANDIDATE";
  else if (context.inPaperPosition) action = "HOLD";
  else if (!riskVeto && chiefProposal !== "NO_TRADE" && signalAllowsLong && sniperAllowsLong) action = "PAPER_LONG_CANDIDATE";
  else if (!riskVeto) action = "HOLD";

  const journal = [
    `asOf ${asOfUtc}`,
    `DIBATTITO ${debate.summary}`,
    `CHIEF ${chiefProposal}`,
    `SIGNAL ${signal.momentum ?? "unavailable"}`,
    `SNIPER ${sniperReady ? "ready" : "not_ready"}`,
    `EXIT ${exitNow ? "paper_exit" : "hold_or_flat"}`,
    `RISK ${riskVeto ? "veto" : "clear"} ${riskReasons.join(",")}`,
    `SKEPTIC ${skeptic.verdict} t ${skeptic.tStat ?? "n/d"} bar ${skeptic.luckBar}`,
    `COSTI ${costs.totalRate ?? "incompleti"}`,
    `FRENO ${risk.brakeMultiplier}`,
    `FUNDING ${input.leverage?.status === "ready" ? input.leverage.reason : "non disponibile"}`,
    `PORTAFOGLIO rischio ${portfolio.openRisk} tetto ${portfolio.totalCap} correlazione ${portfolio.correlation ?? "non disponibile"}`,
    `STOP ${stopPrice ?? (quote?.ask ? positionStopPrice(quote.ask, indicators.atr) : "non disponibile")}`,
    exitBlockedReason ? `USCITA_BLOCCATA ${exitBlockedReason}` : "USCITA libera o non richiesta",
    `action ${action}`,
    collaboration
      ? `PEER ${peerReviews.length} review, revisioni ${revised.revisions.map(item => item.specialist).join(",") || "nessuna"}`
      : "PEER non disponibile",
    lessons.length ? `LEZIONI ${lessons.map(item => `${item.domain} x${item.count}`).join(", ")}` : "LEZIONI nessuna attiva",
    "execution none"
  ];
  const dissent = visibleDissent(opinions, action);
  if (dissent.length) journal.push(`DISSENSO ${dissent.join(" | ")}`);
  const journalId = `journal.${tape?.instrumentId ?? "none"}.${asOfUtc}.${action}`;
  const journalRecord = createJournalRecord({
    id: journalId,
    asOfUtc,
    source: "brain",
    instrumentId: tape?.instrumentId ?? "none",
    action,
    lines: journal
  });
  opinions.push(opinion(
    "JOURNAL",
    "valid",
    "support",
    journal.join(" | "),
    { action, journalId }
  ));

  const ordered = MEHY_SPECIALISTS.map(specialist => {
    const item = opinions.find(entry => entry.specialist === specialist);
    if (!item) throw new Error(`Missing specialist opinion: ${specialist}`);
    return item;
  });

  const decision: MehyBrainDecision = {
    contractVersion: BRAIN_CONTRACT,
    execution: "none",
    paperOnly: true,
    instrumentId: tape?.instrumentId ?? "none",
    venue: tape?.venue ?? "none",
    asOfUtc,
    action,
    order: null,
    sizeUsd: "0",
    paperSizeUsd: riskVeto ? "0" : paperSizeUsd,
    chiefProposal,
    opinions: ordered,
    signal,
    riskReasons,
    riskVeto,
    journalId,
    journal,
    journalRecord,
    paperDecision: {
      contractVersion: "mehy.paper.decision.v1",
      authority: "meta",
      mode: "paper",
      live: false,
      execution: "none",
      decisionId: `paper.${journalId}`,
      action,
      ledgerOrder: null,
      liveOrder: null
    },
    feeds: {
      fundamental: feeds.fundamental.status,
      macro: feeds.macro.status,
      social: feeds.social.status,
      chain: feeds.chain.status
    },
    costs,
    skeptic,
    riskBrake: risk.brakeMultiplier,
    microprice,
    debate,
    lenses,
    indicators,
    positionStopPrice: stopPrice ?? (quote?.ask ? positionStopPrice(quote.ask, indicators.atr) : null),
    exitBlockedReason,
    peerReviews,
    revisions: revised.revisions,
    dissent,
    activeLessons: lessons,
    leverage: input.leverage ?? null,
    portfolioRisk: portfolio,
    institutional: input.institutional ?? null,
    regime
  };
  decision.paperDecision = buildPaperDecision(decision, tape);
  return decision;
}
