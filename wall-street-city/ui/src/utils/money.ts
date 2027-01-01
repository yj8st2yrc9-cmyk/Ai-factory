/** Formats integer minor-unit cents as a localized currency string. Never rounds a `null`. */
export function formatMoney(cents: number, currency: string, locale = "it-IT"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}

export function formatMoneyOrDash(cents: number | null, currency: string, locale = "it-IT"): string {
  return cents === null ? "—" : formatMoney(cents, currency, locale);
}

export function formatPct(pct: number | null, fractionDigits = 2): string {
  if (pct === null) return "—";
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(fractionDigits)}%`;
}

/** Ratio in [0, +inf) of equity against the sleeve's starting capital. 1 = break-even. */
export function equityRatio(equity: number, initialEquity: number): number {
  if (initialEquity <= 0) return 1;
  return equity / initialEquity;
}
