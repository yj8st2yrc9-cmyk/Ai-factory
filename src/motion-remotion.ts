import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import type { MotionArtifact, MotionRenderJob } from "./motion-jobs.js";

export interface RemotionRenderOptions {
  workspaceDirectory: string;
  outputDirectory: string;
  timeoutMs?: number;
  onHeartbeat?: () => Promise<void>;
}

export interface RemotionCommand {
  executable: string;
  args: string[];
  cwd: string;
  outputPath: string;
  propsPath: string;
  artifactId: string;
}

export function buildRemotionCommand(job: MotionRenderJob, options: Pick<RemotionRenderOptions, "workspaceDirectory" | "outputDirectory">): RemotionCommand {
  if (job.engine !== "remotion") throw new Error("REMOTION_ENGINE_REQUIRED");
  if (job.outputFormat !== "mp4" && job.outputFormat !== "webm") throw new Error("REMOTION_OUTPUT_FORMAT_UNSUPPORTED");
  const workspace = resolve(options.workspaceDirectory);
  const outputDirectory = resolve(options.outputDirectory);
  const artifactId = `remotion-${randomUUID()}`;
  const extension = job.outputFormat === "mp4" ? "mp4" : "webm";
  const outputPath = join(outputDirectory, `${artifactId}.${extension}`);
  const propsPath = join(outputDirectory, `${artifactId}.props.json`);
  const codec = job.outputFormat === "mp4" ? "h264" : "vp8";
  const args = [
    "render", "src/index.tsx", "EffectoryIntro", outputPath,
    `--codec=${codec}`,
    `--width=${job.width}`,
    `--height=${job.height}`,
    `--fps=${job.fps}`,
    `--duration=${job.estimatedFrames}`,
    "--concurrency=2",
    "--log=error",
    `--props=${propsPath}`
  ];
  return {
    executable: join(workspace, "node_modules", ".bin", process.platform === "win32" ? "remotion.cmd" : "remotion"),
    args,
    cwd: workspace,
    outputPath,
    propsPath,
    artifactId
  };
}

export async function renderRemotionJob(job: MotionRenderJob, options: RemotionRenderOptions): Promise<MotionArtifact> {
  const command = buildRemotionCommand(job, options);
  if (!existsSync(command.executable)) throw new Error("REMOTION_NOT_INSTALLED");
  await mkdir(resolve(options.outputDirectory), { recursive: true });
  await writeFile(command.propsPath, JSON.stringify({
    title: "Effectory Motion Studio",
    subtitle: "Locally rendered with Remotion",
    project: job.projectId
  }), { flag: "wx" });

  const timeoutMs = options.timeoutMs ?? 8 * 60_000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 9 * 60_000) {
    throw new Error("REMOTION_TIMEOUT_INVALID");
  }

  await new Promise<void>((resolvePromise, rejectPromise) => {
    const child = spawn(command.executable, command.args, {
      cwd: command.cwd,
      env: { ...process.env, CI: "1" },
      stdio: ["ignore", "ignore", "pipe"],
      shell: process.platform === "win32"
    });
    let stderr = "";
    let settled = false;
    let heartbeatBusy = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      clearInterval(heartbeatTimer);
      if (error) rejectPromise(error);
      else resolvePromise();
    };
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-8_000);
    });
    child.once("error", error => finish(new Error(`REMOTION_PROCESS_ERROR: ${error.message}`)));
    child.once("close", code => {
      if (code === 0) finish();
      else finish(new Error(`REMOTION_RENDER_FAILED: exit=${code}; ${stderr.slice(-1_000)}`));
    });
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      finish(new Error("REMOTION_RENDER_TIMEOUT"));
    }, timeoutMs);
    const heartbeatTimer = setInterval(async () => {
      if (!options.onHeartbeat || heartbeatBusy || settled) return;
      heartbeatBusy = true;
      try {
        await options.onHeartbeat();
      } catch {
        child.kill("SIGTERM");
        finish(new Error("REMOTION_LEASE_HEARTBEAT_FAILED"));
      } finally {
        heartbeatBusy = false;
      }
    }, 30_000);
  });

  const file = await stat(command.outputPath);
  if (!file.isFile() || file.size < 1 || file.size > job.maxOutputBytes) {
    throw new Error("REMOTION_OUTPUT_SIZE_INVALID");
  }
  return {
    artifactId: command.artifactId,
    outputFormat: job.outputFormat,
    bytes: file.size,
    mimeType: job.outputFormat === "mp4" ? "video/mp4" : "video/webm",
    completedAt: new Date().toISOString(),
    storage: "local"
  };
}
