export const TRACKED_13F_FILERS = [
  { name: "Berkshire Hathaway", cik: "0001067983" },
  { name: "Baupost Group", cik: "0001061768" },
  { name: "Duquesne Family Office", cik: "0001536411" },
  { name: "Dalal Street", cik: "0001549575" }
] as const;

export const FORM_13F_MAX_AGE_DAYS = 140;
export const FORM_13F_LAG_LABEL = "segnale lento: il 13F arriva fino a 45 giorni dopo la fine del trimestre";

export interface Holding13F {
  cusip: string;
  issuer: string;
  shares: number;
  valueUsd: number;
}

export interface Filing13F {
  filer: string;
  cik: string;
  reportDate: string;
  filedAt: string;
  holdings: Holding13F[];
}

export type HoldingChange = "new" | "added" | "trimmed" | "exited" | "unchanged";

export interface HoldingDiff {
  cusip: string;
  issuer: string;
  change: HoldingChange;
  previousShares: number;
  currentShares: number;
  weight: string | null;
}

export interface InstitutionalMove {
  filer: string;
  change: HoldingChange;
  weight: string | null;
  filedAt: string;
  reportDate: string;
}

export interface InstitutionalReading {
  instrumentId: string;
  status: "ready" | "non disponibile";
  lagLabel: string;
  freshness: string;
  moves: InstitutionalMove[];
  confidence: "raises" | "lowers" | "neutral" | "non disponibile";
  reason: string;
}

function tag(block: string, name: string): string | null {
  const match = block.match(new RegExp(`<${name}>([^<]*)</${name}>`, "i"));
  return match ? match[1].trim() : null;
}

/** Parse a 13F INFORMATION TABLE. Duplicate CUSIP rows are summed. */
export function parseInformationTable(xml: string): Holding13F[] {
  const blocks = xml.match(/<infoTable[\s\S]*?<\/infoTable>/gi) ?? [];
  const byCusip = new Map<string, Holding13F>();
  for (const block of blocks) {
    const cusip = tag(block, "cusip");
    const issuer = tag(block, "nameOfIssuer");
    const shares = Number(tag(block, "sshPrnamt"));
    const valueUsd = Number(tag(block, "value"));
    if (!cusip || !issuer || !Number.isFinite(shares) || !Number.isFinite(valueUsd)) continue;
    const current = byCusip.get(cusip);
    if (current) {
      current.shares += shares;
      current.valueUsd += valueUsd;
    } else {
      byCusip.set(cusip, { cusip, issuer, shares, valueUsd });
    }
  }
  return [...byCusip.values()];
}

export function diffHoldings(previous: Holding13F[], current: Holding13F[]): HoldingDiff[] {
  const prev = new Map(previous.map(item => [item.cusip, item]));
  const now = new Map(current.map(item => [item.cusip, item]));
  const total = current.reduce((sum, item) => sum + item.valueUsd, 0);
  const cusips = new Set([...prev.keys(), ...now.keys()]);
  return [...cusips].map(cusip => {
    const before = prev.get(cusip);
    const after = now.get(cusip);
    const previousShares = before?.shares ?? 0;
    const currentShares = after?.shares ?? 0;
    let change: HoldingChange = "unchanged";
    if (previousShares === 0 && currentShares > 0) change = "new";
    else if (previousShares > 0 && currentShares === 0) change = "exited";
    else if (currentShares > previousShares) change = "added";
    else if (currentShares < previousShares) change = "trimmed";
    return {
      cusip,
      issuer: after?.issuer ?? before?.issuer ?? cusip,
      change,
      previousShares,
      currentShares,
      weight: after && total > 0 ? (after.valueUsd / total).toFixed(6) : null
    };
  });
}

export function filingAgeDays(filedAt: string, asOfUtc: string): number | null {
  const filed = Date.parse(filedAt);
  const asOf = Date.parse(asOfUtc);
  if (!Number.isFinite(filed) || !Number.isFinite(asOf)) return null;
  return (asOf - filed) / 86_400_000;
}

export function readInstitutionalSignal(input: {
  instrumentId: string;
  cusip: string | null;
  asOfUtc: string;
  current: Filing13F[];
  previous: Filing13F[];
}): InstitutionalReading {
  const lagLabel = FORM_13F_LAG_LABEL;
  if (!input.cusip || input.current.length === 0) {
    return {
      instrumentId: input.instrumentId,
      status: "non disponibile",
      lagLabel,
      freshness: "non disponibile",
      moves: [],
      confidence: "non disponibile",
      reason: "Filing 13F mancante o strumento non mappato"
    };
  }
  const moves: InstitutionalMove[] = [];
  for (const filing of input.current) {
    const age = filingAgeDays(filing.filedAt, input.asOfUtc);
    if (age === null || age < 0 || age > FORM_13F_MAX_AGE_DAYS) continue;
    const prior = input.previous.find(item => item.cik === filing.cik);
    if (!prior) continue;
    const diff = diffHoldings(prior.holdings, filing.holdings).find(item => item.cusip === input.cusip);
    if (!diff || diff.change === "unchanged") continue;
    moves.push({
      filer: filing.filer,
      change: diff.change,
      weight: diff.weight,
      filedAt: filing.filedAt,
      reportDate: filing.reportDate
    });
  }
  if (!moves.length && input.current.every(filing => {
    const age = filingAgeDays(filing.filedAt, input.asOfUtc);
    return age === null || age > FORM_13F_MAX_AGE_DAYS;
  })) {
    return {
      instrumentId: input.instrumentId,
      status: "non disponibile",
      lagLabel,
      freshness: "stantio",
      moves: [],
      confidence: "non disponibile",
      reason: "Filing 13F stantio"
    };
  }
  const raised = moves.filter(move => move.change === "new" || move.change === "added").length;
  const lowered = moves.filter(move => move.change === "exited" || move.change === "trimmed").length;
  const confidence = raised >= 2 && raised > lowered ? "raises" : lowered >= 2 && lowered > raised ? "lowers" : "neutral";
  const newest = input.current.map(item => item.filedAt).sort().at(-1) ?? null;
  return {
    instrumentId: input.instrumentId,
    status: "ready",
    lagLabel,
    freshness: newest ? `depositato ${newest}` : "non disponibile",
    moves,
    confidence,
    reason: confidence === "raises"
      ? "Più investitori tracciati hanno aumentato o aperto la posizione. Non è un segnale di ingresso."
      : confidence === "lowers"
        ? "Più investitori tracciati hanno ridotto o chiuso la posizione. Non è un segnale di uscita."
        : "Nessun movimento concorde tra gli investitori tracciati."
  };
}
