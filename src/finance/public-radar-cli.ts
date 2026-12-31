import { fetchKrakenReadOnly } from "./public-radar.js";

const report = await fetchKrakenReadOnly();
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
