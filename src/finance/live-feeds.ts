import {
  isFeedStale,
  type ChainIntegrityFeed,
  type ChainIntegritySnapshot,
  type FundamentalFeed,
  type FundamentalSnapshot,
  type MacroFeed,
  type MacroSnapshot,
  type MehyFeeds,
  type SocialFeed,
  type SocialSnapshot
} from "./feeds.js";
import { fetchPublicFeedText, type FeedHttpOptions } from "./feed-http.js";

const DAY_MS = 24 * 60 * 60_000;

const CRYPTO_IDS: Record<string, string> = {
  "BTC-USD": "coingecko:bitcoin",
  "ETH-USD": "coingecko:ethereum",
  "SOL-USD": "coingecko:solana",
  "DOGE-USD": "coingecko:dogecoin",
  "PEPE-USD": "coingecko:pepe",
  "BONK-USD": "coingecko:bonk",
  "WIF-USD": "coingecko:dogwifcoin",
  "SYN-BTC": "coingecko:bitcoin"
};

const SOCIAL_QUERY: Record<string, string> = {
  "BTC-USD": "bitcoin",
  "ETH-USD": "ethereum",
  "SOL-USD": "solana",
  "DOGE-USD": "dogecoin",
  "PEPE-USD": "pepe coin",
  "BONK-USD": "bonk coin",
  "WIF-USD": "dogwifhat",
  "SYN-BTC": "bitcoin"
};

function latestFact(units: Record<string, Array<{ end?: string; val?: number; form?: string; filed?: string }>> | undefined): { value: string; observedAtUtc: string; form: string | null } | null {
  const rows = units?.USD ?? [];
  const usable = rows.filter(row => typeof row.val === "number" && row.filed);
  usable.sort((left, right) => String(right.filed).localeCompare(String(left.filed)));
  const row = usable[0];
  if (!row || typeof row.val !== "number" || !row.filed) return null;
  return { value: String(row.val), observedAtUtc: `${row.filed}T00:00:00.000Z`, form: row.form ?? null };
}

export function parseSecCompanyFacts(payload: unknown, instrumentId: string, sourceUrl: string, retrievedAtUtc: string): FundamentalSnapshot | null {
  if (!payload || typeof payload !== "object") return null;
  const facts = (payload as { facts?: { "us-gaap"?: Record<string, { units?: Record<string, Array<{ end?: string; val?: number; form?: string; filed?: string }>> }> } }).facts?.["us-gaap"];
  if (!facts) return null;
  const revenue = latestFact(facts.RevenueFromContractWithCustomerExcludingAssessedTax?.units)
    ?? latestFact(facts.Revenues?.units)
    ?? latestFact(facts.SalesRevenueNet?.units);
  const earnings = latestFact(facts.NetIncomeLoss?.units);
  const assets = latestFact(facts.Assets?.units);
  const liabilities = latestFact(facts.Liabilities?.units);
  const cash = latestFact(facts.CashAndCashEquivalentsAtCarryingValue?.units)
    ?? latestFact(facts.Cash?.units);
  if (!revenue && !earnings) return null;
  const observedAtUtc = [revenue?.observedAtUtc, earnings?.observedAtUtc, assets?.observedAtUtc, liabilities?.observedAtUtc, cash?.observedAtUtc].filter(Boolean).sort().at(-1) as string;
  return {
    instrumentId,
    asOfUtc: observedAtUtc,
    source: "sec.edgar.companyfacts",
    sourceUrl,
    observedAtUtc,
    retrievedAtUtc,
    revenueUsd: revenue?.value ?? null,
    earningsUsd: earnings?.value ?? null,
    latestForm: revenue?.form ?? earnings?.form ?? null,
    assetsUsd: assets?.value ?? null,
    liabilitiesUsd: liabilities?.value ?? null,
    cashUsd: cash?.value ?? null
  };
}

export function parseTreasuryBillRate(payload: unknown): { rate: string; observedAtUtc: string } | null {
  const row = (payload as { data?: Array<{ record_date?: string; avg_interest_rate_amt?: string; security_desc?: string }> }).data
    ?.find(item => item.security_desc === "Treasury Bills") ?? (payload as { data?: Array<{ record_date?: string; avg_interest_rate_amt?: string }> }).data?.[0];
  if (!row?.record_date || !row.avg_interest_rate_amt) return null;
  return { rate: row.avg_interest_rate_amt, observedAtUtc: `${row.record_date}T00:00:00.000Z` };
}

export function parseEcbCsv(csv: string): { value: string; observedAtUtc: string } | null {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const header = lines[0].split(",");
  const timeIdx = header.indexOf("TIME_PERIOD");
  const valueIdx = header.indexOf("OBS_VALUE");
  const row = lines[lines.length - 1].split(",");
  if (timeIdx < 0 || valueIdx < 0 || !row[timeIdx] || !row[valueIdx]) return null;
  const period = row[timeIdx];
  const observedAtUtc = period.length === 10 ? `${period}T00:00:00.000Z` : `${period}-01T00:00:00.000Z`;
  return { value: row[valueIdx], observedAtUtc };
}

export function parseBlsCpi(payload: unknown): { value: string; observedAtUtc: string; period: string } | null {
  const row = (payload as { Results?: { series?: Array<{ data?: Array<{ year?: string; period?: string; value?: string }> }> } }).Results?.series?.[0]?.data?.[0];
  if (!row?.year || !row.period || !row.value) return null;
  const month = row.period.startsWith("M") ? row.period.slice(1) : "01";
  return { value: row.value, observedAtUtc: `${row.year}-${month}-01T00:00:00.000Z`, period: `${row.year}-${row.period}` };
}

export function parseGdeltArticles(payload: unknown): { postCount: number; tone: string | null } | null {
  const articles = (payload as { articles?: unknown[] }).articles;
  if (!Array.isArray(articles)) return null;
  return { postCount: articles.length, tone: null };
}

export function parseLlamaCoin(payload: unknown, key: string): { price: string; observedAtUtc: string } | null {
  const coin = (payload as { coins?: Record<string, { price?: number; timestamp?: number }> }).coins?.[key];
  if (!coin || typeof coin.price !== "number" || typeof coin.timestamp !== "number") return null;
  return { price: String(coin.price), observedAtUtc: new Date(coin.timestamp * 1000).toISOString() };
}

function memoryFundamental(snapshot: FundamentalSnapshot | null, reason: string): FundamentalFeed {
  return {
    id: snapshot ? "fundamental.sec-edgar" : "fundamental.unavailable",
    status: snapshot ? "ready" : "unavailable",
    reason,
    read(instrumentId, asOfUtc) {
      if (!snapshot || snapshot.instrumentId !== instrumentId) return null;
      if (isFeedStale(snapshot.observedAtUtc, asOfUtc, 400 * DAY_MS)) return null;
      return snapshot;
    }
  };
}

function memoryMacro(snapshot: MacroSnapshot | null, reason: string): MacroFeed {
  return {
    id: snapshot ? "macro.public-composite" : "macro.unavailable",
    status: snapshot ? "ready" : "unavailable",
    reason,
    read(asOfUtc) {
      if (!snapshot) return null;
      if (isFeedStale(snapshot.observedAtUtc, asOfUtc, 45 * DAY_MS)) return null;
      return snapshot;
    }
  };
}

function memorySocial(snapshots: Map<string, SocialSnapshot>, reason: string, ready: boolean): SocialFeed {
  return {
    id: ready ? "social.gdelt" : "social.unavailable",
    status: ready ? "ready" : "unavailable",
    reason,
    read(instrumentId, asOfUtc) {
      const snapshot = snapshots.get(instrumentId);
      if (!snapshot) return null;
      if (isFeedStale(snapshot.observedAtUtc, asOfUtc, 2 * DAY_MS)) return null;
      return snapshot;
    }
  };
}

function memoryChain(snapshots: Map<string, ChainIntegritySnapshot>, reason: string, ready: boolean): ChainIntegrityFeed {
  return {
    id: ready ? "chain.defillama" : "chain.unavailable",
    status: ready ? "ready" : "unavailable",
    reason,
    read(instrumentId, asOfUtc) {
      const snapshot = snapshots.get(instrumentId);
      if (!snapshot) return null;
      if (isFeedStale(snapshot.observedAtUtc, asOfUtc, 2 * DAY_MS)) return null;
      return snapshot;
    }
  };
}

export function createFixtureFeeds(fixture: {
  fundamental?: FundamentalSnapshot | null;
  macro?: MacroSnapshot | null;
  social?: SocialSnapshot[];
  chain?: ChainIntegritySnapshot[];
}): MehyFeeds {
  return {
    fundamental: memoryFundamental(fixture.fundamental ?? null, fixture.fundamental ? "Fixture SEC snapshot" : "No filing fixture"),
    macro: memoryMacro(fixture.macro ?? null, fixture.macro ? "Fixture macro snapshot" : "No macro fixture"),
    social: memorySocial(new Map((fixture.social ?? []).map(item => [item.instrumentId, item])), fixture.social?.length ? "Fixture GDELT snapshot" : "No social fixture", Boolean(fixture.social?.length)),
    chain: memoryChain(new Map((fixture.chain ?? []).map(item => [item.instrumentId, item])), fixture.chain?.length ? "Fixture DefiLlama snapshot" : "No chain fixture", Boolean(fixture.chain?.length))
  };
}

async function loadSecSnapshot(instrumentId: string, http: FeedHttpOptions): Promise<FundamentalSnapshot | null> {
  const ticker = instrumentId.replace(/-USD$/, "");
  if (CRYPTO_IDS[instrumentId] || ticker === instrumentId && instrumentId.includes("-")) return null;
  if (!/^[A-Z.]{1,8}$/.test(ticker)) return null;
  const tickers = JSON.parse((await fetchPublicFeedText("https://www.sec.gov/files/company_tickers.json", http)).body) as Record<string, { cik_str: number; ticker: string }>;
  const match = Object.values(tickers).find(item => item.ticker === ticker);
  if (!match) return null;
  const cik = String(match.cik_str).padStart(10, "0");
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`;
  const fetched = await fetchPublicFeedText(url, http);
  return parseSecCompanyFacts(JSON.parse(fetched.body), instrumentId, url, fetched.retrievedAtUtc);
}

async function loadMacroSnapshot(http: FeedHttpOptions): Promise<MacroSnapshot | null> {
  const retrievedAtUtc = new Date().toISOString();
  let treasury: { rate: string; observedAtUtc: string } | null = null;
  let ecbRate: { value: string; observedAtUtc: string } | null = null;
  let fx: { value: string; observedAtUtc: string } | null = null;
  let cpi: { value: string; observedAtUtc: string; period: string } | null = null;
  const errors: string[] = [];

  try {
    const url = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?sort=-record_date&page%5Bsize%5D=8";
    treasury = parseTreasuryBillRate(JSON.parse((await fetchPublicFeedText(url, http)).body));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "treasury failed");
  }
  try {
    const url = "https://data-api.ecb.europa.eu/service/data/FM/B.U2.EUR.4F.KR.DFR.LEV?lastNObservations=1&format=csvdata";
    ecbRate = parseEcbCsv((await fetchPublicFeedText(url, http)).body);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "ecb rate failed");
  }
  try {
    const url = "https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=1&format=csvdata";
    fx = parseEcbCsv((await fetchPublicFeedText(url, http)).body);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "ecb fx failed");
  }
  try {
    const url = "https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0";
    cpi = parseBlsCpi(JSON.parse((await fetchPublicFeedText(url, http)).body));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "bls failed");
  }

  if (!treasury && !ecbRate && !fx && !cpi) return null;
  const observedAtUtc = [treasury?.observedAtUtc, ecbRate?.observedAtUtc, fx?.observedAtUtc, cpi?.observedAtUtc]
    .filter((item): item is string => Boolean(item))
    .sort()
    .at(-1) as string;
  return {
    asOfUtc: observedAtUtc,
    source: "treasury+ecb+bls",
    sourceUrl: "https://api.fiscaldata.treasury.gov/ | https://data-api.ecb.europa.eu/ | https://api.bls.gov/publicAPI/v1/",
    observedAtUtc,
    retrievedAtUtc,
    policyRate: ecbRate?.value ?? treasury?.rate ?? null,
    nextEvent: cpi ? `CPI ${cpi.period}` : null,
    treasuryBillRate: treasury?.rate ?? null,
    ecbDepositRate: ecbRate?.value ?? null,
    usdPerEur: fx?.value ?? null,
    cpiIndex: cpi?.value ?? null
  };
}

async function loadSocialSnapshots(instrumentIds: string[], http: FeedHttpOptions): Promise<{ snapshots: Map<string, SocialSnapshot>; error: string | null }> {
  const snapshots = new Map<string, SocialSnapshot>();
  let error: string | null = null;
  for (const instrumentId of instrumentIds) {
    const query = SOCIAL_QUERY[instrumentId];
    if (!query) continue;
    const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=artlist&maxrecords=25&format=json&timespan=1d`;
    try {
      const fetched = await fetchPublicFeedText(url, http);
      const parsed = parseGdeltArticles(JSON.parse(fetched.body));
      if (!parsed) continue;
      snapshots.set(instrumentId, {
        instrumentId,
        asOfUtc: fetched.retrievedAtUtc,
        source: "gdelt.doc.v2",
        sourceUrl: url,
        observedAtUtc: fetched.retrievedAtUtc,
        retrievedAtUtc: fetched.retrievedAtUtc,
        postCount: parsed.postCount,
        campaignSuspected: null,
        tone: parsed.tone
      });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "gdelt failed";
      break;
    }
  }
  return { snapshots, error };
}

async function loadChainSnapshots(instrumentIds: string[], http: FeedHttpOptions): Promise<Map<string, ChainIntegritySnapshot>> {
  const snapshots = new Map<string, ChainIntegritySnapshot>();
  for (const instrumentId of instrumentIds) {
    const coin = CRYPTO_IDS[instrumentId];
    if (!coin) continue;
    const url = `https://coins.llama.fi/prices/current/${coin}`;
    const fetched = await fetchPublicFeedText(url, http);
    const parsed = parseLlamaCoin(JSON.parse(fetched.body), coin);
    if (!parsed) continue;
    snapshots.set(instrumentId, {
      instrumentId,
      asOfUtc: parsed.observedAtUtc,
      source: "defillama.coins",
      sourceUrl: url,
      observedAtUtc: parsed.observedAtUtc,
      retrievedAtUtc: fetched.retrievedAtUtc,
      lpLocked: null,
      devSupplyShare: null,
      topHolderCluster: null,
      mintAuthorityRevoked: null,
      freezeAuthorityRevoked: null,
      top10HolderShare: null,
      tvlUsd: null,
      poolCount: null
    });
  }
  return snapshots;
}

export async function loadLiveMehyFeeds(options: FeedHttpOptions & { equityTicker?: string; instrumentIds?: string[] } = {}): Promise<MehyFeeds> {
  const instrumentIds = options.instrumentIds ?? ["SYN-BTC", "BTC-USD", "ETH-USD", "SOL-USD", "DOGE-USD", "PEPE-USD", "BONK-USD", "WIF-USD"];
  let fundamental: FundamentalSnapshot | null = null;
  let fundamentalReason = "SEC EDGAR unavailable";
  try {
    fundamental = await loadSecSnapshot(options.equityTicker ?? "AAPL", options);
    fundamentalReason = fundamental ? "SEC EDGAR companyfacts" : "No SEC mapping for this instrument";
  } catch (error) {
    fundamentalReason = error instanceof Error ? error.message : "SEC EDGAR failed";
  }

  let macro: MacroSnapshot | null = null;
  let macroReason = "Macro sources unavailable";
  try {
    macro = await loadMacroSnapshot(options);
    macroReason = macro ? "Treasury, ECB and BLS public APIs" : "Macro sources returned no usable observation";
  } catch (error) {
    macroReason = error instanceof Error ? error.message : "Macro load failed";
  }

  const social = await loadSocialSnapshots(instrumentIds, options);
  let chainSnapshots = new Map<string, ChainIntegritySnapshot>();
  let chainReason = "DefiLlama unavailable";
  try {
    chainSnapshots = await loadChainSnapshots(instrumentIds, options);
    chainReason = chainSnapshots.size ? "DefiLlama public coin prices; LP lock and holder cluster remain unavailable" : "DefiLlama returned no coin snapshot";
  } catch (error) {
    chainReason = error instanceof Error ? error.message : "DefiLlama failed";
  }

  return {
    fundamental: memoryFundamental(fundamental, fundamentalReason),
    macro: memoryMacro(macro, macroReason),
    social: memorySocial(social.snapshots, social.snapshots.size ? "GDELT DOC 2.0" : "GDELT non raggiungibile", social.snapshots.size > 0),
    chain: memoryChain(chainSnapshots, chainReason, chainSnapshots.size > 0)
  };
}
