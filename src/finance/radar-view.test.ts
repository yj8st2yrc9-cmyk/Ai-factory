import test from "node:test";
import assert from "node:assert/strict";
import { readRadarTab } from "./radar-report.js";
import { mapRadarScreen, renderRadarHtml } from "./radar-view.js";
import { createFixtureFeeds } from "./live-feeds.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

test("maps the Radar payload into an Italian read-only screen model", () => {
  const report = readRadarTab();
  const model = mapRadarScreen(report, report.tape.asOfUtc);
  assert.equal(model.banner, "Solo simulazione - nessun ordine reale");
  assert.equal(model.feedLabel, "Feed sintetici");
  assert.equal(model.instrumentId, "SYN-BTC");
  assert.equal(model.specialists.length, 12);
  assert.equal(model.freshness, "fresco");
  assert.equal(model.feeds[0]?.value, "non disponibile");
  assert.equal(model.feeds[1]?.freshness, "non disponibile");
  assert.equal(model.specialists.find(item => item.name === "MACRO")?.status, "non disponibile");
  assert.match(model.book, /bid /);
  assert.ok(model.journal.length > 0);
  assert.equal(report.orders.length, 0);
});

test("renders the Radar page without trade controls", () => {
  const fixture = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures/feed-snapshots.json"), "utf8"));
  const report = readRadarTab(undefined, createFixtureFeeds(fixture), "live");
  const html = renderRadarHtml(mapRadarScreen(report, report.tape.asOfUtc));
  assert.match(html, /Solo simulazione - nessun ordine reale/);
  assert.match(html, /Feed live/);
  assert.match(html, /SCOUT/);
  assert.match(html, /JOURNAL/);
  assert.match(html, /BCE 2.00/);
  assert.match(html, /non disponibile/);
  assert.match(html, /bid /);
  assert.doesNotMatch(html, /<button/i);
  assert.doesNotMatch(html, /compra|vendi|place order/i);
});
