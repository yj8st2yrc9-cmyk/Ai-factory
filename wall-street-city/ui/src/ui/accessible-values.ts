import type { MarketCitySnapshot } from "../contract/schema";
import { formatMoney, formatMoneyOrDash, formatPct } from "../utils/money";

/**
 * Always-rendered plain-text/number readout of the portfolio, independent of
 * the 3D scene (spec §4: "Mantieni i valori numerici accessibili anche
 * quando la scena 3D è disabilitata"). This DOM section exists and is kept
 * up to date whether or not WebGL/the canvas is even mounted.
 */
export function renderAccessibleValues(root: HTMLElement, snapshot: MarketCitySnapshot | null): void {
  if (!snapshot) {
    root.innerHTML = `<p class="accessible-values__empty">In attesa dei dati…</p>`;
    return;
  }
  const { portfolio, positions } = snapshot;
  const rows: Array<[string, string]> = [
    ["Equity", formatMoney(portfolio.equity, portfolio.currency)],
    ["Capitale iniziale", formatMoney(portfolio.initialEquity, portfolio.currency)],
    ["Liquidità", formatMoney(portfolio.cash, portfolio.currency)],
    ["Esposizione", formatMoney(portfolio.exposure, portfolio.currency)],
    ["P/L realizzato", formatMoney(portfolio.realizedPnl, portfolio.currency)],
    ["P/L non realizzato", formatMoney(portfolio.unrealizedPnl, portfolio.currency)],
  ];

  root.innerHTML = `
    <h2 class="accessible-values__title">Valori di portafoglio</h2>
    <dl class="accessible-values__grid">
      ${rows
        .map(([label, value]) => `<div class="accessible-values__row"><dt>${label}</dt><dd>${value}</dd></div>`)
        .join("")}
    </dl>
    <h3 class="accessible-values__subtitle">Posizioni (${positions.length})</h3>
    <table class="accessible-values__table">
      <thead><tr><th>Ticker</th><th>Settore</th><th>Esposizione</th><th>P/L</th><th>P/L %</th></tr></thead>
      <tbody>
        ${positions
          .map(
            (p) => `<tr>
              <td>${p.symbol}</td>
              <td>${p.sector}</td>
              <td>${formatMoney(p.exposure, portfolio.currency)}</td>
              <td>${formatMoneyOrDash(p.pnl, portfolio.currency)}</td>
              <td class="${p.pnlPct !== null && p.pnlPct < 0 ? "is-negative" : p.pnlPct !== null && p.pnlPct > 0 ? "is-positive" : ""}">${formatPct(p.pnlPct)}</td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  `;
}
