import { startMotionWorker } from "./motion-worker.js";

const apiUrl = process.env.MOTION_API_URL ?? "http://127.0.0.1:3000";
const apiToken = process.env.EFFECTORY_API_TOKEN ?? "";
const workerId = process.env.MOTION_WORKER_ID ?? `local-worker-${process.pid}`;
const outputDirectory = process.env.MOTION_OUTPUT_DIR ?? "./motion-output";
const remotionWorkspace = process.env.MOTION_REMOTION_WORKSPACE ?? "./motion-workspaces/remotion";
const pollIntervalMs = Number(process.env.MOTION_POLL_INTERVAL_MS ?? "3000");

if (!apiToken) {
  process.stderr.write("EFFECTORY_API_TOKEN is required; worker will not start.\\n");
  process.exit(1);
}

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

await startMotionWorker({ apiUrl, apiToken, workerId, outputDirectory, pollIntervalMs, remotionWorkspace }, controller.signal);
