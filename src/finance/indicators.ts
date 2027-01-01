import type { TapeQuote, TapeTrade } from "./market-tape.js";

export interface IndicatorReading {
  sma: string | null;
  ema: string | null;
  rsi: string | null;
  macd: string | null;
  macdSignal: string | null;
  macdHistogram: string | null;
  bollingerMid: string | null;
  bollingerUpper: string | null;
  bollingerLower: string | null;
  atr: string | null;
  vwap: string | null;
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  return mean(values.slice(-period));
}

function emaSeries(values: number[], period: number): number[] {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  let prev = mean(values.slice(0, period));
  if (prev === null) return [];
  const out = [prev];
  for (let index = period; index < values.length; index += 1) {
    prev = values[index] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

function rsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  let gain = 0;
  let loss = 0;
  for (let index = 1; index <= period; index += 1) {
    const delta = values[index] - values[index - 1];
    if (delta >= 0) gain += delta;
    else loss -= delta;
  }
  gain /= period;
  loss /= period;
  for (let index = period + 1; index < values.length; index += 1) {
    const delta = values[index] - values[index - 1];
    gain = (gain * (period - 1) + Math.max(delta, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-delta, 0)) / period;
  }
  if (loss === 0) return 100;
  const rs = gain / loss;
  return 100 - 100 / (1 + rs);
}

function stdev(values: number[]): number | null {
  if (values.length < 2) return null;
  const avg = mean(values);
  if (avg === null) return null;
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function text(value: number | null): string | null {
  return value === null || !Number.isFinite(value) ? null : value.toFixed(8);
}

export function readIndicators(trades: readonly TapeTrade[], quotes: readonly TapeQuote[]): IndicatorReading {
  const closes = trades.map(trade => Number(trade.price)).filter(value => Number.isFinite(value));
  const sma20 = sma(closes, 20) ?? sma(closes, Math.min(8, closes.length));
  const ema12 = emaSeries(closes, 12).at(-1) ?? emaSeries(closes, Math.min(8, closes.length)).at(-1) ?? null;
  const ema26 = emaSeries(closes, 26).at(-1) ?? null;
  const macdLine = ema12 !== null && ema26 !== null ? ema12 - ema26 : null;
  const macdSeries = emaSeries(closes, 12);
  const signal = macdSeries.length >= 9 ? emaSeries(macdSeries, 9).at(-1) ?? null : null;
  const window = closes.slice(-20);
  const mid = mean(window);
  const sigma = stdev(window);
  let atr: number | null = null;
  if (quotes.length >= 2) {
    const ranges: number[] = [];
    for (let index = 1; index < quotes.length; index += 1) {
      const high = Number(quotes[index].ask);
      const low = Number(quotes[index].bid);
      const prev = (Number(quotes[index - 1].ask) + Number(quotes[index - 1].bid)) / 2;
      ranges.push(Math.max(high - low, Math.abs(high - prev), Math.abs(low - prev)));
    }
    atr = mean(ranges.slice(-14));
  } else if (closes.length >= 2) {
    const ranges = closes.slice(1).map((price, index) => Math.abs(price - closes[index]));
    atr = mean(ranges.slice(-14));
  }
  let vwapNum = 0;
  let vwapDen = 0;
  for (const trade of trades) {
    const price = Number(trade.price);
    const size = Number(trade.size);
    if (price > 0 && size > 0) {
      vwapNum += price * size;
      vwapDen += size;
    }
  }
  return {
    sma: text(sma20),
    ema: text(ema12),
    rsi: text(rsi(closes)),
    macd: text(macdLine),
    macdSignal: text(signal),
    macdHistogram: macdLine !== null && signal !== null ? text(macdLine - signal) : null,
    bollingerMid: text(mid),
    bollingerUpper: mid !== null && sigma !== null ? text(mid + 2 * sigma) : null,
    bollingerLower: mid !== null && sigma !== null ? text(mid - 2 * sigma) : null,
    atr: text(atr),
    vwap: vwapDen > 0 ? text(vwapNum / vwapDen) : null
  };
}
