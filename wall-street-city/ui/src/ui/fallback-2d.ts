import type { AdapterState } from "../contract/adapter";
import { TRADING_FLOOR_ROLES } from "../contract/schema";
import { formatMoney, formatMoneyOrDash, formatPct } from "../utils/money";

/**
 * Complete 2D fallback when WebGL is unavailable (spec §7: "Fallback 2D
 * completo su WebGL non disponibile"). Reads the same adapter state as the
 * 3D scene — it is not a stripped-down or partial view, every figure the 3D
 * console shows is reachable here too.
 */
export function renderFallback2d(root: HTMLElement, adapterState: AdapterState): void {
  const snapshot = adapterState.snapshot;
  if (!snapshot) {
    root.innerHTML = `<p class="fallback-2d__empty">In attesa dei dati (${adapterState.status})…</p>`;
    return;
  }
  const { portfolio, positions, bots, flows } = snapshot;

  root.innerHTML = `
    <div class="fallback-2d__notice">Modalità 2D — WebGL non disponibile su questo dispositivo. Tutti i dati restano accessibili.</div>
    <section class="fallback-2d__summary">
      <h2>MEHY — ${snapshot.dataMode.toUpperCase()} · ${snapshot.marketStatus}</h2>
      <dl>
        <div><dt>Equity</dt><dd>${formatMoney(portfolio.equity, portfolio.currency)}</dd></div>
        <div><dt>Capitale iniziale</dt><dd>${formatMoney(portfolio.initialEquity, portfolio.currency)}</dd></div>
        <div><dt>Liquidità</dt><dd>${formatMoney(portfolio.cash, portfolio.currency)}</dd></div>
        <div><dt>Esposizione</dt><dd>${formatMoney(portfolio.exposure, portfolio.currency)}</dd></div>
        <div><dt>P/L realizzato</dt><dd>${formatMoney(portfolio.realizedPnl, portfolio.currency)}</dd></div>
        <div><dt>P/L non realizzato</dt><dd>${formatMoney(portfolio.unrealizedPnl, portfolio.currency)}</dd></div>
      </dl>
    </section>

    <section class="fallback-2d__positions">
      <h3>Posizioni</h3>
      <table>
        <thead><tr><th>Ticker</th><th>Settore</th><th>Esposizione</th><th>P/L</th><th>P/L %</th></tr></thead>
        <tbody>
          ${positions
            .map(
              (p) => `<tr>
                <td>${p.symbol}</td><td>${p.sector}</td>
                <td>${formatMoney(p.exposure, portfolio.currency)}</td>
                <td>${formatMoneyOrDash(p.pnl, portfolio.currency)}</td>
                <td>${formatPct(p.pnlPct)}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </section>

    <section class="fallback-2d__bots">
      <h3>Trading Floor</h3>
      <ul>
        ${TRADING_FLOOR_ROLES.map((role) => {
          const bot = bots.find((b) => b.id.toUpperCase() === role);
          return `<li><strong>${role}</strong> — ${bot?.state ?? "offline"}</li>`;
        }).join("")}
      </ul>
    </section>

    <section class="fallback-2d__journal">
      <h3>Journal</h3>
      ${
        flows.length === 0
          ? "<p>Nessun evento in questo snapshot.</p>"
          : `<ul>${[...flows]
              .sort((a, b) => b.at.localeCompare(a.at))
              .map((f) => `<li>${new Date(f.at).toLocaleTimeString("it-IT")} — ${f.type} ${f.symbol ?? ""} — ${formatMoney(f.amount, f.currency)}</li>`)
              .join("")}</ul>`
      }
    </section>
  `;
}
