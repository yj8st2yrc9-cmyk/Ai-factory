export interface TearSheet {
  sharpe: string | null;
  sortino: string | null;
  calmar: string | null;
  maxDrawdown: string;
  winRate: string | null;
  profitFactor: string | null;
  exposure: string | null;
}

function ratio(numerator: number, denominator: number): string | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  return (numerator / denominator).toFixed(8);
}

export function buildTearSheet(input: {
  equity: readonly string[];
  closedPnls: readonly string[];
  barsInPosition: number;
  bars: number;
  maxDrawdown: string;
}): TearSheet {
  const returns: number[] = [];
  for (let index = 1; index < input.equity.length; index += 1) {
    const previous = Number(input.equity[index - 1]);
    const current = Number(input.equity[index]);
    if (previous > 0) returns.push(current / previous - 1);
  }
  const mean = returns.length ? returns.reduce((sum, value) => sum + value, 0) / returns.length : 0;
  const variance = returns.length > 1
    ? returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1)
    : 0;
  const downside = returns.filter(value => value < 0);
  const downVar = downside.length
    ? downside.reduce((sum, value) => sum + value ** 2, 0) / downside.length
    : 0;
  const wins = input.closedPnls.filter(value => Number(value) > 0);
  const losses = input.closedPnls.filter(value => Number(value) < 0);
  const grossWin = wins.reduce((sum, value) => sum + Number(value), 0);
  const grossLoss = Math.abs(losses.reduce((sum, value) => sum + Number(value), 0));
  const totalReturn = input.equity.length >= 2 && Number(input.equity[0]) > 0
    ? Number(input.equity.at(-1)) / Number(input.equity[0]) - 1
    : 0;
  return {
    sharpe: variance > 0 ? ratio(mean, Math.sqrt(variance)) : null,
    sortino: downVar > 0 ? ratio(mean, Math.sqrt(downVar)) : null,
    calmar: Number(input.maxDrawdown) > 0 ? ratio(totalReturn, Number(input.maxDrawdown)) : null,
    maxDrawdown: input.maxDrawdown,
    winRate: input.closedPnls.length ? ratio(wins.length, input.closedPnls.length) : null,
    profitFactor: grossLoss > 0 ? ratio(grossWin, grossLoss) : wins.length ? "inf" : null,
    exposure: input.bars > 0 ? ratio(input.barsInPosition, input.bars) : null
  };
}
