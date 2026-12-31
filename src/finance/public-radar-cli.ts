import { recordKrakenPublicTape } from "./kraken-tape.js";
import { loadLiveMehyFeeds } from "./live-feeds.js";
import { readRadarTab } from "./radar-report.js";
import { fetchKrakenReadOnly } from "./public-radar.js";

const liveTape = process.argv.includes("--live");
const liveFeeds = process.argv.includes("--live-feeds");
const tape = liveTape ? await recordKrakenPublicTape() : undefined;
const feeds = liveFeeds ? await loadLiveMehyFeeds() : undefined;
const radar = readRadarTab(tape, feeds);
const payload = liveTape
  ? { radar, liveTicker: await fetchKrakenReadOnly(), liveFeeds }
  : { radar, liveFeeds };

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
