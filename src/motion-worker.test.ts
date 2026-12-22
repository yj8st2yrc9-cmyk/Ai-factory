import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";

const token = { authorization: "Bearer motion-token" };
const pngJob = {
  projectId: "demo-project", engine: "browser-canvas", outputFormat: "png-sequence",
  qualityProfile: "preview", width: 1, height: 1, fps: 1, durationSeconds: 1
};

test("motion job API requires auth and validates job requests", async () => {
  const app = createApp({ apiToken: "motion-token", logger: false });
  try {
    assert.equal((await app.inject({ method: "POST", url: "/api/motion/jobs", payload: pngJob })).statusCode, 401);
    const invalid = await app.inject({ method: "POST", url: "/api/motion/jobs", headers: token, payload: { ...pngJob, width: 9000 } });
    assert.equal(invalid.statusCode, 400);
    const created = await app.inject({ method: "POST", url: "/api/motion/jobs", headers: token, payload: pngJob });
    assert.equal(created.statusCode, 201);
    assert.equal(created.json().job.status, "queued");
  } finally { await app.close(); }
});

test("separate worker can claim and complete a local fixture job", async () => {
  const app = createApp({ apiToken: "motion-token", logger: false });
  try {
    const created = await app.inject({ method: "POST", url: "/api/motion/jobs", headers: token, payload: pngJob });
    const jobId = created.json().job.jobId as string;
    const claim = await app.inject({
      method: "POST", url: "/api/motion/claim", headers: token,
      payload: { workerId: "fixture-worker", supportedEngines: ["browser-canvas"] }
    });
    assert.equal(claim.json().job.jobId, jobId);
    const complete = await app.inject({
      method: "POST", url: `/api/motion/jobs/${jobId}/complete`, headers: token,
      payload: { workerId: "fixture-worker", artifact: {
        artifactId: "motion-artifact-1", outputFormat: "png-sequence", bytes: 68,
        mimeType: "application/x-directory", completedAt: "ignored", storage: "local"
      } }
    });
    assert.equal(complete.statusCode, 200);
    assert.equal(complete.json().job.status, "completed");
    const fetched = await app.inject({ method: "GET", url: `/api/motion/jobs/${jobId}`, headers: token });
    assert.equal(fetched.json().job.status, "completed");
  } finally { await app.close(); }
});


test("Remotion jobs can be queued and claimed by a Remotion-capable worker", async () => {
  const app = createApp({ apiToken: "motion-token", logger: false });
  try {
    const created = await app.inject({
      method: "POST", url: "/api/motion/jobs", headers: token,
      payload: {
        projectId: "demo-remotion", engine: "remotion", outputFormat: "mp4",
        qualityProfile: "preview", width: 1280, height: 720, fps: 30, durationSeconds: 5
      }
    });
    assert.equal(created.statusCode, 201);
    const claim = await app.inject({
      method: "POST", url: "/api/motion/claim", headers: token,
      payload: { workerId: "remotion-worker", supportedEngines: ["remotion"] }
    });
    assert.equal(claim.statusCode, 200);
    assert.equal(claim.json().job.engine, "remotion");
    assert.equal(claim.json().job.estimatedFrames, 150);
  } finally { await app.close(); }
});
