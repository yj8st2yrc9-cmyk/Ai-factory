import {
  DEFAULT_ASSESSMENT_CONTEXT,
  readMomentum,
  type AssessmentAction,
  type AssessmentContext,
  type AssessmentSpecialist,
  type SignalReading
} from "./assessment.js";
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
  tapeWindow,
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
}

function tradesOf(tape: MarketTape | null, asOfUtc: string): TapeTrade[] {
  if (!tape) return [];
  return tapeWindow(tape, asOfUtc).events.filter((event): event is TapeTrade => event.kind === "trade");
}

function quotesOf(tape: MarketTape | null, asOfUtc: string): TapeQuote[] {
  if (!tape) return [];
  return tapeWindow(tape, asOfUtc).events.filter((event): event is TapeQuote => event.kind === "quote");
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
  const snapshot = tape ? snapshotTape(tape, asOfUtc) : null;
  const quote = tape ? lastQuote(tapeWindow(tape, asOfUtc).events) : null;
  const quotes = quotesOf(tape, asOfUtc);
  const trades = tradesOf(tape, asOfUtc);
  const signal = readMomentum(tape ? tapeWindow(tape, asOfUtc).events : [], context.momentumLookbackTrades);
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
      ? `FUNDAMENTAL ha un filing ${fundamentalFeed.source}. Liquidità del nastro ${snapshot?.executableDepthUsd ?? "assente"} USD.`
      : `FUNDAMENTAL non ha filing. Dal nastro: volume scambiato ${tradedNotional} USD, profondità ${snapshot?.executableDepthUsd ?? "assente"} USD. Feed: ${feeds.fundamental.reason}`,
    {
      tradedNotionalUsd: tradedNotional,
      executableDepthUsd: snapshot?.executableDepthUsd ?? null,
      filings: fundamentalFeed ? fundamentalFeed.source : null
    }
  ));

  const macroFeed = feeds.macro.read(asOfUtc);
  opinions.push(opinion(
    "MACRO",
    macroFeed ? "valid" : "unavailable",
    macroFeed ? "review" : "abstain",
    macroFeed
      ? `MACRO legge ${macroFeed.source}: tasso ${macroFeed.policyRate ?? "n/d"}, prossimo evento ${macroFeed.nextEvent ?? "n/d"}.`
      : `MACRO si astiene: ${feeds.macro.reason} La volatilità del nastro non è un dato macro.`,
    { policyRate: macroFeed?.policyRate ?? null, nextEvent: macroFeed?.nextEvent ?? null }
  ));

  const socialFeed = feeds.social.read(tape?.instrumentId ?? "none", asOfUtc);
  opinions.push(opinion(
    "SHILL",
    socialFeed ? "valid" : "unavailable",
    socialFeed?.campaignSuspected ? "oppose" : socialFeed ? "review" : "abstain",
    socialFeed
      ? `SHILL legge ${socialFeed.source}: ${socialFeed.postCount ?? 0} post, campagna ${socialFeed.campaignSuspected ? "sospetta" : "non segnalata"}.`
      : `SHILL si astiene: ${feeds.social.reason} I print non dimostrano una campagna.`,
    { postCount: socialFeed?.postCount === null || socialFeed?.postCount === undefined ? null : String(socialFeed.postCount) }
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
    { medianSize: median, lastSize: lastTrade?.size ?? null, largePrint: largePrint ? "yes" : "no" }
  ));

  const chain = feeds.chain.read(tape?.instrumentId ?? "none", asOfUtc);
  const imbalanceBook = quote ? bookImbalance(quote) : null;
  const thinBook = Boolean(imbalanceBook && compareDecimal(imbalanceBook, "0.15") < 0);
  const memeBlocked = context.universe === "meme_high_risk" && !chain;
  opinions.push(opinion(
    "RUG",
    memeBlocked || thinBook ? "review_required" : quote ? "valid" : "unavailable",
    memeBlocked || thinBook ? "oppose" : quote ? "support" : "abstain",
    memeBlocked
      ? `RUG blocca l'universo meme: ${feeds.chain.reason}`
      : thinBook
        ? `RUG vede un book sbilanciato: rapporto lato corto/lungo ${imbalanceBook}.`
        : quote
          ? `RUG misura il book: rapporto ${imbalanceBook ?? "n/d"}, spread ${quoteSpread(quote)}. ${chain ? `Chain ${chain.source}.` : feeds.chain.reason}`
          : "RUG non ha un book da misurare.",
    {
      bookImbalance: imbalanceBook,
      lpLocked: chain?.lpLocked === null || chain?.lpLocked === undefined ? null : String(chain.lpLocked),
      memeBlocked: memeBlocked ? "yes" : "no"
    }
  ));

  let chiefProposal: AssessmentAction = "NO_TRADE";
  if (scoutOk && !memeBlocked && liquidityOk) chiefProposal = "HOLD";
  opinions.push(opinion(
    "CHIEF",
    "valid",
    chiefProposal === "NO_TRADE" ? "oppose" : "review",
    `CHIEF propone ${chiefProposal} dopo SCOUT, FUNDAMENTAL, MACRO, SHILL, WHALE e RUG. Non può scavalcare RISK.`,
    { proposal: chiefProposal }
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
      : `SIGNAL momentum ${signal.momentum}, squilibrio buy/sell ${flow ?? "n/d"}, da ${signal.firstTradeUtc} a ${signal.lastTradeUtc}.`,
    { momentum: signal.momentum, imbalance: flow }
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
      ? `SNIPER: book paper pronto per ${sized} USD. Nessun ordine.`
      : "SNIPER: book paper non pronto. Nessun ordine.",
    { ready: sniperReady ? "yes" : "no", paperSizeUsd: sized }
  ));

  const previousQuote = quotes.length >= 2 ? quotes[quotes.length - 2] : null;
  const spreadWidened = Boolean(
    quote && previousQuote && compareDecimal(quoteSpread(quote), multiplyDecimal(quoteSpread(previousQuote), "2", 8)) > 0
  );
  const exitNow = context.inPaperPosition && (signalSupportsExit || spreadWidened || !sniperReady);
  opinions.push(opinion(
    "EXIT",
    "valid",
    exitNow ? "oppose" : context.inPaperPosition ? "support" : "abstain",
    exitNow
      ? "EXIT propone un'uscita paper: momentum, spread o book non pronto. Nessun ordine di chiusura."
      : context.inPaperPosition
        ? "EXIT tiene la posizione paper. Realizzato e non realizzato restano separati."
        : "EXIT: nessuna posizione paper.",
    { exitNow: exitNow ? "yes" : "no", spreadWidened: spreadWidened ? "yes" : "no" }
  ));

  const riskReasons: string[] = [];
  if (!tape) riskReasons.push("TAPE_ABSENT");
  if (tape && tapeWindow(tape, asOfUtc).events.length === 0) riskReasons.push("FINESTRA_VUOTA");
  if (snapshot && !snapshot.hasTimestamps) riskReasons.push("TIMESTAMP_ASSENTE");
  if (snapshot && !snapshot.hasDepth) riskReasons.push("PROFONDITA_ASSENTE");
  if (!quote) riskReasons.push("QUOTE_ASSENTE");
  if (!trades.length) riskReasons.push("TRADE_ASSENTE");
  if (quote && compareDecimal(quoteSpread(quote), context.maxSpread) > 0) riskReasons.push("SPREAD_OLTRE_SOGLIA");
  if (quoteAge !== null && quoteAge > context.maxQuoteAgeMs) riskReasons.push("QUOTE_STALE");
  if (paperSizeUsd !== "0" && compareDecimal(context.paperNotionalUsd, paperSizeUsd) > 0) {
    riskReasons.push("SIZE_RIDOTTA_DA_PROFONDITA");
  }
  if (paperSizeUsd !== "0" && compareDecimal(paperSizeUsd, context.minPaperNotionalUsd) < 0) {
    riskReasons.push("SIZE_SOTTO_MINIMO");
  }
  if (buyFill && sellFill && (!buyFill.complete || !sellFill.complete)) riskReasons.push("PROFONDITA_INSUFFICIENTE");
  if (snapshot?.executableDepthUsd && compareDecimal(snapshot.executableDepthUsd, context.minExecutableDepthUsd) < 0) {
    riskReasons.push("PROFONDITA_SOTTO_MINIMO");
  }
  if (context.universe === "meme_high_risk") riskReasons.push("MEME_NON_OPERABILE");
  if (signal.momentum === null) riskReasons.push("MOMENTUM_INCOMPLETO");
  if (!sniperReady && scoutOk) riskReasons.push("SNIPER_BOOK_NON_PRONTO");
  if (opinions.find(item => item.specialist === "RUG")?.stance === "oppose" && !riskReasons.includes("MEME_NON_OPERABILE")) {
    riskReasons.push("RUG_BOOK_DEBOLE");
  }
  if (socialFeed?.campaignSuspected) riskReasons.push("SHILL_CAMPAGNA");
  riskReasons.push("NO_LIVE_ORDERS");

  const blocking = riskReasons.filter(reason =>
    reason !== "NO_LIVE_ORDERS" && reason !== "SIZE_RIDOTTA_DA_PROFONDITA"
  );
  const riskVeto = blocking.length > 0;
  opinions.push(opinion(
    "RISK",
    "valid",
    riskVeto ? "oppose" : "support",
    `RISK ${riskVeto ? "veta" : "lascia passare solo un candidato paper"}: ${riskReasons.join(", ")}. Size paper ${riskVeto ? "0" : paperSizeUsd} USD.`,
    { veto: riskVeto ? "yes" : "no", paperSizeUsd: riskVeto ? "0" : paperSizeUsd }
  ));

  let action: AssessmentAction = "NO_TRADE";
  if (!riskVeto && context.inPaperPosition && exitNow) action = "PAPER_EXIT_CANDIDATE";
  else if (!riskVeto && context.inPaperPosition) action = "HOLD";
  else if (!riskVeto && chiefProposal !== "NO_TRADE" && signalSupportsLong && sniperReady) action = "PAPER_LONG_CANDIDATE";
  else if (!riskVeto) action = "HOLD";

  const journal = [
    `asOf ${asOfUtc}`,
    `CHIEF ${chiefProposal}`,
    `SIGNAL ${signal.momentum ?? "unavailable"}`,
    `SNIPER ${sniperReady ? "ready" : "not_ready"}`,
    `EXIT ${exitNow ? "paper_exit" : "hold_or_flat"}`,
    `RISK ${riskVeto ? "veto" : "clear"} ${riskReasons.join(",")}`,
    `action ${action}`,
    "execution none"
  ];
  opinions.push(opinion(
    "JOURNAL",
    "valid",
    "support",
    journal.join(" | "),
    { action, journalId: `journal.${tape?.instrumentId ?? "none"}.${asOfUtc}.${action}` }
  ));

  return {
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
    opinions,
    signal,
    riskReasons,
    riskVeto,
    journalId: `journal.${tape?.instrumentId ?? "none"}.${asOfUtc}.${action}`,
    journal
  };
}
