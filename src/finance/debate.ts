export interface DebateSide {
  side: "BULL" | "BEAR";
  score: number;
  argument: string;
}

export interface DebateResult {
  bull: DebateSide;
  bear: DebateSide;
  winner: "BULL" | "BEAR" | "PAREGGIO";
  summary: string;
}

export function runDebate(input: {
  scoutOk: boolean;
  liquidityOk: boolean;
  momentum: string | null;
  rsi: string | null;
  rugOppose: boolean;
  memeBlocked: boolean;
  macdHistogram: string | null;
}): DebateResult {
  let bull = 0;
  let bear = 0;
  const bullNotes: string[] = [];
  const bearNotes: string[] = [];
  if (input.scoutOk) { bull += 1; bullNotes.push("nastro con timestamp e profondità"); }
  else { bear += 1; bearNotes.push("nastro incompleto"); }
  if (input.liquidityOk) { bull += 1; bullNotes.push("profondità sufficiente"); }
  else { bear += 1; bearNotes.push("profondità debole"); }
  if (input.momentum && Number(input.momentum) > 0) { bull += 1; bullNotes.push(`momentum ${input.momentum}`); }
  if (input.momentum && Number(input.momentum) < 0) { bear += 1; bearNotes.push(`momentum ${input.momentum}`); }
  if (input.rsi && Number(input.rsi) >= 70) { bear += 1; bearNotes.push(`RSI ${input.rsi} ipercomprato`); }
  if (input.rsi && Number(input.rsi) <= 30) { bull += 1; bullNotes.push(`RSI ${input.rsi} ipervenduto`); }
  if (input.macdHistogram && Number(input.macdHistogram) > 0) { bull += 1; bullNotes.push("MACD positivo"); }
  if (input.macdHistogram && Number(input.macdHistogram) < 0) { bear += 1; bearNotes.push("MACD negativo"); }
  if (input.rugOppose || input.memeBlocked) { bear += 2; bearNotes.push("RUG o universo meme bloccato"); }
  const winner = bull > bear ? "BULL" : bear > bull ? "BEAR" : "PAREGGIO";
  return {
    bull: { side: "BULL", score: bull, argument: bullNotes.join("; ") || "nessuna prova rialzista" },
    bear: { side: "BEAR", score: bear, argument: bearNotes.join("; ") || "nessuna prova ribassista" },
    winner,
    summary: `BULL ${bull} vs BEAR ${bear}: ${winner}.`
  };
}
