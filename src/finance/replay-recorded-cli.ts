import { loadCompactWindowFixture } from "./tape-archive.js";
import { replayRecordedWindow } from "./window-replay.js";

const path = process.argv[2] ?? "src/finance/fixtures/kraken-radar-window.json.gz";
const report = replayRecordedWindow(loadCompactWindowFixture(path));
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
