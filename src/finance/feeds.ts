export type FeedStatus = "unavailable" | "ready";

export interface FeedProvenance {
  source: string;
  sourceUrl: string;
  observedAtUtc: string;
  retrievedAtUtc: string;
}

export interface FundamentalSnapshot extends FeedProvenance {
  instrumentId: string;
  asOfUtc: string;
  revenueUsd: string | null;
  earningsUsd: string | null;
  latestForm: string | null;
  assetsUsd?: string | null;
  liabilitiesUsd?: string | null;
  cashUsd?: string | null;
}

export interface MacroSnapshot extends FeedProvenance {
  asOfUtc: string;
  policyRate: string | null;
  nextEvent: string | null;
  treasuryBillRate: string | null;
  ecbDepositRate: string | null;
  usdPerEur: string | null;
  cpiIndex: string | null;
}

export interface SocialSnapshot extends FeedProvenance {
  instrumentId: string;
  asOfUtc: string;
  postCount: number | null;
  campaignSuspected: boolean | null;
  tone: string | null;
}

export interface ChainIntegritySnapshot extends FeedProvenance {
  instrumentId: string;
  asOfUtc: string;
  lpLocked: boolean | null;
  devSupplyShare: string | null;
  topHolderCluster: string | null;
  mintAuthorityRevoked: boolean | null;
  freezeAuthorityRevoked: boolean | null;
  top10HolderShare: string | null;
  tvlUsd: string | null;
  poolCount: number | null;
}

export function isFeedStale(observedAtUtc: string, asOfUtc: string, maxAgeMs: number): boolean {
  const observed = Date.parse(observedAtUtc);
  const asOf = Date.parse(asOfUtc);
  if (!Number.isFinite(observed) || !Number.isFinite(asOf)) return true;
  return asOf - observed > maxAgeMs;
}

export interface FundamentalFeed {
  id: string;
  status: FeedStatus;
  reason: string;
  read(instrumentId: string, asOfUtc: string): FundamentalSnapshot | null;
}

export interface MacroFeed {
  id: string;
  status: FeedStatus;
  reason: string;
  read(asOfUtc: string): MacroSnapshot | null;
}

export interface SocialFeed {
  id: string;
  status: FeedStatus;
  reason: string;
  read(instrumentId: string, asOfUtc: string): SocialSnapshot | null;
}

export interface ChainIntegrityFeed {
  id: string;
  status: FeedStatus;
  reason: string;
  read(instrumentId: string, asOfUtc: string): ChainIntegritySnapshot | null;
}

export interface MehyFeeds {
  fundamental: FundamentalFeed;
  macro: MacroFeed;
  social: SocialFeed;
  chain: ChainIntegrityFeed;
}

export const UNAVAILABLE_FUNDAMENTAL_FEED: FundamentalFeed = {
  id: "fundamental.unavailable",
  status: "unavailable",
  reason: "No filing or statement feed is attached.",
  read: () => null
};

export const UNAVAILABLE_MACRO_FEED: MacroFeed = {
  id: "macro.unavailable",
  status: "unavailable",
  reason: "No macro calendar or rates feed is attached.",
  read: () => null
};

export const UNAVAILABLE_SOCIAL_FEED: SocialFeed = {
  id: "social.unavailable",
  status: "unavailable",
  reason: "No social or news corpus is attached.",
  read: () => null
};

export const UNAVAILABLE_CHAIN_FEED: ChainIntegrityFeed = {
  id: "chain.unavailable",
  status: "unavailable",
  reason: "No chain integrity feed is attached.",
  read: () => null
};

export const DEFAULT_MEHY_FEEDS: MehyFeeds = {
  fundamental: UNAVAILABLE_FUNDAMENTAL_FEED,
  macro: UNAVAILABLE_MACRO_FEED,
  social: UNAVAILABLE_SOCIAL_FEED,
  chain: UNAVAILABLE_CHAIN_FEED
};
