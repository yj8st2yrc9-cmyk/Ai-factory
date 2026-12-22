import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryMotionJobStore, validateMotionJobRequest, type MotionJobRequest } from "./motion-jobs.js";

const request: MotionJobRequest = {
  projectId: "streetize-demo",
  engine: "remotion",
  outputFormat: "mp4",
  qualityProfile: "preview",
  inputAssetIds: ["asset-001"],
  width: 1280,
  height: 720,
  fps: 30,
  durationSeconds: 10
};

test("validates and normalizes a bounded local render request", () => {
  const result = validateMotionJobRequest(request);
  assert.equal(result.estimatedFrames, 300);
  assert.equal(result.costClass, "zero_cost_local");
  assert.equal(result.maxOutputBytes, 500 * 1024 * 1024);
});

test("rejects unsafe dimensions, frame counts, paths and oversized inputs", () => {
  assert.throws(() => validateMotionJobRequest({ ...request, width: 4096 }), /Width/);
  assert.throws(() => validateMotionJobRequest({ ...request, durationSeconds: 301 }), /Duration/);
  assert.throws(() => validateMotionJobRequest({ ...request, inputAssetIds: ["../secret"] }), /inputAssetId/);
  assert.throws(() => validateMotionJobRequest({ ...request, inputAssetIds: Array.from({ length: 33 }, (_, i) => `asset-${i}`) }), /Too many/);
  assert.throws(() => validateMotionJobRequest({ ...request, maxOutputBytes: 600 * 1024 * 1024 }), /maxOutputBytes/);
});

test("claims only supported queued jobs and enforces worker ownership", () => {
  const store = new InMemoryMotionJobStore();
  const job = store.createJob(request, "2026-12-22T10:00:00.000Z");
  assert.equal(store.claimNext("worker-a", ["manim"], "2026-12-22T10:00:01.000Z"), undefined);
  const claimed = store.claimNext("worker-a", ["remotion"], "2026-12-22T10:00:01.000Z");
  assert.equal(claimed?.jobId, job.jobId);
  assert.equal(claimed?.attempts, 1);
  assert.throws(() => store.complete(job.jobId, "worker-b", {
    artifactId: "artifact-01", outputFormat: "mp4", bytes: 100, mimeType: "video/mp4",
    completedAt: "2026-12-22T10:00:02.000Z", storage: "local"
  }, "2026-12-22T10:00:02.000Z"), /does not own/);
});

test("completes only a matching bounded local artifact", () => {
  const store = new InMemoryMotionJobStore();
  const job = store.createJob(request, "2026-12-22T10:00:00.000Z");
  store.claimNext("worker-a", ["remotion"], "2026-12-22T10:00:01.000Z");
  const complete = store.complete(job.jobId, "worker-a", {
    artifactId: "artifact-01", outputFormat: "mp4", bytes: 100, mimeType: "video/mp4",
    completedAt: "ignored", storage: "local"
  }, "2026-12-22T10:00:02.000Z");
  assert.equal(complete.status, "completed");
  assert.equal(complete.artifact?.completedAt, "2026-12-22T10:00:02.000Z");
  assert.throws(() => store.cancel(job.jobId), /Terminal/);
});

test("rejects expired leases and requeues only once before terminal failure", () => {
  const store = new InMemoryMotionJobStore();
  const job = store.createJob(request, "2026-12-22T10:00:00.000Z");
  store.claimNext("worker-a", ["remotion"], "2026-12-22T10:00:01.000Z", 5_000);
  const first = store.requeueExpired("2026-12-22T10:00:07.000Z");
  assert.equal(first[0].status, "queued");
  store.claimNext("worker-b", ["remotion"], "2026-12-22T10:00:08.000Z", 5_000);
  const second = store.requeueExpired("2026-12-22T10:00:14.000Z");
  assert.equal(second[0].status, "failed");
  assert.equal(second[0].errorCode, "WORKER_LEASE_EXPIRED");
  assert.equal(store.getJob(job.jobId)?.attempts, 2);
});

test("heartbeats extend only a live worker lease", () => {
  const store = new InMemoryMotionJobStore();
  const job = store.createJob(request, "2026-12-22T10:00:00.000Z");
  store.claimNext("worker-a", ["remotion"], "2026-12-22T10:00:01.000Z", 5_000);
  const extended = store.heartbeat(job.jobId, "worker-a", "2026-12-22T10:00:03.000Z", 10_000);
  assert.equal(extended.leaseExpiresAt, "2026-12-22T10:00:13.000Z");
  assert.throws(() => store.heartbeat(job.jobId, "worker-a", "2026-12-22T10:00:14.000Z"), /expired/);
});
