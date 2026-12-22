import test from "node:test";
import assert from "node:assert/strict";
import { buildRemotionCommand } from "./motion-remotion.js";
import type { MotionRenderJob } from "./motion-jobs.js";

const job: MotionRenderJob = {
  jobId: "job-123456",
  projectId: "effectory-demo",
  engine: "remotion",
  outputFormat: "mp4",
  qualityProfile: "preview",
  inputAssetIds: [],
  width: 1280,
  height: 720,
  fps: 30,
  durationSeconds: 5,
  estimatedFrames: 150,
  maxOutputBytes: 10_000_000,
  costClass: "zero_cost_local",
  status: "rendering",
  attempts: 1,
  workerId: "worker-1",
  createdAt: "2026-12-22T00:00:00.000Z",
  updatedAt: "2026-12-22T00:00:00.000Z"
};

test("builds a non-interactive bounded Remotion CLI command", () => {
  const command = buildRemotionCommand(job, {
    workspaceDirectory: "./motion-workspaces/remotion",
    outputDirectory: "./motion-output"
  });
  assert.equal(command.args[0], "render");
  assert.equal(command.args[1], "src/index.tsx");
  assert.equal(command.args[2], "EffectoryIntro");
  assert.ok(command.args.includes("--codec=h264"));
  assert.ok(command.args.includes("--width=1280"));
  assert.ok(command.args.includes("--height=720"));
  assert.ok(command.args.includes("--fps=30"));
  assert.ok(command.args.includes("--duration=150"));
  assert.ok(command.args.includes("--concurrency=2"));
  assert.ok(command.args.includes("--log=error"));
  assert.ok(command.outputPath.endsWith(".mp4"));
});

test("supports WebM and rejects unsupported formats or engines", () => {
  const webm = buildRemotionCommand({ ...job, outputFormat: "webm" }, {
    workspaceDirectory: "./motion-workspaces/remotion",
    outputDirectory: "./motion-output"
  });
  assert.ok(webm.args.includes("--codec=vp8"));
  assert.ok(webm.outputPath.endsWith(".webm"));
  assert.throws(() => buildRemotionCommand({ ...job, outputFormat: "gif" }, {
    workspaceDirectory: "./motion-workspaces/remotion",
    outputDirectory: "./motion-output"
  }), /OUTPUT_FORMAT_UNSUPPORTED/);
  assert.throws(() => buildRemotionCommand({ ...job, engine: "manim" }, {
    workspaceDirectory: "./motion-workspaces/remotion",
    outputDirectory: "./motion-output"
  }), /ENGINE_REQUIRED/);
});
