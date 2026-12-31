import { recordKrakenPublicTape } from "./kraken-tape.js";
import { readRadarTab } from "./radar-report.js";
import { fetchKrakenReadOnly } from "./public-radar.js";

const live = process.argv.includes("--live");
const radar = live ? readRadarTab(await recordKrakenPublicTape()) : readRadarTab();
const payload = live
  ? { radar, liveTicker: await fetchKrakenReadOnly() }
  : { radar };

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
