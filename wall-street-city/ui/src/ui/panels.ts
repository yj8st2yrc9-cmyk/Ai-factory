import type { AdapterState } from "../contract/adapter";
import type { Bot, Position } from "../contract/schema";
import { TRADING_FLOOR_ROLES } from "../contract/schema";
import type { UiState } from "../state/store";
import { formatMoney, formatMoneyOrDash, formatPct } from "../utils/money";

export interface PanelCallbacks {
  onCloseSelection: () => void;
  onSelectSector: (sector: string | null) => void;
  onSearchChange: (query: string) => void;
  onSelectBot: (botId: string | null) => void;
}

function filterPositions(positions: Position[], state: UiState): Position[] {
  return positions.filter((p) => {
    const bySector = !state.sectorFilter || p.sector === state.sectorFilter;
    const byQuery = !state.tickerSearch || p.symbol.toLowerCase().includes(state.tickerSearch.toLowerCase());
    return bySector && byQuery;
  });
}

function renderPositionsTable(positions: Position[], currency: string): string {
  if (positions.length === 0) return `<p class="panel__empty">Nessun titolo corrisponde ai filtri.</p>`;
  return `
    <table class="panel__table">
      <thead><tr><th>Ticker</th><th>Settore</th><th>Esposizione</th><th>P/L</th><th>P/L %</th></tr></thead>
      <tbody>
        ${positions
          .map(
            (p) => `<tr data-symbol="${p.symbol}" tabindex="0">
              <td>${p.symbol}</td><td>${p.sector}</td>
              <td>${formatMoney(p.exposure, currency)}</td>
              <td>${formatMoneyOrDash(p.pnl, currency)}</td>
              <td class="${p.pnlPct !== null && p.pnlPct < 0 ? "is-negative" : p.pnlPct !== null && p.pnlPct > 0 ? "is-positive" : ""}">${formatPct(p.pnlPct)}</td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function renderFilterBar(state: UiState, sectors: string[]): string {
  return `
    <div class="filter-bar">
      <input type="search" id="ticker-search" placeholder="Cerca ticker…" value="${state.tickerSearch}" />
      <select id="sector-filter">
        <option value="">Tutti i settori</option>
        ${sectors.map((s) => `<option value="${s}" ${state.sectorFilter === s ? "selected" : ""}>${s}</option>`).join("")}
      </select>
    </div>
  `;
}

function renderBuildingPanel(position: Position, currency: string): string {
  return `
    <article class="panel panel--building">
      <header><h2>${position.symbol}</h2><button type="button" class="panel__close" data-action="close">✕</button></header>
      <p class="panel__sector">${position.sector}</p>
      <dl class="panel__facts">
        <div><dt>Esposizione</dt><dd>${formatMoney(position.exposure, currency)}</dd></div>
        <div><dt>P/L</dt><dd>${formatMoneyOrDash(position.pnl, currency)}</dd></div>
        <div><dt>P/L %</dt><dd>${formatPct(position.pnlPct)}</dd></div>
      </dl>
      <p class="panel__note">Motivazione analitica non disponibile in questa demo — qui va collegata la sintesi del motore di analisi quando presente nello snapshot.</p>
    </article>
  `;
}

function renderBotPanel(bot: Bot | null, roleId: string): string {
  if (!bot) {
    return `
      <article class="panel panel--bot">
        <header><h2>${roleId}</h2><button type="button" class="panel__close" data-action="close">✕</button></header>
        <p class="panel__state panel__state--offline">offline — nessun dato verificato per questo ruolo</p>
      </article>
    `;
  }
  return `
    <article class="panel panel--bot">
      <header><h2>${bot.id}</h2><button type="button" class="panel__close" data-action="close">✕</button></header>
      <p class="panel__state panel__state--${bot.state}">${bot.state}</p>
      <p class="panel__updated">Aggiornato: ${new Date(bot.updatedAt).toLocaleString("it-IT")}</p>
      ${bot.summary ? `<p class="panel__summary">${bot.summary}</p>` : `<p class="panel__empty">Nessuna sintesi disponibile.</p>`}
      ${bot.id === "SNIPER" ? `<p class="panel__note">SNIPER mostra solo osservazioni e simulazioni: nessuna azione di esecuzione è disponibile qui o altrove nella console.</p>` : ""}
    </article>
  `;
}

function renderRiskSection(bots: Bot[]): string {
  const risk = bots.find((b) => b.id.toUpperCase() === "RISK") ?? null;
  const blocked = risk?.state === "blocked";
  return `
    <section class="panel panel--risk">
      <h2>Sala di controllo rischio</h2>
      <p class="panel__state panel__state--${risk?.state ?? "offline"}">${risk ? risk.state : "offline — nessun dato verificato"}</p>
      ${blocked ? `<p class="panel__veto">⚠ VETO ATTIVO — nessuna proposta viene eseguita finché il rischio non sblocca.</p>` : `<p class="panel__note">Nessun veto attivo in questo momento.</p>`}
      ${risk?.summary ? `<p class="panel__summary">${risk.summary}</p>` : ""}
    </section>
  `;
}

function renderBotRoster(bots: Bot[], callbacks: PanelCallbacks): string {
  const byId = new Map(bots.map((b) => [b.id.toUpperCase(), b]));
  return `
    <section class="panel panel--roster">
      <h2>Trading Floor</h2>
      <ul class="roster__list">
        ${TRADING_FLOOR_ROLES.map((role) => {
          const bot = byId.get(role);
          const state = bot?.state ?? "offline";
          return `<li data-bot-id="${role}" tabindex="0" class="roster__item roster__item--${state}">
            <span class="roster__role">${role}</span><span class="roster__status">${state}</span>
          </li>`;
        }).join("")}
      </ul>
    </section>
  `;
}

function renderJournal(snapshot: NonNullable<AdapterState["snapshot"]>): string {
  if (snapshot.flows.length === 0) {
    return `<section class="panel panel--journal"><h2>Journal</h2><p class="panel__empty">Nessun evento registrato in questo snapshot.</p></section>`;
  }
  return `
    <section class="panel panel--journal">
      <h2>Journal</h2>
      <ul class="journal__list">
        ${[...snapshot.flows]
          .sort((a, b) => b.at.localeCompare(a.at))
          .map(
            (f) => `<li class="journal__item journal__item--${f.type}">
              <span class="journal__time">${new Date(f.at).toLocaleTimeString("it-IT")}</span>
              <span class="journal__type">${f.type}</span>
              <span class="journal__symbol">${f.symbol ?? "—"}</span>
              <span class="journal__amount">${formatMoney(f.amount, f.currency)}</span>
            </li>`,
          )
          .join("")}
      </ul>
    </section>
  `;
}

export function renderPanels(
  root: HTMLElement,
  state: UiState,
  adapterState: AdapterState,
  callbacks: PanelCallbacks,
): void {
  const snapshot = adapterState.snapshot;
  if (!snapshot) {
    root.innerHTML = `<p class="panel__empty">In attesa di uno snapshot valido (${adapterState.status})…</p>`;
    return;
  }

  if (state.selectedSymbol) {
    const position = snapshot.positions.find((p) => p.symbol === state.selectedSymbol);
    root.innerHTML = position ? renderBuildingPanel(position, snapshot.portfolio.currency) : "";
    wireClose(root, callbacks);
    return;
  }

  if (state.selectedBotId) {
    const bot = snapshot.bots.find((b) => b.id.toUpperCase() === state.selectedBotId) ?? null;
    root.innerHTML = renderBotPanel(bot, state.selectedBotId);
    wireClose(root, callbacks);
    return;
  }

  const sectors = [...new Set(snapshot.positions.map((p) => p.sector))].sort();

  switch (state.section) {
    case "mercato": {
      const filtered = filterPositions(snapshot.positions, state);
      root.innerHTML = `<section class="panel panel--market"><h2>Mercato</h2>${renderFilterBar(state, sectors)}${renderPositionsTable(filtered, snapshot.portfolio.currency)}</section>`;
      wireMarketFilters(root, callbacks);
      break;
    }
    case "portafoglio": {
      root.innerHTML = `<section class="panel panel--portfolio"><h2>Portafoglio</h2>${renderPositionsTable(snapshot.positions, snapshot.portfolio.currency)}</section>`;
      break;
    }
    case "bot":
      root.innerHTML = renderBotRoster(snapshot.bots, callbacks);
      root.querySelectorAll<HTMLElement>("[data-bot-id]").forEach((el) => {
        el.addEventListener("click", () => callbacks.onSelectBot(el.dataset.botId ?? null));
      });
      break;
    case "rischio":
      root.innerHTML = renderRiskSection(snapshot.bots);
      break;
    case "journal":
      root.innerHTML = renderJournal(snapshot);
      break;
    default:
      root.innerHTML = "";
  }

  root.querySelectorAll<HTMLElement>("[data-symbol]").forEach((row) => {
    row.addEventListener("click", () => {
      const symbol = row.dataset.symbol;
      if (symbol) window.dispatchEvent(new CustomEvent("mehy:select-building", { detail: symbol }));
    });
  });
}

function wireClose(root: HTMLElement, callbacks: PanelCallbacks): void {
  root.querySelector<HTMLButtonElement>('[data-action="close"]')?.addEventListener("click", callbacks.onCloseSelection);
}

function wireMarketFilters(root: HTMLElement, callbacks: PanelCallbacks): void {
  root.querySelector<HTMLInputElement>("#ticker-search")?.addEventListener("input", (e) => {
    callbacks.onSearchChange((e.target as HTMLInputElement).value);
  });
  root.querySelector<HTMLSelectElement>("#sector-filter")?.addEventListener("change", (e) => {
    const value = (e.target as HTMLSelectElement).value;
    callbacks.onSelectSector(value || null);
  });
}
