// MEHY palette — single source of truth for 3D materials and CSS (kept in sync manually
// with src/style.css custom properties; three.js cannot read CSS variables, so the hex
// values live here and style.css re-declares the same values for the DOM layer).

export const palette = {
  anthracite: 0x0b1120,
  gold: 0xf5c451,
  cyan: 0x38bdf8,
  green: 0x2dd4a0,
  red: 0xfb7185,
  iceWhite: 0xf8fafc,
  amber: 0xf59e0b, // risk-zone accent, derived from the brief's "ambra nelle zone di rischio"
} as const;

export const sectorColor: Record<string, number> = {
  technology: palette.cyan,
  energy: palette.amber,
  industry: 0x94a3b8,
  finance: palette.gold,
  healthcare: palette.green,
  other: 0x64748b,
};

/** Returns a PnL% colour on the red→ice→green ramp used for building facades and chips. */
export function pnlColor(pnlPct: number | null): number {
  if (pnlPct === null) return 0x475569; // neutral slate for missing data — never fabricated as green/red
  if (pnlPct > 0.05) return palette.green;
  if (pnlPct < -0.05) return palette.red;
  return palette.iceWhite;
}

export const botStateColor: Record<string, number> = {
  idle: 0x64748b,
  analysing: palette.cyan,
  ready: palette.green,
  blocked: palette.red,
  offline: 0x334155,
};
