import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runMehyBrain } from "./brain.js";
import { isFeedStale } from "./feeds.js";
import {
  createFixtureFeeds,
  parseBlsCpi,
  parseEcbCsv,
  parseGdeltArticles,
  parseLlamaCoin,
  parseSecCompanyFacts,
  parseTreasuryBillRate
} from "./live-feeds.js";
import { fetchPublicFeedText, clearFeedHttpCache } from "./feed-http.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

const fixture = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures/feed-snapshots.json"), "utf8"));

test("offline fixtures parse public feed shapes without network", () => {
  const sec = parseSecCompanyFacts({
    facts: {
      "us-gaap": {
        Revenues: { units: { USD: [{ val: 10, filed: "2026-11-01", form: "10-K" }] } },
        NetIncomeLoss: { units: { USD: [{ val: 2, filed: "2026-11-01", form: "10-K" }] } }
      }
    }
  }, "AAPL", "https://data.sec.gov/example", "2026-12-31T00:00:00.000Z");
  assert.equal(sec?.revenueUsd, "10");
  assert.equal(parseTreasuryBillRate({ data: [{ record_date: "2026-11-30", security_desc: "Treasury Bills", avg_interest_rate_amt: "4.101" }] })?.rate, "4.101");
  assert.equal(parseEcbCsv("TIME_PERIOD,OBS_VALUE\n2026-12-31,1.0585")?.value, "1.0585");
  assert.equal(parseBlsCpi({ Results: { series: [{ data: [{ year: "2026", period: "M11", value: "336.040" }] }] } })?.value, "336.040");
  assert.equal(parseGdeltArticles({ articles: [{}, {}] })?.postCount, 2);
  assert.equal(parseLlamaCoin({ coins: { "coingecko:bitcoin": { price: 1, timestamp: 1798742123 } } }, "coingecko:bitcoin")?.price, "1");
});

test("specialists use fixture feeds and stale values are blocked", () => {
  const feeds = createFixtureFeeds(fixture);
  const tape = buildSyntheticTape();
  const asOf = tape.events[tape.events.length - 1].timestampUtc;
  const decision = runMehyBrain({ tape, asOfUtc: asOf, feeds });
  assert.match(decision.opinions.find(item => item.specialist === "MACRO")?.statement ?? "", /BCE 2.00/);
  assert.match(decision.opinions.find(item => item.specialist === "SHILL")?.statement ?? "", /7 articoli/);
  assert.match(decision.opinions.find(item => item.specialist === "RUG")?.statement ?? "", /sconosciuti/);
  assert.equal(decision.feeds.macro, "ready");
  assert.equal(decision.feeds.social, "ready");
  assert.equal(decision.feeds.chain, "ready");
  assert.equal(feeds.fundamental.read("AAPL", "2026-12-31T18:40:00.000Z")?.revenueUsd, "1000000000");
  assert.equal(isFeedStale("2026-01-01T00:00:00.000Z", asOf, 2 * 24 * 60 * 60_000), true);
  const stale = createFixtureFeeds({
    ...fixture,
    social: [{ ...fixture.social[0], observedAtUtc: "2026-01-01T00:00:00.000Z" }]
  });
  const staleDecision = runMehyBrain({ tape, asOfUtc: asOf, feeds: stale });
  assert.equal(staleDecision.opinions.find(item => item.specialist === "SHILL")?.stance, "abstain");
});

test("feed HTTP refuses a host outside the allowlist", async () => {
  clearFeedHttpCache();
  await assert.rejects(
    () => fetchPublicFeedText("https://example.com/secret", { fetchImpl: async () => new Response("no") }),
    /allowlisted/
  );
});
