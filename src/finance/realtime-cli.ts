import { runRealtimeLoop } from "./realtime-engine.js";

const instruments = (process.argv.find(argument => argument.startsWith("--strumenti="))?.slice("--strumenti=".length) ?? "BTC-USD")
  .split(",")
  .map(item => item.trim())
  .filter(Boolean);
const intervalMs = Number(process.argv.find(argument => argument.startsWith("--intervallo-ms="))?.slice("--intervallo-ms=".length) ?? "5000");

await runRealtimeLoop({ instruments, intervalMs });
