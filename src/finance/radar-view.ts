import { isFeedStale } from "./feeds.js";
import type { RadarTabReport } from "./radar-report.js";

export interface RadarSpecialistView {
  name: string;
  stance: string;
  status: string;
  statement: string;
  facts: string;
  feedNote: string | null;
}

export interface RadarFeedCard {
  title: string;
  value: string;
  source: string;
  observedAtUtc: string;
  freshness: "fresco" | "stantio" | "non disponibile";
}

export interface RadarScreenModel {
  banner: string;
  feedLabel: string;
  instrumentId: string;
  venue: string;
  asOfUtc: string;
  lastPrice: string;
  spread: string;
  depthUsd: string;
  bidDepthUsd: string;
  askDepthUsd: string;
  book: string;
  freshness: "fresco" | "stantio" | "sconosciuto";
  chiefProposal: string;
  action: string;
  riskVeto: string;
  riskSize: string;
  riskReasons: string;
  specialists: RadarSpecialistView[];
  feeds: RadarFeedCard[];
  journal: Array<{ asOfUtc: string; action: string; note: string }>;
  hitRate: string;
  maxDrawdown: string;
  slippage: string;
}

const STANCE_IT: Record<string, string> = {
  support: "a favore",
  oppose: "contrario",
  abstain: "astensione",
  review: "revisione"
};

const STATUS_IT: Record<string, string> = {
  valid: "valido",
  review_required: "da rivedere",
  unavailable: "non disponibile"
};

function badgeFreshness(asOfUtc: string, nowUtc: string): RadarScreenModel["freshness"] {
  const age = Date.parse(nowUtc) - Date.parse(asOfUtc);
  if (!Number.isFinite(age)) return "sconosciuto";
  return age <= 15 * 60_000 ? "fresco" : "stantio";
}

function unavailable(value: string | null | undefined): string {
  return value && value.trim() ? value : "non disponibile";
}

function feedFreshness(observedAtUtc: string | undefined, asOfUtc: string, maxAgeMs: number): RadarFeedCard["freshness"] {
  if (!observedAtUtc) return "non disponibile";
  return isFeedStale(observedAtUtc, asOfUtc, maxAgeMs) ? "stantio" : "fresco";
}

function bookLine(report: RadarTabReport): string {
  const quote = report.tape.lastQuote;
  if (!quote) return "non disponibile";
  const bids = quote.bids.slice(0, 3).map(level => `${level.price}×${level.size}`).join(", ");
  const asks = quote.asks.slice(0, 3).map(level => `${level.price}×${level.size}`).join(", ");
  return `bid ${bids || "non disponibile"} · ask ${asks || "non disponibile"}`;
}

function specialistFeedNote(name: string, facts: Record<string, string | null>): string | null {
  if (name === "FUNDAMENTAL" && !facts.filings) return "Feed fondamentali: non disponibile";
  if (name === "MACRO" && !facts.observedAtUtc) return "Feed macro: non disponibile";
  if (name === "SHILL" && !facts.sourceUrl) return "Feed social: non disponibile";
  if (name === "RUG" && !facts.observedAtUtc) return "Feed chain: non disponibile";
  return null;
}

function italianJournalNote(note: string): string {
  return note
    .replaceAll("No paper fill.", "Nessun fill paper.")
    .replaceAll(" at ", " alle ");
}

function italianStatement(statement: string): string {
  return statement
    .replaceAll("No filing or statement feed is attached.", "Nessun feed di filing o bilancio è collegato.")
    .replaceAll("No macro calendar or rates feed is attached.", "Nessun feed di calendario macro o tassi è collegato.")
    .replaceAll("No social or news corpus is attached.", "Nessun corpus social o di notizie è collegato.")
    .replaceAll("No chain integrity feed is attached.", "Nessun feed di integrità chain è collegato.");
}

function displayUtc(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) return value;
  return `${value.slice(0, 10)} ${value.slice(11, 19)} UTC`;
}

export function mapRadarScreen(report: RadarTabReport, nowUtc = new Date().toISOString()): RadarScreenModel {
  const lastPrice = report.tape.lastTrade?.price ?? report.tape.mid ?? "non disponibile";
  const asOf = report.tape.asOfUtc;
  return {
    banner: "Solo simulazione - nessun ordine reale",
    feedLabel: report.feedMode === "live" ? "Feed live" : "Feed sintetici",
    instrumentId: report.tape.instrumentId,
    venue: report.tape.venue,
    asOfUtc: displayUtc(asOf),
    lastPrice,
    spread: unavailable(report.tape.spread),
    depthUsd: unavailable(report.tape.executableDepthUsd),
    bidDepthUsd: unavailable(report.tape.bidDepthUsd),
    askDepthUsd: unavailable(report.tape.askDepthUsd),
    book: bookLine(report),
    freshness: badgeFreshness(asOf, nowUtc),
    chiefProposal: report.brain.chiefProposal,
    action: report.brain.action,
    riskVeto: report.brain.riskVeto ? "veto" : "nessun veto paper",
    riskSize: report.brain.paperSizeUsd,
    riskReasons: report.brain.riskReasons.join(", "),
    specialists: report.brain.opinions.map(opinion => {
      const feedNote = specialistFeedNote(opinion.specialist, opinion.facts);
      return {
        name: opinion.specialist,
        stance: STANCE_IT[opinion.stance] ?? opinion.stance,
        status: feedNote ? "non disponibile" : (STATUS_IT[opinion.status] ?? opinion.status),
        statement: italianStatement(opinion.statement),
        facts: Object.entries(opinion.facts)
          .map(([key, value]) => `${key}: ${value ?? "non disponibile"}`)
          .join(" · "),
        feedNote
      };
    }),
    feeds: [
      {
        title: "Fondamentali",
        value: report.feeds.fundamental
          ? `ricavi ${unavailable(report.feeds.fundamental.revenueUsd)} · utili ${unavailable(report.feeds.fundamental.earningsUsd)} · form ${unavailable(report.feeds.fundamental.latestForm)}`
          : "non disponibile",
        source: report.feeds.fundamental?.source ?? "non disponibile",
        observedAtUtc: report.feeds.fundamental ? displayUtc(report.feeds.fundamental.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.fundamental?.observedAtUtc, asOf, 400 * 24 * 60 * 60_000)
      },
      {
        title: "Macro",
        value: report.feeds.macro
          ? `BCE ${unavailable(report.feeds.macro.ecbDepositRate)} · T-bill ${unavailable(report.feeds.macro.treasuryBillRate)} · USD/EUR ${unavailable(report.feeds.macro.usdPerEur)} · CPI ${unavailable(report.feeds.macro.cpiIndex)}`
          : "non disponibile",
        source: report.feeds.macro?.source ?? "non disponibile",
        observedAtUtc: report.feeds.macro ? displayUtc(report.feeds.macro.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.macro?.observedAtUtc, asOf, 45 * 24 * 60 * 60_000)
      },
      {
        title: "Social",
        value: report.feeds.social
          ? `articoli ${report.feeds.social.postCount ?? "non disponibile"} · tono ${unavailable(report.feeds.social.tone)}`
          : "non disponibile",
        source: report.feeds.social?.source ?? "non disponibile",
        observedAtUtc: report.feeds.social ? displayUtc(report.feeds.social.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.social?.observedAtUtc, asOf, 2 * 24 * 60 * 60_000)
      },
      {
        title: "Chain",
        value: report.feeds.chain
          ? `TVL ${unavailable(report.feeds.chain.tvlUsd)} · LP lock ${report.feeds.chain.lpLocked === null ? "non disponibile" : String(report.feeds.chain.lpLocked)}`
          : "non disponibile",
        source: report.feeds.chain?.source ?? "non disponibile",
        observedAtUtc: report.feeds.chain ? displayUtc(report.feeds.chain.observedAtUtc) : "non disponibile",
        freshness: feedFreshness(report.feeds.chain?.observedAtUtc, asOf, 2 * 24 * 60 * 60_000)
      }
    ],
    journal: report.replay.journal.map(entry => ({
      asOfUtc: displayUtc(entry.asOfUtc),
      action: entry.action,
      note: italianJournalNote(entry.note)
    })),
    hitRate: report.replay.metrics.hitRate ?? "non disponibile",
    maxDrawdown: report.replay.metrics.maxDrawdown,
    slippage: report.replay.metrics.averageSlippage ?? "non disponibile"
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderRadarHtml(model: RadarScreenModel): string {
  const specialists = model.specialists.map(item => `
    <article class="card">
      <header><strong>${escapeHtml(item.name)}</strong> <span class="badge">${escapeHtml(item.stance)}</span> <span class="badge muted">${escapeHtml(item.status)}</span></header>
      <p>${escapeHtml(item.statement)}</p>
      ${item.feedNote ? `<p class="warn">${escapeHtml(item.feedNote)}</p>` : ""}
      <p class="facts">${escapeHtml(item.facts || "non disponibile")}</p>
    </article>`).join("");
  const feeds = model.feeds.map(feed => `
    <article class="card">
      <header><strong>${escapeHtml(feed.title)}</strong> <span class="badge">${escapeHtml(feed.freshness)}</span></header>
      <p>${escapeHtml(feed.value)}</p>
      <p class="facts">${escapeHtml(feed.source)} · ${escapeHtml(feed.observedAtUtc)}</p>
    </article>`).join("");
  const journal = model.journal.map(entry => `
    <li><time>${escapeHtml(entry.asOfUtc)}</time> <strong>${escapeHtml(entry.action)}</strong><div>${escapeHtml(entry.note)}</div></li>`).join("");

  return `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Radar Mehy</title>
  <style>
    :root { color-scheme: dark; --bg:#0e1218; --card:#171e28; --line:#2a3544; --text:#e8eef6; --muted:#9aabc0; --warn:#f0b429; }
    * { box-sizing: border-box; }
    body { margin:0; font: 16px/1.45 system-ui, sans-serif; background:var(--bg); color:var(--text); }
    main { max-width: 1100px; margin: 0 auto; padding: 16px; }
    .banner { background:#3a2410; color:#ffd89a; border:1px solid #8a5a16; padding:12px 14px; border-radius:12px; font-weight:700; }
    h1 { font-size: 1.6rem; margin: 16px 0 8px; }
    h2 { font-size: 1.05rem; margin: 0 0 8px; }
    .row { display:flex; flex-wrap:wrap; gap:8px; margin: 8px 0 16px; }
    .badge { display:inline-block; border:1px solid var(--line); border-radius:999px; padding:2px 8px; font-size:.8rem; }
    .muted, .facts { color: var(--muted); }
    .warn { color: var(--warn); }
    .grid, .feeds, .specialists { display:grid; grid-template-columns: 1fr; gap:12px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:12px; }
    .metrics { display:grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap:8px; }
    .metric strong { display:block; font-size:1.05rem; overflow-wrap:break-word; }
    .book { margin-top:10px; color:var(--muted); overflow-wrap:anywhere; }
    ol { padding-left: 18px; }
    li { margin: 0 0 10px; }
    time { color: var(--muted); }
    @media (min-width: 768px) {
      .grid.two { grid-template-columns: 1.1fr .9fr; }
      .metrics { grid-template-columns: repeat(4, minmax(0,1fr)); }
      .feeds, .specialists { grid-template-columns: 1fr 1fr; }
    }
  </style>
</head>
<body>
  <main>
    <div class="banner">${escapeHtml(model.banner)}</div>
    <h1>Radar Mehy</h1>
    <div class="row">
      <span class="badge">${escapeHtml(model.feedLabel)}</span>
      <span class="badge">${escapeHtml(model.instrumentId)}</span>
      <span class="badge">${escapeHtml(model.freshness)}</span>
      <span class="badge muted">${escapeHtml(model.venue)} · ${escapeHtml(model.asOfUtc)}</span>
    </div>
    <section class="grid two">
      <article class="card">
        <h2>Snapshot</h2>
        <div class="metrics">
          <div class="metric"><span class="muted">Ultimo prezzo</span><strong>${escapeHtml(model.lastPrice)}</strong></div>
          <div class="metric"><span class="muted">Spread</span><strong>${escapeHtml(model.spread)}</strong></div>
          <div class="metric"><span class="muted">Profondità USD</span><strong>${escapeHtml(model.depthUsd)}</strong></div>
          <div class="metric"><span class="muted">Timestamp</span><strong>${escapeHtml(model.asOfUtc)}</strong></div>
        </div>
        <p class="book">Bid ${escapeHtml(model.bidDepthUsd)} USD · Ask ${escapeHtml(model.askDepthUsd)} USD</p>
        <p class="book">${escapeHtml(model.book)}</p>
      </article>
      <article class="card">
        <h2>Decisione del cervello</h2>
        <p>CHIEF propone <strong>${escapeHtml(model.chiefProposal)}</strong>. Azione <strong>${escapeHtml(model.action)}</strong>.</p>
        <p>RISK: ${escapeHtml(model.riskVeto)}. Size paper ${escapeHtml(model.riskSize)} USD.</p>
        <p class="facts">${escapeHtml(model.riskReasons)}</p>
      </article>
    </section>
    <h2 style="margin-top:16px">Feed</h2>
    <section class="feeds">${feeds}</section>
    <section class="card" style="margin-top:12px">
      <h2>Replay paper</h2>
      <div class="metrics">
        <div class="metric"><span class="muted">Hit rate</span><strong>${escapeHtml(model.hitRate)}</strong></div>
        <div class="metric"><span class="muted">Max drawdown</span><strong>${escapeHtml(model.maxDrawdown)}</strong></div>
        <div class="metric"><span class="muted">Slippage</span><strong>${escapeHtml(model.slippage)}</strong></div>
      </div>
    </section>
    <h2 style="margin-top:16px">Specialisti</h2>
    <section class="specialists">${specialists}</section>
    <section class="card" style="margin-top:12px">
      <h2>JOURNAL</h2>
      <ol>${journal || "<li>non disponibile</li>"}</ol>
    </section>
  </main>
</body>
</html>`;
}
