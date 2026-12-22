import { randomUUID } from "node:crypto";
import { renderRemotionJob } from "./motion-remotion.js";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { MotionArtifact, MotionEngine, MotionRenderJob } from "./motion-jobs.js";

export interface MotionWorkerOptions {
  apiUrl: string;
  apiToken: string;
  workerId: string;
  outputDirectory: string;
  pollIntervalMs?: number;
  remotionWorkspace?: string;
}

const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=",
  "base64"
);

async function requestJson<T>(url: string, token: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000)
  });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Motion API returned HTTP ${response.status}`);
  return payload;
}

async function renderFixture(job: MotionRenderJob, outputDirectory: string): Promise<MotionArtifact> {
  if (job.engine !== "browser-canvas" || job.outputFormat !== "png-sequence") {
    throw new Error("FIXTURE_ENGINE_UNSUPPORTED");
  }
  const artifactId = `motion-${randomUUID()}`;
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(join(outputDirectory, `${artifactId}.png`), ONE_PIXEL_PNG, { flag: "wx" });
  return {
    artifactId,
    outputFormat: "png-sequence",
    bytes: ONE_PIXEL_PNG.byteLength,
    mimeType: "application/x-directory",
    completedAt: new Date().toISOString(),
    storage: "local"
  };
}

/** Executes one poll/claim/render/report cycle; safe to embed in a supervisor. */
export async function runMotionWorkerCycle(options: MotionWorkerOptions): Promise<"idle" | "completed" | "failed"> {
  const base = options.apiUrl.replace(/\/$/, "");
  const claim = await requestJson<{ job: MotionRenderJob | null }>(
    `${base}/api/motion/claim`, options.apiToken, "POST",
    { workerId: options.workerId, supportedEngines: ["browser-canvas", "remotion"] satisfies MotionEngine[] }
  );
  if (!claim.job) return "idle";
  const job = claim.job;
  try {
    const artifact = job.engine === "remotion"
      ? await renderRemotionJob(job, {
          workspaceDirectory: resolve(options.remotionWorkspace ?? "./motion-workspaces/remotion"),
          outputDirectory: resolve(options.outputDirectory),
          onHeartbeat: async () => {
            await requestJson(
              `${base}/api/motion/jobs/${encodeURIComponent(job.jobId)}/heartbeat`,
              options.apiToken, "POST", { workerId: options.workerId, leaseMs: 600_000 }
            );
          }
        })
      : await renderFixture(job, resolve(options.outputDirectory));
    await requestJson(
      `${base}/api/motion/jobs/${encodeURIComponent(job.jobId)}/complete`,
      options.apiToken, "POST", { workerId: options.workerId, artifact }
    );
    return "completed";
  } catch (error) {
    const errorCode = error instanceof Error && /^[A-Z0-9_]{2,64}$/.test(error.message)
      ? error.message
      : "FIXTURE_RENDER_FAILED";
    await requestJson(
      `${base}/api/motion/jobs/${encodeURIComponent(job.jobId)}/fail`,
      options.apiToken, "POST", { workerId: options.workerId, errorCode }
    );
    return "failed";
  }
}

export async function startMotionWorker(options: MotionWorkerOptions, signal?: AbortSignal): Promise<void> {
  const interval = options.pollIntervalMs ?? 3_000;
  if (!Number.isInteger(interval) || interval < 250 || interval > 60_000) throw new Error("pollIntervalMs must be between 250 and 60000");
  while (!signal?.aborted) {
    try {
      await runMotionWorkerCycle(options);
    } catch (error) {
      process.stderr.write(`[motion-worker] ${error instanceof Error ? error.message : "unknown error"}\\n`);
    }
    if (!signal?.aborted) {
      await new Promise<void>(resolveDelay => {
        const timer = setTimeout(resolveDelay, interval);
        signal?.addEventListener("abort", () => { clearTimeout(timer); resolveDelay(); }, { once: true });
      });
    }
  }
}
