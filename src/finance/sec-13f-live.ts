import { fetchPublicFeedText, type FeedHttpOptions } from "./feed-http.js";
import {
  parseInformationTable,
  readInstitutionalSignal,
  TRACKED_13F_FILERS,
  type Filing13F,
  type InstitutionalReading
} from "./sec-13f.js";

const EQUITY_CUSIP: Record<string, string> = {
  AAPL: "037833100"
};

interface Submissions {
  filings?: {
    recent?: {
      form?: string[];
      filingDate?: string[];
      accessionNumber?: string[];
      reportDate?: string[];
    };
  };
}

async function loadFiling(cik: string, filer: string, index: number, http: FeedHttpOptions): Promise<Filing13F | null> {
  const submissions = JSON.parse((await fetchPublicFeedText(`https://data.sec.gov/submissions/CIK${cik}.json`, http)).body) as Submissions;
  const recent = submissions.filings?.recent;
  if (!recent?.form) return null;
  const hits = recent.form
    .map((form, position) => ({ form, position }))
    .filter(item => item.form === "13F-HR");
  const hit = hits[index];
  if (!hit) return null;
  const accession = recent.accessionNumber?.[hit.position];
  const filedAt = recent.filingDate?.[hit.position];
  const reportDate = recent.reportDate?.[hit.position];
  if (!accession || !filedAt || !reportDate) return null;
  const cikNumber = String(Number(cik));
  const folder = accession.replaceAll("-", "");
  const indexJson = JSON.parse((await fetchPublicFeedText(`https://www.sec.gov/Archives/edgar/data/${cikNumber}/${folder}/index.json`, http)).body) as {
    directory?: { item?: Array<{ name?: string }> };
  };
  const table = indexJson.directory?.item?.map(item => item.name ?? "").find(name => name.endsWith(".xml") && name !== "primary_doc.xml");
  if (!table) return null;
  const xml = (await fetchPublicFeedText(`https://www.sec.gov/Archives/edgar/data/${cikNumber}/${folder}/${table}`, http)).body;
  return { filer, cik, reportDate, filedAt, holdings: parseInformationTable(xml) };
}

export async function loadInstitutional13F(instrumentId: string, asOfUtc: string, http: FeedHttpOptions = {}): Promise<InstitutionalReading> {
  const ticker = instrumentId.replace(/-USD$/, "");
  const cusip = EQUITY_CUSIP[ticker] ?? null;
  if (!cusip) {
    return readInstitutionalSignal({ instrumentId, cusip: null, asOfUtc, current: [], previous: [] });
  }
  const current: Filing13F[] = [];
  const previous: Filing13F[] = [];
  for (const filer of TRACKED_13F_FILERS) {
    try {
      const latest = await loadFiling(filer.cik, filer.name, 0, http);
      const prior = await loadFiling(filer.cik, filer.name, 1, http);
      if (latest) current.push(latest);
      if (prior) previous.push(prior);
    } catch {
      // Missing filer stays out of the signal. It does not invent holdings.
    }
  }
  return readInstitutionalSignal({ instrumentId, cusip, asOfUtc, current, previous });
}
