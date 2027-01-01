import { loadLiveMehyFeeds } from "./live-feeds.js";
import { loadLiveRadarTape } from "./live-radar-tape.js";
import { readRadarTab } from "./radar-report.js";
import { fetchKrakenReadOnly } from "./public-radar.js";

const liveTape = process.argv.includes("--live") || process.argv.includes("--live-feeds");
const liveFeeds = process.argv.includes("--live-feeds");
const instrumentFlag = process.argv.find(argument => argument.startsWith("--strumento="));
const instrumentId = instrumentFlag?.slice("--strumento=".length) || "BTC-USD";

if (!liveTape) {
  const radar = readRadarTab(undefined, undefined, "synthetic", instrumentId === "BTC-USD" ? undefined : instrumentId);
  process.stdout.write(`${JSON.stringify({ radar, liveFeeds: false }, null, 2)}\n`);
} else {
  const feeds = liveFeeds ? await loadLiveMehyFeeds() : undefined;
  const loaded = await loadLiveRadarTape(instrumentId);
  const radar = readRadarTab(loaded.tape, feeds, "live", instrumentId, {
    asOfUtc: loaded.asOfUtc,
    market: loaded.market
  });
  const payload = {
    radar,
    liveTicker: await fetchKrakenReadOnly(),
    liveFeeds
  };
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}
