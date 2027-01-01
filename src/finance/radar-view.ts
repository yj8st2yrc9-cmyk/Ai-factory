import { isFeedStale } from "./feeds.js";
import type { RadarTabReport } from "./radar-report.js";

export interface RadarSpecialistView {
  name: string;
  pill: "favorevole" | "contrario" | "neutrale" | "non disponibile";
  summary: string;
  details: string;
}

export interface RadarFeedCard {
  title: string;
  mark: string;
  value: string;
  source: string;
  observedAtUtc: string;
  freshness: "fresco" | "stantio" | "non disponibile";
}

export interface RadarBookLevelView {
  price: string;
  size: string;
  width: number;
}

export interface RadarScreenModel {
  banner: string;
  feedLabel: string;
  instrumentId: string;
  instruments: string[];
  venue: string;
  asOfUtc: string;
  sourceLabel: string;
  dataTimestamp: string;
  freshness: "fresco" | "stantio" | "sconosciuto" | "non disponibile";
  decision: string;
  decisionTone: "hold" | "buy" | "sell" | "flat";
  chiefLine: string;
  riskLine: string;
  sizeLine: string;
  agreementLine: string;
  price: string;
  spread: string;
  depth: string;
  momentum: string;
  hitRate: string;
  drawdown: string;
  slippage: string;
  skepticLine: string;
  brakeLine: string;
  costLine: string;
  debateLine: string;
  indicatorLine: string;
  tearSheetLine: string;
  lensLine: string;
  peerLine: string;
  lessonLine: string;
  leverageLine: string;
  portfolioLine: string;
  institutionalLine: string;
  regimeLine: string;
  sparkline: string;
  bids: RadarBookLevelView[];
  asks: RadarBookLevelView[];
  specialists: RadarSpecialistView[];
  feeds: RadarFeedCard[];
  journal: Array<{ asOfUtc: string; action: string; note: string }>;
}

const RISK_IT: Record<string, string> = {
  TAPE_ABSENT: "Manca il nastro di mercato",
  FINESTRA_VUOTA: "La finestra osservata è vuota",
  TIMESTAMP_ASSENTE: "Mancano i timestamp",
  PROFONDITA_ASSENTE: "Manca la profondità del book",
  QUOTE_ASSENTE: "Manca la quota",
  TRADE_ASSENTE: "Mancano gli scambi",
  NASTRO_PARZIALE: "Il nastro è incompleto",
  VALUTA_NON_USD: "La valuta non è in dollari",
  SPREAD_ASSENTE: "Lo spread non è disponibile",
  SPREAD_OLTRE_SOGLIA: "Lo spread supera la soglia",
  QUOTE_STALE: "La quota è troppo vecchia",
  FRENO_DRAWDOWN: "Il freno di drawdown azzera la size paper",
  FRENO_DRAWDOWN_RIDOTTO: "Il freno di drawdown riduce la size paper",
  COSTI_INCOMPLETI: "I costi paper non sono completi",
  LP_NON_BLOCCATA: "La liquidità non è bloccata",
  MINT_SCONOSCIUTO: "La mint authority non è nota",
  MINT_NON_REVOCATA: "La mint authority non è revocata",
  HOLDER_SCONOSCIUTO: "La quota dei primi 10 holder non è nota",
  HOLDER_SOPRA_SOGLIA: "I primi 10 holder superano il 25%",
  FREEZE_SCONOSCIUTO: "La freeze authority non è nota",
  FREEZE_NON_REVOCATA: "La freeze authority non è revocata",
  FUNDING_NON_DISPONIBILE: "Il funding non è disponibile",
  FUNDING_LONG_AFFOLLATO: "I long sono affollati: nuovo ingresso bloccato",
  FUNDING_SHORT_AFFOLLATO: "Gli short sono affollati",
  PORTAFOGLIO_OLTRE_TETTO: "Il rischio aperto supera il tetto di portafoglio",
  REGIME_SFAVOREVOLE: "Il regime di mercato blocca un nuovo ingresso",
  VOLUME_SCONOSCIUTO: "Il volume a 30 minuti non è confrontabile",
  VOLUME_SOTTO_SOGLIA: "Il volume non arriva a 3 volte la media precedente",
  SIZE_RIDOTTA_DA_PROFONDITA: "La size paper è ridotta dalla profondità disponibile",
  SIZE_SOTTO_MINIMO: "La size paper è sotto il minimo",
  PROFONDITA_INSUFFICIENTE: "La profondità non copre la size paper",
  PROFONDITA_SOTTO_MINIMO: "La profondità è sotto il minimo",
  MEME_NON_OPERABILE: "L'universo meme resta non operabile",
  MOMENTUM_INCOMPLETO: "Il momentum non è completo",
  SNIPER_BOOK_NON_PRONTO: "Il book paper non è pronto",
  RUG_BOOK_DEBOLE: "Il book è troppo sbilanciato",
  SHILL_CAMPAGNA: "È segnalata una campagna social",
  LP_SCONOSCIUTO: "Il lock della liquidità non è noto",
  DEV_SCONOSCIUTO: "La quota developer non è nota",
  WHALE_SCONOSCIUTO: "La concentrazione holder non è nota",
  SHILL_SCONOSCIUTO: "Il volume social non è noto",
  EXECUTION_REQUESTED: "Una richiesta di esecuzione live resta bloccata",
  NO_LIVE_ORDERS: "Nessun ordine reale è consentito"
};

const FACT_IT: Record<string, string> = {
  eventCount: "Eventi",
  spread: "Spread",
  executableDepthUsd: "Profondità USD",
  tradedNotionalUsd: "Volume scambiato USD",
  filings: "Fonte filing",
  revenueUsd: "Ricavi USD",
  earningsUsd: "Utili USD",
  observedAtUtc: "Osservato",
  policyRate: "Tasso di policy",
  nextEvent: "Prossimo evento",
  treasuryBillRate: "Tasso T-bill",
  ecbDepositRate: "Tasso BCE",
  cpiIndex: "Indice CPI",
  postCount: "Articoli",
  sourceUrl: "Fonte",
  medianSize: "Size mediana",
  lastSize: "Ultima size",
  largePrint: "Print grande",
  bookImbalance: "Equilibrio book",
  lpLocked: "LP bloccata",
  tvlUsd: "TVL USD",
  memeBlocked: "Blocco meme",
  proposal: "Proposta",
  momentum: "Momentum",
  imbalance: "Squilibrio",
  ready: "Book pronto",
  paperSizeUsd: "Size paper USD",
  exitNow: "Uscita ora",
  spreadWidened: "Spread allargato",
  veto: "Veto",
  action: "Azione",
  journalId: "Registro"
};

function badgeFreshness(asOfUtc: string, nowUtc: string): RadarScreenModel["freshness"] {
  const age = Date.parse(nowUtc) - Date.parse(asOfUtc);
  if (!Number.isFinite(age)) return "sconosciuto";
  return age <= 15 * 60_000 ? "fresco" : "stantio";
}

function displayDataTimestamp(value: string | null | undefined): string {
  if (!value) return "non disponibile";
  return displayUtc(value);
}

function feedFreshness(observedAtUtc: string | undefined, asOfUtc: string, maxAgeMs: number): RadarFeedCard["freshness"] {
  if (!observedAtUtc) return "non disponibile";
  return isFeedStale(observedAtUtc, asOfUtc, maxAgeMs) ? "stantio" : "fresco";
}

function groupThousands(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatDecimal(value: string | null | undefined, decimals: number): string {
  if (!value || !/^-?\d+(\.\d+)?$/.test(value)) return "non disponibile";
  const negative = value.startsWith("-");
  const [wholeRaw, fractionRaw = ""] = value.replace("-", "").split(".");
  const whole = groupThousands(wholeRaw.replace(/^0+(?=\d)/, "") || "0");
  const fraction = decimals > 0 ? `,${(fractionRaw + "0".repeat(decimals)).slice(0, decimals)}` : "";
  return `${negative ? "-" : ""}${whole}${fraction}`;
}

export function formatPercent(value: string | null | undefined, decimals = 2): string {
  if (!value || !/^-?\d+(\.\d+)?$/.test(value)) return "non disponibile";
  const negative = value.startsWith("-");
  const [whole = "0", fraction = ""] = value.replace("-", "").split(".");
  const digits = `${whole}${fraction.padEnd(2 + decimals, "0")}`;
  const cut = whole.length + 2;
  const scaledWhole = digits.slice(0, cut).replace(/^0+(?=\d)/, "") || "0";
  const scaledFraction = digits.slice(cut, cut + decimals).padEnd(decimals, "0");
  return `${negative ? "-" : ""}${groupThousands(scaledWhole)},${scaledFraction}%`;
}

function priceDecimals(value: string): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 2;
  if (numeric >= 1000) return 2;
  if (numeric >= 1) return 2;
  if (numeric >= 0.01) return 4;
  return 8;
}

function displayUtc(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) return value;
  return `${value.slice(8, 10)}/${value.slice(5, 7)} ${value.slice(11, 16)} UTC`;
}

function decisionOf(action: string): { label: string; tone: RadarScreenModel["decisionTone"] } {
  if (action === "PAPER_LONG_CANDIDATE") return { label: "BUY paper", tone: "buy" };
  if (action === "PAPER_EXIT_CANDIDATE") return { label: "SELL paper", tone: "sell" };
  if (action === "HOLD") return { label: "HOLD paper", tone: "hold" };
  return { label: "NO TRADE paper", tone: "flat" };
}

function chiefLine(proposal: string): string {
  if (proposal === "HOLD") return "CHIEF propone di restare in attesa.";
  if (proposal === "NO_TRADE") return "CHIEF propone di non operare.";
  if (proposal === "PAPER_LONG_CANDIDATE") return "CHIEF propone un ingresso paper.";
  if (proposal === "PAPER_EXIT_CANDIDATE") return "CHIEF propone un'uscita paper.";
  return `CHIEF propone ${proposal}.`;
}

function pillOf(stance: string, unavailable: boolean): RadarSpecialistView["pill"] {
  if (unavailable) return "non disponibile";
  if (stance === "support") return "favorevole";
  if (stance === "oppose") return "contrario";
  return "neutrale";
}

function italianStatement(statement: string): string {
  let text = statement
    .replaceAll("No filing or statement feed is attached.", "Nessun feed di filing o bilancio è collegato.")
    .replaceAll("No macro calendar or rates feed is attached.", "Nessun feed di calendario macro o tassi è collegato.")
    .replaceAll("No social or news corpus is attached.", "Nessun corpus social o di notizie è collegato.")
    .replaceAll("No chain integrity feed is attached.", "Nessun feed di integrità chain è collegato.")
    .replaceAll("The operation was aborted due to timeout", "fonte in timeout")
    .replaceAll("This operation was aborted", "fonte interrotta")
    .replaceAll("GDELT unavailable", "GDELT non raggiungibile");
  for (const [code, label] of Object.entries(RISK_IT)) text = text.replaceAll(code, label);
  return text;
}

function oneLine(statement: string): string {
  const clean = italianStatement(statement)
    .replace(/-?\d+\.\d{5,}/g, match => formatDecimal(match, Math.abs(Number(match)) >= 1 ? 2 : 4))
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > 140 ? `${clean.slice(0, 137)}…` : clean;
}

function sparkline(prices: string[]): string {
  const values = prices.map(Number).filter(value => Number.isFinite(value));
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values.map((value, index) => {
    const x = (index / (values.length - 1)) * 160;
    const y = 36 - ((value - min) / span) * 32;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

function bookLevels(levels: Array<{ price: string; size: string }>, maxSize: number): RadarBookLevelView[] {
  return levels.slice(0, 5).map(level => ({
    price: formatDecimal(level.price, priceDecimals(level.price)),
    size: formatDecimal(level.size, 4),
    width: maxSize > 0 ? Math.max(8, Math.round((Number(level.size) / maxSize) * 100)) : 8
  }));
}

export function mapRadarScreen(report: RadarTabReport, nowUtc = new Date().toISOString()): RadarScreenModel {
  const asOf = report.market.observedAtUtc ?? report.tape.asOfUtc;
  const marketReady = report.market.status === "ready";
  const decision = decisionOf(report.brain.action);
  const quote = marketReady ? report.tape.lastQuote : null;
  const sizes = [...(quote?.bids ?? []), ...(quote?.asks ?? [])].map(level => Number(level.size));
  const maxSize = sizes.length ? Math.max(...sizes) : 0;
  const supportCount = report.brain.opinions.filter(opinion => opinion.stance === "support").length;
  const lastPrice = marketReady ? (report.tape.lastTrade?.price ?? report.tape.mid) : null;
  const freshness = report.market.status === "unavailable"
    ? "non disponibile"
    : report.market.status === "stale"
      ? "stantio"
      : badgeFreshness(asOf, nowUtc);

  return {
    banner: "Solo simulazione - nessun ordine reale",
    feedLabel: report.feedMode === "live" ? "Feed live" : "Feed sintetici",
    instrumentId: report.tape.instrumentId,
    instruments: report.instruments.length ? report.instruments : [report.tape.instrumentId],
    venue: report.tape.venue,
    asOfUtc: displayUtc(report.tape.asOfUtc),
    sourceLabel: marketReady || report.market.status === "stale" ? report.market.source : "non disponibile",
    dataTimestamp: displayDataTimestamp(report.market.observedAtUtc),
    freshness,
    decision: decision.label,
    decisionTone: decision.tone,
    chiefLine: chiefLine(report.brain.chiefProposal),
    riskLine: report.brain.riskVeto
      ? `RISK blocca la decisione paper. ${report.brain.riskReasons.map(reason => RISK_IT[reason] ?? reason).join(". ")}.`
      : `RISK non pone un veto paper. ${report.brain.riskReasons.map(reason => RISK_IT[reason] ?? reason).join(". ")}.`,
    sizeLine: `Size paper ${formatDecimal(report.brain.paperSizeUsd, 2)} USD`,
    agreementLine: `Accordo specialisti: ${supportCount} su ${report.brain.opinions.length} favorevoli`,
    price: lastPrice ? formatDecimal(lastPrice, priceDecimals(lastPrice)) : "non disponibile",
    spread: marketReady ? formatPercent(report.tape.spread, 4) : "non disponibile",
    depth: marketReady && report.tape.executableDepthUsd ? `${formatDecimal(report.tape.executableDepthUsd, 2)} USD` : "non disponibile",
    momentum: marketReady ? formatPercent(report.brain.signal.momentum, 2) : "non disponibile",
    hitRate: marketReady ? formatPercent(report.replay.metrics.hitRate, 1) : "non disponibile",
    drawdown: marketReady ? formatPercent(report.replay.metrics.maxDrawdown, 2) : "non disponibile",
    slippage: marketReady ? formatPercent(report.replay.metrics.averageSlippage, 3) : "non disponibile",
    skepticLine: report.brain.skeptic
      ? `${report.brain.skeptic.verdict} · t ${report.brain.skeptic.tStat ?? "non disponibile"} · luck bar ${report.brain.skeptic.luckBar}`
      : "non disponibile",
    brakeLine: report.brain.riskBrake ? `x${report.brain.riskBrake.replace(".", ",")}` : "non disponibile",
    costLine: report.brain.costs?.totalRate ? formatPercent(report.brain.costs.totalRate, 3) : "non disponibile",
    debateLine: report.brain.debate?.summary ?? "non disponibile",
    indicatorLine: report.brain.indicators?.rsi ? `RSI ${formatDecimal(report.brain.indicators.rsi, 1)} · ATR ${report.brain.indicators.atr ? formatDecimal(report.brain.indicators.atr, 2) : "non disponibile"}` : "non disponibile",
    tearSheetLine: report.replay.tearSheet
      ? `Sharpe ${report.replay.tearSheet.sharpe ? formatDecimal(report.replay.tearSheet.sharpe, 2) : "non disponibile"} · DD ${formatPercent(report.replay.tearSheet.maxDrawdown, 2)}`
      : "non disponibile",
    lensLine: report.brain.lenses?.map(lens => `${lens.name}: ${lens.stance}`).join(" · ") || "non disponibile",
    peerLine: report.brain.revisions?.length
      ? report.brain.revisions.map(item => `${item.specialist} ${item.fromStance}→${item.toStance}`).join(" · ")
      : report.brain.peerReviews?.length
        ? `${report.brain.peerReviews.length} review, nessuna revisione`
        : "non disponibile",
    leverageLine: report.brain.leverage?.status === "ready"
      ? `${report.brain.leverage.reason} · percentile ${report.brain.leverage.percentile ?? "non disponibile"}`
      : "non disponibile",
    regimeLine: report.brain.regime && report.brain.regime !== "neutral" ? report.brain.regime : "non disponibile",
    institutionalLine: report.brain.institutional?.status === "ready"
      ? `${report.brain.institutional.moves.map(move => `${move.filer} ${move.change}`).join(" · ") || "nessun movimento"} · ${report.brain.institutional.freshness} · ${report.brain.institutional.lagLabel}`
      : "non disponibile",
    portfolioLine: report.brain.portfolioRisk
      ? `rischio ${report.brain.portfolioRisk.openRisk} · tetto ${report.brain.portfolioRisk.totalCap} · correlazione ${report.brain.portfolioRisk.correlation ?? "non disponibile"}`
      : "non disponibile",
    lessonLine: report.brain.activeLessons?.length
      ? report.brain.activeLessons.map(item => `${item.domain} ×${item.count} · ha battuto il mercato`).join(" · ")
      : "non disponibile",
    sparkline: marketReady ? sparkline(report.recentPrices) : "",
    bids: bookLevels(quote?.bids ?? [], maxSize),
    asks: bookLevels(quote?.asks ?? [], maxSize),
    specialists: report.brain.opinions.map(opinion => {
      const unavailable = opinion.status === "unavailable"
        || (opinion.specialist === "FUNDAMENTAL" && !opinion.facts.filings)
        || (opinion.specialist === "MACRO" && !opinion.facts.observedAtUtc)
        || (opinion.specialist === "SHILL" && !opinion.facts.sourceUrl)
        || (opinion.specialist === "RUG" && !opinion.facts.observedAtUtc);
      return {
        name: opinion.specialist,
        pill: pillOf(opinion.stance, unavailable),
        summary: oneLine(opinion.statement),
        details: Object.entries(opinion.facts)
          .map(([key, value]) => `${FACT_IT[key] ?? key}: ${value ?? "non disponibile"}`)
          .join(" · ")
      };
    }),
    feeds: [
      {
        title: "Fondamentali",
        mark: "SEC",
        value: report.feeds.fundamental
          ? `Ricavi ${formatDecimal(report.feeds.fundamental.revenueUsd, 0)} · Utili ${formatDecimal(report.feeds.fundamental.earningsUsd, 0)}`
          : "non disponibile",
        source: report.feeds.fundamental?.source ?? "non disponibile",
        observedAtUtc: report.feeds.fundamental ? displayUtc(report.feeds.fundamental.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.fundamental?.observedAtUtc, asOf, 400 * 24 * 60 * 60_000)
      },
      {
        title: "Macro",
        mark: "BCE",
        value: report.feeds.macro
          ? `BCE ${formatDecimal(report.feeds.macro.ecbDepositRate, 2)} · T-bill ${formatDecimal(report.feeds.macro.treasuryBillRate, 2)} · CPI ${formatDecimal(report.feeds.macro.cpiIndex, 2)}`
          : "non disponibile",
        source: report.feeds.macro?.source ?? "non disponibile",
        observedAtUtc: report.feeds.macro ? displayUtc(report.feeds.macro.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.macro?.observedAtUtc, asOf, 45 * 24 * 60 * 60_000)
      },
      {
        title: "Social",
        mark: "NEWS",
        value: report.feeds.social
          ? `${report.feeds.social.postCount ?? "non disponibile"} articoli · tono ${report.feeds.social.tone ?? "non disponibile"}`
          : "non disponibile",
        source: report.feeds.social?.source ?? "non disponibile",
        observedAtUtc: report.feeds.social ? displayUtc(report.feeds.social.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.social?.observedAtUtc, asOf, 2 * 24 * 60 * 60_000)
      },
      {
        title: "Chain",
        mark: "TVL",
        value: report.feeds.chain
          ? `TVL ${formatDecimal(report.feeds.chain.tvlUsd, 0)} · LP ${report.feeds.chain.lpLocked === null ? "non disponibile" : report.feeds.chain.lpLocked ? "bloccata" : "non bloccata"}`
          : "non disponibile",
        source: report.feeds.chain?.source ?? "non disponibile",
        observedAtUtc: report.feeds.chain ? displayUtc(report.feeds.chain.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.chain?.observedAtUtc, asOf, 2 * 24 * 60 * 60_000)
      }
    ],
    journal: report.replay.journal.map(entry => ({
      asOfUtc: displayUtc(entry.asOfUtc),
      action: decisionOf(entry.action).label,
      note: italianStatement(entry.note)
        .replaceAll("No paper fill.", "Nessun fill paper.")
        .replaceAll("No live order.", "Nessun ordine reale.")
        .replaceAll(" at ", " alle ")
    }))
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function instrumentHref(instrumentId: string): string {
  return `/radar?strumento=${encodeURIComponent(instrumentId)}`;
}

export function renderRadarHtml(model: RadarScreenModel): string {
  const tabs = model.instruments.map(instrument => {
    const current = instrument === model.instrumentId;
    const label = instrument.replace("-USD", "");
    return `<a class="tab${current ? " current" : ""}" href="${instrumentHref(instrument)}"${current ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`;
  }).join("");
  const kpis = [
    ["Prezzo", model.price],
    ["Spread", model.spread],
    ["Profondità", model.depth],
    ["Momentum", model.momentum],
    ["Hit rate", model.hitRate],
    ["Drawdown", model.drawdown],
    ["Slippage", model.slippage],
    ["SKEPTIC", model.skepticLine],
    ["Freno RISK", model.brakeLine],
    ["Costi", model.costLine],
    ["Dibattito", model.debateLine],
    ["Indicatori", model.indicatorLine],
    ["Tear sheet", model.tearSheetLine],
    ["Lenti", model.lensLine],
    ["Peer review", model.peerLine],
    ["Lezioni", model.lessonLine],
    ["Leva", model.leverageLine],
    ["Rischio aperto", model.portfolioLine],
    ["Istituzionali", model.institutionalLine],
    ["Regime", model.regimeLine]
  ].map(([label, value]) => `<div class="kpi"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("");
  const bookRows = Math.max(model.bids.length, model.asks.length);
  const book = Array.from({ length: bookRows }, (_, index) => {
    const bid = model.bids[index];
    const ask = model.asks[index];
    return `<div class="book-row">
      <span>${bid ? escapeHtml(bid.size) : ""}</span>
      <span class="bar bid" style="width:${bid?.width ?? 0}%"></span>
      <strong>${bid ? escapeHtml(bid.price) : ""}</strong>
      <strong>${ask ? escapeHtml(ask.price) : ""}</strong>
      <span class="bar ask" style="width:${ask?.width ?? 0}%"></span>
      <span>${ask ? escapeHtml(ask.size) : ""}</span>
    </div>`;
  }).join("");
  const specialists = model.specialists.map(item => `
    <article class="card specialist">
      <header><strong>${escapeHtml(item.name)}</strong><span class="pill ${item.pill.replace(" ", "-")}">${escapeHtml(item.pill)}</span></header>
      <p>${escapeHtml(item.summary)}</p>
      <details><summary>Dettagli</summary><p>${escapeHtml(item.details || "non disponibile")}</p></details>
    </article>`).join("");
  const feeds = model.feeds.map(feed => `
    <article class="card feed">
      <div class="mark" aria-hidden="true">${escapeHtml(feed.mark)}</div>
      <div>
        <header><strong>${escapeHtml(feed.title)}</strong><span class="pill">${escapeHtml(feed.freshness)}</span></header>
        <p>${escapeHtml(feed.value)}</p>
        <p class="muted">${escapeHtml(feed.source)} · ${escapeHtml(feed.observedAtUtc)}</p>
      </div>
    </article>`).join("");
  const journalItem = (entry: { asOfUtc: string; action: string; note: string }) =>
    `<li><time>${escapeHtml(entry.asOfUtc)}</time><strong>${escapeHtml(entry.action)}</strong><p>${escapeHtml(entry.note)}</p></li>`;
  const latest = model.journal.slice(-5).reverse();
  const earlier = model.journal.slice(0, -5).reverse();

  return `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Radar Mehy</title>
  <style>
    :root { color-scheme: dark; --bg:#0b1016; --card:#151d28; --line:#2c3a4d; --text:#f3f6fb; --muted:#b7c3d4; --hold:#f0c14b; --buy:#3dDC97; --sell:#ff7b72; --flat:#9aa8ba; }
    * { box-sizing: border-box; }
    body { margin:0; background:var(--bg); color:var(--text); font:16px/1.5 "Segoe UI", system-ui, sans-serif; }
    main { width:min(1120px, calc(100% - 24px)); margin:0 auto; padding:16px 0 32px; }
    .banner { background:#3d2a12; color:#ffe2ad; border:1px solid #8d6230; border-radius:14px; padding:12px 14px; font-weight:700; }
    header.top { display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px; align-items:end; margin:16px 0; }
    h1 { margin:0; font-size:1.8rem; letter-spacing:-0.03em; }
    h2 { margin:22px 0 10px; font-size:1.05rem; }
    .meta { display:flex; flex-wrap:wrap; gap:8px; }
    .chip, .pill, .tab { border:1px solid var(--line); border-radius:999px; padding:4px 10px; font-size:.82rem; }
    .tabs { display:flex; gap:8px; overflow-x:auto; padding-bottom:4px; }
    .tab { color:var(--text); text-decoration:none; background:#101722; }
    .tab.current { background:#1d3b38; border-color:#3dDC97; }
    .tab:focus-visible, summary:focus-visible { outline:2px solid #7dd3c7; outline-offset:2px; }
    .hero, .card, .kpi { background:var(--card); border:1px solid var(--line); border-radius:18px; }
    .hero { padding:18px; display:grid; gap:8px; }
    .decision { font-size:clamp(2rem, 6vw, 3.2rem); font-weight:750; letter-spacing:-0.04em; margin:0; }
    .decision.hold { color:var(--hold); } .decision.buy { color:var(--buy); } .decision.sell { color:var(--sell); } .decision.flat { color:var(--flat); }
    .kpis { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px; margin-top:12px; }
    .kpi { padding:12px; } .kpi span, .muted, time { color:var(--muted); } .kpi strong { display:block; font-size:1.15rem; margin-top:4px; }
    .spark { display:block; width:100%; height:56px; margin-top:8px; }
    .book { padding:14px; overflow:hidden; } .book-row { display:grid; grid-template-columns:48px minmax(42px,1fr) auto auto minmax(42px,1fr) 48px; gap:6px; align-items:center; margin:7px 0; font-variant-numeric:tabular-nums; font-size:.8rem; }
    .bar { display:block; height:12px; min-width:8px; border-radius:99px; } .bar.bid { background:#2fbf86; justify-self:end; } .bar.ask { background:#e35d52; }
    .grid { display:grid; gap:10px; } .card { padding:14px; } .specialist header, .feed header { display:flex; justify-content:space-between; gap:8px; align-items:center; }
    .pill.favorevole { color:#b7f7d8; border-color:#1f8f68; } .pill.contrario { color:#ffd0cb; border-color:#b42318; } .pill.neutrale { color:#f6e2a8; border-color:#8d6230; } .pill.non-disponibile { color:var(--muted); }
    details { margin-top:8px; } summary { cursor:pointer; color:#d5e4f5; }
    .feed { display:grid; grid-template-columns:52px 1fr; gap:12px; align-items:start; }
    .mark { width:52px; height:52px; border-radius:14px; display:grid; place-items:center; background:#1c2836; font-weight:700; font-size:.78rem; }
    ol.timeline { list-style:none; padding:0; margin:0; } ol.timeline li { border-left:2px solid #2c3a4d; padding:0 0 14px 14px; }
    @media (min-width: 768px) {
      .kpis { grid-template-columns:repeat(4, minmax(0,1fr)); }
      .grid.specialists, .grid.feeds { grid-template-columns:1fr 1fr; }
    }
    @media (min-width: 980px) {
      .layout { display:grid; grid-template-columns:1.15fr .85fr; gap:12px; }
    }
    @media (min-width: 1024px) { .grid.specialists { grid-template-columns:repeat(3, minmax(0,1fr)); } }
  </style>
</head>
<body>
  <main>
    <div class="banner">${escapeHtml(model.banner)}</div>
    <header class="top">
      <div>
        <h1>Radar Mehy</h1>
        <p class="muted">${escapeHtml(model.instrumentId)} · ${escapeHtml(model.venue)}</p>
        <p class="muted">Fonte: ${escapeHtml(model.sourceLabel)} · Dato: ${escapeHtml(model.dataTimestamp)}</p>
      </div>
      <div class="meta">
        <span class="chip">${escapeHtml(model.feedLabel)}</span>
        <span class="chip">${escapeHtml(model.freshness)}</span>
        <span class="chip">Dato ${escapeHtml(model.dataTimestamp)}</span>
      </div>
    </header>
    <nav class="tabs" aria-label="Strumenti">${tabs}</nav>
    <section class="layout" style="margin-top:12px">
      <article class="hero">
        <p class="muted">Decisione del cervello</p>
        <p class="decision ${model.decisionTone}">${escapeHtml(model.decision)}</p>
        <p>${escapeHtml(model.chiefLine)}</p>
        <p>${escapeHtml(model.riskLine)}</p>
        <p>${escapeHtml(model.sizeLine)} · ${escapeHtml(model.agreementLine)}</p>
      </article>
      <article class="card book">
        <h2 style="margin-top:0">Book</h2>
        ${book || "<p>non disponibile</p>"}
      </article>
    </section>
    <section class="kpis">${kpis}</section>
    <article class="card" style="margin-top:10px">
      <span class="muted">Prezzi recenti del nastro</span>
      ${model.sparkline ? `<svg class="spark" viewBox="0 0 160 40" preserveAspectRatio="none" role="img" aria-label="Andamento dei prezzi recenti"><polyline fill="none" stroke="#7dd3c7" stroke-width="2" points="${model.sparkline}"></polyline></svg>` : "<p>non disponibile</p>"}
    </article>
    <h2>Feed</h2>
    <section class="grid feeds">${feeds}</section>
    <h2>Specialisti</h2>
    <section class="grid specialists">${specialists}</section>
    <h2>JOURNAL</h2>
    <article class="card">
      <ol class="timeline">${latest.map(journalItem).join("") || "<li>non disponibile</li>"}</ol>
      ${earlier.length ? `<details><summary>mostra tutto</summary><ol class="timeline">${earlier.map(journalItem).join("")}</ol></details>` : ""}
    </article>
  </main>
</body>
</html>`;
}
