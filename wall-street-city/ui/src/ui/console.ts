import type { AdapterState } from "../contract/adapter";
import type { ConsoleSection, UiState } from "../state/store";
import { formatMoney } from "../utils/money";

const SECTIONS: Array<{ id: ConsoleSection; label: string }> = [
  { id: "empire", label: "Empire" },
  { id: "mercato", label: "Mercato" },
  { id: "bot", label: "Bot" },
  { id: "portafoglio", label: "Portafoglio" },
  { id: "rischio", label: "Rischio" },
  { id: "journal", label: "Journal" },
  { id: "impostazioni", label: "Impostazioni" },
];

const FEED_STATUS_LABEL: Record<AdapterState["status"], string> = {
  loading: "Caricamento…",
  ok: "Dati aggiornati",
  offline: "Rete assente",
  session_closed: "Sessione scaduta",
  invalid: "Dati non validi",
  error: "Errore feed",
};

/** Top bar: mode, source/time, market status, equity/cash/exposure/P&L (spec §4). */
export function renderTopBar(root: HTMLElement, snapshot: AdapterState["snapshot"], adapterStatus: AdapterState["status"]): void {
  if (!snapshot) {
    root.innerHTML = `<div class="top-bar__status top-bar__status--${adapterStatus}">${FEED_STATUS_LABEL[adapterStatus]}</div>`;
    return;
  }
  const p = snapshot.portfolio;
  root.innerHTML = `
    <div class="top-bar__group">
      <span class="chip chip--mode">${snapshot.dataMode.toUpperCase()}</span>
      <span class="top-bar__source">${snapshot.source} · ${new Date(snapshot.asOf).toLocaleTimeString("it-IT")}</span>
      <span class="chip chip--feed chip--feed-${snapshot.feedStatus}">${snapshot.feedStatus}</span>
      <span class="chip chip--market">${snapshot.marketStatus}</span>
      ${adapterStatus !== "ok" ? `<span class="chip chip--warn">${FEED_STATUS_LABEL[adapterStatus]}</span>` : ""}
    </div>
    <div class="top-bar__group top-bar__group--figures">
      <span><label>Equity</label><strong>${formatMoney(p.equity, p.currency)}</strong></span>
      <span><label>Capitale iniziale</label><strong>${formatMoney(p.initialEquity, p.currency)}</strong></span>
      <span><label>Liquidità</label><strong>${formatMoney(p.cash, p.currency)}</strong></span>
      <span><label>Esposizione</label><strong>${formatMoney(p.exposure, p.currency)}</strong></span>
      <span><label>P/L real.</label><strong class="${p.realizedPnl < 0 ? "is-negative" : "is-positive"}">${formatMoney(p.realizedPnl, p.currency)}</strong></span>
      <span><label>P/L non real.</label><strong class="${p.unrealizedPnl < 0 ? "is-negative" : "is-positive"}">${formatMoney(p.unrealizedPnl, p.currency)}</strong></span>
    </div>
  `;
}

export function renderSideMenu(root: HTMLElement, state: UiState, onSelect: (section: ConsoleSection) => void): void {
  root.innerHTML = SECTIONS.map(
    (s) => `<button type="button" class="side-menu__item ${state.section === s.id ? "is-active" : ""}" data-section="${s.id}">${s.label}</button>`,
  ).join("");
  root.querySelectorAll<HTMLButtonElement>("[data-section]").forEach((btn) => {
    btn.addEventListener("click", () => onSelect(btn.dataset.section as ConsoleSection));
  });
}

export function renderLegend(root: HTMLElement): void {
  root.innerHTML = `
    <ul class="legend__list">
      <li><span class="legend__swatch" style="background:#2DD4A0"></span>P/L positivo</li>
      <li><span class="legend__swatch" style="background:#FB7185"></span>P/L negativo</li>
      <li><span class="legend__swatch" style="background:#F8FAFC"></span>P/L neutro / dato assente</li>
      <li><span class="legend__swatch" style="background:#F59E0B"></span>Zona di rischio / veto attivo</li>
    </ul>
  `;
}

export interface SettingsCallbacks {
  onTogglePause: () => void;
  onToggleReduced: () => void;
  onResetCamera: () => void;
  onDemoVariantChange: (variant: "positive" | "negative" | "closed") => void;
}

export function renderSettingsPanel(root: HTMLElement, state: UiState, callbacks: SettingsCallbacks): void {
  root.innerHTML = `
    <h2>Impostazioni</h2>
    <label class="switch-row">
      <span>Pausa animazioni</span>
      <input type="checkbox" id="setting-pause" ${state.animationsPaused ? "checked" : ""} />
    </label>
    <label class="switch-row">
      <span>Modalità ridotta</span>
      <input type="checkbox" id="setting-reduced" ${state.reducedMode ? "checked" : ""} />
    </label>
    <button type="button" id="setting-reset-camera" class="button">Ritorna alla vista iniziale</button>
    <fieldset class="demo-variant">
      <legend>Scenario demo</legend>
      <label><input type="radio" name="demo-variant" value="positive" checked /> Positivo</label>
      <label><input type="radio" name="demo-variant" value="negative" /> Negativo</label>
      <label><input type="radio" name="demo-variant" value="closed" /> Mercato chiuso</label>
    </fieldset>
  `;
  root.querySelector<HTMLInputElement>("#setting-pause")!.addEventListener("change", callbacks.onTogglePause);
  root.querySelector<HTMLInputElement>("#setting-reduced")!.addEventListener("change", callbacks.onToggleReduced);
  root.querySelector<HTMLButtonElement>("#setting-reset-camera")!.addEventListener("click", callbacks.onResetCamera);
  root.querySelectorAll<HTMLInputElement>('input[name="demo-variant"]').forEach((input) => {
    input.addEventListener("change", () => callbacks.onDemoVariantChange(input.value as "positive" | "negative" | "closed"));
  });
}
