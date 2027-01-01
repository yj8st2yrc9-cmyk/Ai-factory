import { buildTearSheet, type TearSheet } from "./tearsheet.js";
import {
  SHADOW_STARTING_CASH_USD,
  type ShadowLogRecord
} from "./shadow-log.js";
import {
  applyShadowFill,
  closedTradePnl,
  createShadowPaperBook,
  markShadowBook,
  markShadowEquity,
  type ShadowPaperBook
} from "./shadow-paper.js";

export const SCORECARD_CONTRACT = "mehy.shadow.scorecard.v1" as const;
export const SCORECARD_MIN_CLOSED_TRADES = 5;

export interface ScorecardSlice {
  instrumentId: string;
  decisions: number;
  closedTrades: number;
  startingEquityUsd: string;
  endingEquityUsd: string;
  pnlUsd: string;
  returnRate: string | null;
  exposure: string | null;
  flatReturn: string;
  holdBtcReturn: string | null;
  holdBtcEqualExposure: string | null;
  excessVsFlat: string | null;
  excessVsHoldBtc: string | null;
  tearSheet: TearSheet;
  insufficientSample: boolean;
}

export interface ShadowScorecard {
  contractVersion: typeof SCORECARD_CONTRACT;
  paperOnly: true;
  liveOrder: null;
  fromUtc: string;
  toUtc: string;
  logPath: string;
  minClosedTrades: number;
  overall: ScorecardSlice;
  instruments: ScorecardSlice[];
  note: string;
}

function inPeriod(utc: string, fromUtc: string, toUtc: string): boolean {
  return utc >= fromUtc && utc <= toUtc;
}

function ratio(value: number): string {
  return value.toFixed(8);
}

function parseBound(value: string, endOfDay: boolean): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return endOfDay ? `${value}T23:59:59.999Z` : `${value}T00:00:00.000Z`;
  }
  return value;
}

export function scorecardBounds(from: string, to: string): { fromUtc: string; toUtc: string } {
  return { fromUtc: parseBound(from, false), toUtc: parseBound(to, true) };
}

function btcSeries(records: readonly ShadowLogRecord[]): number[] {
  return records
    .map(record => record.btcPrice ?? (record.instrumentId === "BTC-USD" ? record.snapshotPrice : null))
    .filter((price): price is string => Boolean(price))
    .map(Number)
    .filter(price => Number.isFinite(price) && price > 0);
}

function holdBtcReturn(records: readonly ShadowLogRecord[]): string | null {
  const series = btcSeries(records);
  if (series.length < 2) return null;
  return ratio(series.at(-1)! / series[0]! - 1);
}

function hideNoisyRatios(sheet: TearSheet, insufficient: boolean): TearSheet {
  if (!insufficient) return sheet;
  return {
    ...sheet,
    sharpe: null,
    sortino: null,
    calmar: null,
    winRate: null,
    profitFactor: null
  };
}

function scoreSlice(
  instrumentId: string,
  records: readonly ShadowLogRecord[],
  holdReturn: string | null
): ScorecardSlice {
  let book = createShadowPaperBook();
  const equity: string[] = [SHADOW_STARTING_CASH_USD];
  const closedPnls: string[] = [];
  let barsInPosition = 0;
  for (const record of records) {
    if (record.fill?.side === "sell" && record.fill.complete) {
      const pnl = closedTradePnl(book.entryCostUsd, record.fill);
      if (pnl) closedPnls.push(pnl);
    }
    if (record.fill) book = applyShadowFill(book, record.fill, record.stopPrice);
    book = markShadowBook(book, record.snapshotPrice);
    equity.push(markShadowEquity(book, record.snapshotPrice));
    if (book.positionSize !== "0" && Number(book.positionSize) > 0) barsInPosition += 1;
  }
  const starting = Number(SHADOW_STARTING_CASH_USD);
  const ending = Number(equity.at(-1) ?? SHADOW_STARTING_CASH_USD);
  const pnl = ending - starting;
  const ret = starting > 0 ? ending / starting - 1 : null;
  const insufficient = closedPnls.length < SCORECARD_MIN_CLOSED_TRADES;
  const tearSheet = hideNoisyRatios(buildTearSheet({
    equity,
    closedPnls,
    barsInPosition,
    bars: records.length,
    maxDrawdown: book.maxDrawdown
  }), insufficient);
  const exposure = tearSheet.exposure;
  const equalHold = holdReturn !== null && exposure !== null
    ? ratio(Number(holdReturn) * Number(exposure))
    : null;
  return {
    instrumentId,
    decisions: records.length,
    closedTrades: closedPnls.length,
    startingEquityUsd: SHADOW_STARTING_CASH_USD,
    endingEquityUsd: ending.toFixed(8),
    pnlUsd: pnl.toFixed(8),
    returnRate: ret === null ? null : ratio(ret),
    exposure,
    flatReturn: "0.00000000",
    holdBtcReturn: holdReturn,
    holdBtcEqualExposure: equalHold,
    excessVsFlat: ret === null ? null : ratio(ret),
    excessVsHoldBtc: ret === null || equalHold === null ? null : ratio(ret - Number(equalHold)),
    tearSheet,
    insufficientSample: insufficient
  };
}

function overallSlice(instruments: ScorecardSlice[], records: readonly ShadowLogRecord[], holdReturn: string | null): ScorecardSlice {
  if (!instruments.length) {
    return scoreSlice("OVERALL", [], holdReturn);
  }
  const books = new Map<string, ShadowPaperBook>();
  const equity: string[] = [];
  const closedPnls: string[] = [];
  let barsInPosition = 0;
  const start = instruments.length * Number(SHADOW_STARTING_CASH_USD);
  equity.push(start.toFixed(8));
  let peak = start;
  let maxDrawdown = 0;
  for (const record of records) {
    const current = books.get(record.instrumentId) ?? createShadowPaperBook();
    if (record.fill?.side === "sell" && record.fill.complete) {
      const pnl = closedTradePnl(current.entryCostUsd, record.fill);
      if (pnl) closedPnls.push(pnl);
    }
    const filled = record.fill ? applyShadowFill(current, record.fill, record.stopPrice) : current;
    books.set(record.instrumentId, markShadowBook(filled, record.snapshotPrice));
    let total = 0;
    let open = false;
    for (const slice of instruments) {
      const book = books.get(slice.instrumentId) ?? createShadowPaperBook();
      const last = [...records].reverse().find(item => item.instrumentId === slice.instrumentId && item.recordedAtUtc <= record.recordedAtUtc);
      total += Number(markShadowEquity(book, last?.snapshotPrice ?? null));
      if (Number(book.positionSize) > 0) open = true;
    }
    equity.push(total.toFixed(8));
    if (open) barsInPosition += 1;
    if (total > peak) peak = total;
    const drawdown = peak > 0 ? (peak - total) / peak : 0;
    if (drawdown > maxDrawdown) maxDrawdown = drawdown;
  }
  const ending = Number(equity.at(-1) ?? start);
  const ret = start > 0 ? ending / start - 1 : null;
  const insufficient = closedPnls.length < SCORECARD_MIN_CLOSED_TRADES;
  const tearSheet = hideNoisyRatios(buildTearSheet({
    equity,
    closedPnls,
    barsInPosition,
    bars: records.length,
    maxDrawdown: maxDrawdown.toFixed(8)
  }), insufficient);
  const exposure = tearSheet.exposure;
  const equalHold = holdReturn !== null && exposure !== null
    ? ratio(Number(holdReturn) * Number(exposure))
    : null;
  return {
    instrumentId: "OVERALL",
    decisions: records.length,
    closedTrades: closedPnls.length,
    startingEquityUsd: start.toFixed(2),
    endingEquityUsd: ending.toFixed(8),
    pnlUsd: (ending - start).toFixed(8),
    returnRate: ret === null ? null : ratio(ret),
    exposure,
    flatReturn: "0.00000000",
    holdBtcReturn: holdReturn,
    holdBtcEqualExposure: equalHold,
    excessVsFlat: ret === null ? null : ratio(ret),
    excessVsHoldBtc: ret === null || equalHold === null ? null : ratio(ret - Number(equalHold)),
    tearSheet,
    insufficientSample: insufficient
  };
}

export function buildShadowScorecard(input: {
  records: readonly ShadowLogRecord[];
  from: string;
  to: string;
  logPath: string;
}): ShadowScorecard {
  const { fromUtc, toUtc } = scorecardBounds(input.from, input.to);
  const period = input.records.filter(record => inPeriod(record.recordedAtUtc, fromUtc, toUtc));
  const holdReturn = holdBtcReturn(period);
  const ids = [...new Set(period.map(record => record.instrumentId))];
  const instruments = ids.map(id => scoreSlice(id, period.filter(record => record.instrumentId === id), holdReturn));
  const overall = overallSlice(instruments, period, holdReturn);
  const note = overall.insufficientSample
    ? `Campione insufficiente: ${overall.closedTrades} trade chiusi, minimo ${SCORECARD_MIN_CLOSED_TRADES}. I rapporti restano non disponibili.`
    : "Campione sufficiente per i rapporti del tear sheet.";
  return {
    contractVersion: SCORECARD_CONTRACT,
    paperOnly: true,
    liveOrder: null,
    fromUtc,
    toUtc,
    logPath: input.logPath,
    minClosedTrades: SCORECARD_MIN_CLOSED_TRADES,
    overall,
    instruments,
    note
  };
}

function metric(value: string | null): string {
  return value ?? "non disponibile";
}

function sliceLines(slice: ScorecardSlice): string[] {
  return [
    `${slice.instrumentId}: decisioni ${slice.decisions}, trade chiusi ${slice.closedTrades}`,
    `  PnL paper ${slice.pnlUsd} USD, rendimento ${metric(slice.returnRate)}`,
    `  Stare fermi ${slice.flatReturn}; hold BTC a pari esposizione ${metric(slice.holdBtcEqualExposure)} (BTC ${metric(slice.holdBtcReturn)})`,
    `  Eccesso vs fermo ${metric(slice.excessVsFlat)}; eccesso vs hold BTC ${metric(slice.excessVsHoldBtc)}`,
    `  Sharpe ${metric(slice.tearSheet.sharpe)}, Sortino ${metric(slice.tearSheet.sortino)}, Calmar ${metric(slice.tearSheet.calmar)}`,
    `  Drawdown ${slice.tearSheet.maxDrawdown}, win rate ${metric(slice.tearSheet.winRate)}, profit factor ${metric(slice.tearSheet.profitFactor)}, esposizione ${metric(slice.exposure)}`
  ];
}

export function formatShadowScorecardItalian(scorecard: ShadowScorecard): string {
  const lines = [
    "Scorecard shadow Mehy, solo paper. Nessun ordine reale.",
    `Periodo: ${scorecard.fromUtc} → ${scorecard.toUtc}`,
    `Log: ${scorecard.logPath}`,
    scorecard.note,
    "",
    "Complessivo",
    ...sliceLines(scorecard.overall)
  ];
  for (const slice of scorecard.instruments) {
    lines.push("", slice.instrumentId, ...sliceLines(slice).slice(1));
  }
  if (!scorecard.instruments.length) {
    lines.push("", "Nessuna decisione paper nel periodo. I benchmark restano non disponibili.");
  }
  return `${lines.join("\n")}\n`;
}
