export const SOLANA_MEME_MINTS: Record<string, string> = {
  "BONK-USD": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  "WIF-USD": "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"
};

export const RUG_MAX_AGE_MS = 15 * 60_000;
export const LP_LOCKED_SHARE_MIN = 0.8;

export interface HolderRow {
  owner: string;
  pct: number;
  tag: string | null;
}

export interface SolanaRugReading {
  mintAuthorityRevoked: boolean | null;
  freezeAuthorityRevoked: boolean | null;
  lpLocked: boolean | null;
  lpLockedShare: string | null;
  top10HolderShare: string | null;
  top10ExcludingVenues: string | null;
  observedAtUtc: string | null;
  source: string;
}

const holderHistory = new Map<string, Array<{ observedAtUtc: string; share: string }>>();

export function clearHolderHistory(): void {
  holderHistory.clear();
}

export function recordHolderShare(instrumentId: string, observedAtUtc: string, share: string): void {
  const rows = holderHistory.get(instrumentId) ?? [];
  if (rows.at(-1)?.observedAtUtc === observedAtUtc) return;
  rows.push({ observedAtUtc, share });
  holderHistory.set(instrumentId, rows);
}

export function holderShareChange(instrumentId: string, asOfUtc: string): string | null {
  const rows = (holderHistory.get(instrumentId) ?? []).filter(item => item.observedAtUtc < asOfUtc);
  if (rows.length < 2) return null;
  const previous = Number(rows.at(-2)?.share);
  const current = Number(rows.at(-1)?.share);
  if (!Number.isFinite(previous) || !Number.isFinite(current)) return null;
  return (current - previous).toFixed(6);
}

function authorityRevoked(value: unknown): boolean | null {
  if (value === null) return true;
  if (typeof value === "string" && value.length > 0) return false;
  if (value && typeof value === "object" && "status" in value) {
    const status = String((value as { status?: unknown }).status ?? "");
    if (status === "0") return true;
    if (status === "1") return false;
  }
  return null;
}

function venueTag(tag: string | null): boolean {
  if (!tag) return false;
  return /exchange|pool|amm|orca|raydium|meteora|binance|coinbase|kraken|okx/i.test(tag);
}

export function topHolderShare(holders: HolderRow[], excludeVenues: boolean): string | null {
  if (holders.length < 10) return null;
  const usable = excludeVenues ? holders.filter(holder => !venueTag(holder.tag)) : holders;
  if (usable.length < 10) return null;
  const share = usable.slice(0, 10).reduce((sum, holder) => sum + holder.pct, 0) / 100;
  return share.toFixed(6);
}

export function parseGoPlusSolana(payload: unknown, mint: string, observedAtUtc: string): SolanaRugReading | null {
  if (!payload || typeof payload !== "object") return null;
  const result = (payload as { result?: Record<string, unknown> }).result;
  const token = result?.[mint];
  if (!token || typeof token !== "object") return null;
  const row = token as Record<string, unknown>;
  const holders = Array.isArray(row.holders) ? row.holders.flatMap((item): HolderRow[] => {
    if (!item || typeof item !== "object") return [];
    const holder = item as Record<string, unknown>;
    const pct = Number(holder.percent);
    if (!Number.isFinite(pct)) return [];
    return [{ owner: String(holder.account ?? ""), pct: pct * 100, tag: typeof holder.tag === "string" ? holder.tag : null }];
  }) : [];
  return {
    mintAuthorityRevoked: authorityRevoked(row.mintable),
    freezeAuthorityRevoked: authorityRevoked(row.freezable),
    lpLocked: null,
    lpLockedShare: null,
    top10HolderShare: topHolderShare(holders, false),
    top10ExcludingVenues: topHolderShare(holders, true),
    observedAtUtc,
    source: "goplus.solana"
  };
}

export function parseRugCheck(payload: unknown, observedAtUtc: string): SolanaRugReading | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as Record<string, unknown>;
  const holders = Array.isArray(row.topHolders) ? row.topHolders.flatMap((item): HolderRow[] => {
    if (!item || typeof item !== "object") return [];
    const holder = item as Record<string, unknown>;
    const pct = Number(holder.pct);
    if (!Number.isFinite(pct)) return [];
    const owner = String(holder.owner ?? holder.address ?? "");
    const known = row.knownAccounts && typeof row.knownAccounts === "object"
      ? (row.knownAccounts as Record<string, { name?: string; type?: string }>)[owner]
      : undefined;
    const tag = known?.type ?? known?.name ?? null;
    return [{ owner, pct, tag }];
  }) : [];
  const liquidity = Number(row.totalMarketLiquidity);
  const lockers = row.lockers && typeof row.lockers === "object" ? Object.values(row.lockers as Record<string, { usdcLocked?: number }>) : [];
  const locked = lockers.reduce((sum, item) => sum + (Number(item.usdcLocked) || 0), 0);
  const share = Number.isFinite(liquidity) && liquidity > 0 ? locked / liquidity : null;
  return {
    mintAuthorityRevoked: authorityRevoked(row.mintAuthority ?? (row.token as { mintAuthority?: unknown } | undefined)?.mintAuthority),
    freezeAuthorityRevoked: authorityRevoked(row.freezeAuthority ?? (row.token as { freezeAuthority?: unknown } | undefined)?.freezeAuthority),
    lpLocked: share === null ? null : share >= LP_LOCKED_SHARE_MIN,
    lpLockedShare: share === null ? null : share.toFixed(6),
    top10HolderShare: topHolderShare(holders, false),
    top10ExcludingVenues: topHolderShare(holders, true),
    observedAtUtc,
    source: "rugcheck"
  };
}

/** Both sources must agree. A missing or stale field stays unknown and the meme rule still rejects. */
export function mergeSolanaRug(goplus: SolanaRugReading | null, rugcheck: SolanaRugReading | null, asOfUtc: string): SolanaRugReading | null {
  if (!goplus || !rugcheck) return null;
  const ages = [goplus.observedAtUtc, rugcheck.observedAtUtc].map(value => value ? Date.parse(asOfUtc) - Date.parse(value) : null);
  if (ages.some(age => age === null || !Number.isFinite(age) || age > RUG_MAX_AGE_MS || age < 0)) return null;
  const raw = [goplus.top10HolderShare, rugcheck.top10HolderShare].filter((value): value is string => value !== null);
  const stricter = raw.length === 2 ? (Number(raw[0]) >= Number(raw[1]) ? raw[0] : raw[1]) : null;
  return {
    mintAuthorityRevoked: goplus.mintAuthorityRevoked === true && rugcheck.mintAuthorityRevoked === true ? true : goplus.mintAuthorityRevoked === false || rugcheck.mintAuthorityRevoked === false ? false : null,
    freezeAuthorityRevoked: goplus.freezeAuthorityRevoked === true && rugcheck.freezeAuthorityRevoked === true ? true : goplus.freezeAuthorityRevoked === false || rugcheck.freezeAuthorityRevoked === false ? false : null,
    lpLocked: rugcheck.lpLocked,
    lpLockedShare: rugcheck.lpLockedShare,
    top10HolderShare: stricter,
    top10ExcludingVenues: goplus.top10ExcludingVenues ?? rugcheck.top10ExcludingVenues,
    observedAtUtc: rugcheck.observedAtUtc,
    source: "goplus.solana+rugcheck"
  };
}
