import { replayTape } from "./replay.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

const result = replayTape(buildSyntheticTape());
process.stdout.write(`${JSON.stringify({
  contractVersion: result.contractVersion,
  execution: result.execution,
  paperOnly: result.paperOnly,
  metrics: result.metrics,
  journalCount: result.journal.length,
  orders: result.orders
}, null, 2)}\n`);
