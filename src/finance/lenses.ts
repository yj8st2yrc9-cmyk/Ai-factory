import type { FundamentalSnapshot } from "./feeds.js";
import type { IndicatorReading } from "./indicators.js";

export interface InvestorLens {
  name: "valore" | "crescita" | "tecnica" | "sentiment";
  stance: "favorevole" | "contrario" | "neutrale" | "non disponibile";
  note: string;
}

export function readInvestorLenses(input: {
  fundamental: FundamentalSnapshot | null;
  indicators: IndicatorReading;
  socialPosts: number | null;
}): InvestorLens[] {
  const revenue = input.fundamental?.revenueUsd ?? null;
  const earnings = input.fundamental?.earningsUsd ?? null;
  const value: InvestorLens = !revenue || !earnings
    ? { name: "valore", stance: "non disponibile", note: "Ricavi o utili SEC non disponibili." }
    : Number(earnings) > 0 && Number(revenue) > 0
      ? { name: "valore", stance: "favorevole", note: `Utili ${earnings} su ricavi ${revenue}.` }
      : { name: "valore", stance: "contrario", note: "Utili non positivi sui dati SEC." };
  const growth: InvestorLens = !revenue
    ? { name: "crescita", stance: "non disponibile", note: "Ricavi SEC non disponibili." }
    : { name: "crescita", stance: "neutrale", note: `Ricavi osservati ${revenue}. La serie storica non è nel feed.` };
  const technical: InvestorLens = !input.indicators.rsi || !input.indicators.sma
    ? { name: "tecnica", stance: "non disponibile", note: "Indicatori insufficienti sul nastro." }
    : Number(input.indicators.rsi) < 70
      ? { name: "tecnica", stance: "favorevole", note: `RSI ${input.indicators.rsi}, SMA ${input.indicators.sma}.` }
      : { name: "tecnica", stance: "contrario", note: `RSI ${input.indicators.rsi} sopra 70.` };
  const sentiment: InvestorLens = input.socialPosts === null
    ? { name: "sentiment", stance: "non disponibile", note: "Conteggio social non disponibile." }
    : { name: "sentiment", stance: "neutrale", note: `${input.socialPosts} articoli osservati. Non è un segnale di acquisto.` };
  return [value, growth, technical, sentiment];
}
