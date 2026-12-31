import { readRadarTab } from "./radar-report.js";
import { fetchKrakenReadOnly } from "./public-radar.js";

const live = process.argv.includes("--live");
const radar = readRadarTab();
const payload = live
  ? { radar, liveTape: await fetchKrakenReadOnly() }
  : { radar };

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
