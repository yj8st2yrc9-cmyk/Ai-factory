import { randomUUID } from "node:crypto";

export type MotionEngine = "remotion" | "motion-canvas" | "manim" | "browser-canvas";
export type MotionOutputFormat = "mp4" | "webm" | "gif" | "png-sequence";
export type MotionQualityProfile = "preview" | "standard" | "high";
export type MotionJobStatus = "queued" | "rendering" | "completed" | "failed" | "cancelled";

export interface MotionJobRequest {
  projectId: string;
  engine: MotionEngine;
  outputFormat: MotionOutputFormat;
  qualityProfile: MotionQualityProfile;
  inputAssetIds?: string[];
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  maxOutputBytes?: number;
}

export interface MotionArtifact {
  artifactId: string;
  outputFormat: MotionOutputFormat;
  bytes: number;
  mimeType: string;
  completedAt: string;
  storage: "local";
}

export interface MotionRenderJob {
  jobId: string;
  projectId: string;
  engine: MotionEngine;
  outputFormat: MotionOutputFormat;
  qualityProfile: MotionQualityProfile;
  inputAssetIds: string[];
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  estimatedFrames: number;
  maxOutputBytes: number;
  costClass: "zero_cost_local";
  status: MotionJobStatus;
  attempts: number;
  workerId?: string;
  leaseExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
  artifact?: MotionArtifact;
  errorCode?: string;
}

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
const MAX_DIMENSION = 3840;
const MAX_FPS = 60;
const MAX_DURATION_SECONDS = 300;
const MAX_ESTIMATED_FRAMES = 18_000;
const DEFAULT_MAX_OUTPUT_BYTES = 500 * 1024 * 1024;
const MAX_INPUT_ASSETS = 32;
const MAX_QUEUE_SIZE = 100;
const MAX_ATTEMPTS = 2;

function assertId(value: string, field: string): void {
  if (!ID_PATTERN.test(value)) throw new Error(`Invalid ${field}`);
}

function assertTimestamp(value: string): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new Error("Invalid timestamp");
  return parsed;
}

export function validateMotionJobRequest(request: MotionJobRequest): Omit<MotionRenderJob,
  "jobId" | "status" | "attempts" | "createdAt" | "updatedAt" | "workerId" | "leaseExpiresAt" | "artifact" | "errorCode"
> {
  assertId(request.projectId, "projectId");
  if (!["remotion", "motion-canvas", "manim", "browser-canvas"].includes(request.engine)) throw new Error("Unsupported render engine");
  if (!["mp4", "webm", "gif", "png-sequence"].includes(request.outputFormat)) throw new Error("Unsupported output format");
  if (!["preview", "standard", "high"].includes(request.qualityProfile)) throw new Error("Unsupported quality profile");
  const inputAssetIds = request.inputAssetIds ?? [];
  if (inputAssetIds.length > MAX_INPUT_ASSETS) throw new Error("Too many input assets");
  for (const id of inputAssetIds) assertId(id, "inputAssetId");
  if (!Number.isInteger(request.width) || request.width < 1 || request.width > MAX_DIMENSION) throw new Error("Width must be between 1 and 3840");
  if (!Number.isInteger(request.height) || request.height < 1 || request.height > MAX_DIMENSION) throw new Error("Height must be between 1 and 3840");
  if (!Number.isInteger(request.fps) || request.fps < 1 || request.fps > MAX_FPS) throw new Error("FPS must be between 1 and 60");
  if (!Number.isFinite(request.durationSeconds) || request.durationSeconds <= 0 || request.durationSeconds > MAX_DURATION_SECONDS) throw new Error("Duration must be greater than 0 and at most 300 seconds");
  const estimatedFrames = Math.ceil(request.durationSeconds * request.fps);
  if (estimatedFrames > MAX_ESTIMATED_FRAMES) throw new Error("Render exceeds the 18000-frame safety limit");
  const maxOutputBytes = request.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > DEFAULT_MAX_OUTPUT_BYTES) {
    throw new Error("maxOutputBytes must be between 1 byte and 500 MiB");
  }
  return {
    projectId: request.projectId,
    engine: request.engine,
    outputFormat: request.outputFormat,
    qualityProfile: request.qualityProfile,
    inputAssetIds: [...inputAssetIds],
    width: request.width,
    height: request.height,
    fps: request.fps,
    durationSeconds: request.durationSeconds,
    estimatedFrames,
    maxOutputBytes,
    costClass: "zero_cost_local"
  };
}

/**
 * Bounded, process-local job ledger. It deliberately performs no network or disk
 * I/O; a durable/remote store must be added as a separate explicitly approved adapter.
 */
export class InMemoryMotionJobStore {
  private readonly jobs = new Map<string, MotionRenderJob>();

  createJob(request: MotionJobRequest, now = new Date().toISOString()): MotionRenderJob {
    const createdAt = new Date(assertTimestamp(now)).toISOString();
    if ([...this.jobs.values()].filter(job => job.status === "queued" || job.status === "rendering").length >= MAX_QUEUE_SIZE) {
      throw new Error("Motion render queue is full");
    }
    const normalized = validateMotionJobRequest(request);
    const job: MotionRenderJob = {
      jobId: randomUUID(),
      ...normalized,
      status: "queued",
      attempts: 0,
      createdAt,
      updatedAt: createdAt
    };
    this.jobs.set(job.jobId, job);
    return structuredClone(job);
  }

  getJob(jobId: string): MotionRenderJob | undefined {
    const job = this.jobs.get(jobId);
    return job ? structuredClone(job) : undefined;
  }

  listJobs(): MotionRenderJob[] {
    return [...this.jobs.values()]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.jobId.localeCompare(b.jobId))
      .map(job => structuredClone(job));
  }

  claimNext(workerId: string, supportedEngines: MotionEngine[], now = new Date().toISOString(), leaseMs = 60_000): MotionRenderJob | undefined {
    assertId(workerId, "workerId");
    const nowMs = assertTimestamp(now);
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 5_000 || leaseMs > 10 * 60_000) throw new Error("Lease must be between 5 seconds and 10 minutes");
    const job = [...this.jobs.values()].find(item => item.status === "queued" && supportedEngines.includes(item.engine));
    if (!job) return undefined;
    job.status = "rendering";
    job.workerId = workerId;
    job.leaseExpiresAt = new Date(nowMs + leaseMs).toISOString();
    job.attempts += 1;
    job.updatedAt = new Date(nowMs).toISOString();
    return structuredClone(job);
  }

  heartbeat(jobId: string, workerId: string, now = new Date().toISOString(), leaseMs = 60_000): MotionRenderJob {
    const job = this.requireOwnedJob(jobId, workerId);
    const nowMs = assertTimestamp(now);
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 5_000 || leaseMs > 10 * 60_000) throw new Error("Lease must be between 5 seconds and 10 minutes");
    if (job.leaseExpiresAt && Date.parse(job.leaseExpiresAt) <= nowMs) throw new Error("Render lease has expired");
    job.leaseExpiresAt = new Date(nowMs + leaseMs).toISOString();
    job.updatedAt = new Date(nowMs).toISOString();
    return structuredClone(job);
  }

  complete(jobId: string, workerId: string, artifact: MotionArtifact, now = new Date().toISOString()): MotionRenderJob {
    const job = this.requireOwnedJob(jobId, workerId);
    const nowMs = assertTimestamp(now);
    if (job.leaseExpiresAt && Date.parse(job.leaseExpiresAt) <= nowMs) throw new Error("Render lease has expired");
    assertId(artifact.artifactId, "artifactId");
    if (!Number.isSafeInteger(artifact.bytes) || artifact.bytes < 1 || artifact.bytes > job.maxOutputBytes) throw new Error("Artifact exceeds the job output-size limit");
    if (artifact.outputFormat !== job.outputFormat) throw new Error("Artifact format does not match the job");
    const expectedMime = ({
      mp4: "video/mp4",
      webm: "video/webm",
      gif: "image/gif",
      "png-sequence": "application/x-directory"
    } as const)[job.outputFormat];
    if (artifact.mimeType !== expectedMime) throw new Error("Artifact MIME type does not match the output format");
    if (artifact.storage !== "local") throw new Error("The first motion worker only accepts local artifacts");
    const completedAt = new Date(nowMs).toISOString();
    job.status = "completed";
    job.artifact = { ...artifact, completedAt };
    delete job.workerId;
    delete job.leaseExpiresAt;
    job.updatedAt = completedAt;
    return structuredClone(job);
  }

  fail(jobId: string, workerId: string, errorCode: string, now = new Date().toISOString()): MotionRenderJob {
    const job = this.requireOwnedJob(jobId, workerId);
    if (!/^[A-Z0-9_]{2,64}$/.test(errorCode)) throw new Error("Invalid error code");
    job.status = "failed";
    job.errorCode = errorCode;
    job.updatedAt = new Date(assertTimestamp(now)).toISOString();
    delete job.workerId;
    delete job.leaseExpiresAt;
    return structuredClone(job);
  }

  requeueExpired(now = new Date().toISOString()): MotionRenderJob[] {
    const nowMs = assertTimestamp(now);
    const changed: MotionRenderJob[] = [];
    for (const job of this.jobs.values()) {
      if (job.status !== "rendering" || !job.leaseExpiresAt || Date.parse(job.leaseExpiresAt) > nowMs) continue;
      delete job.workerId;
      delete job.leaseExpiresAt;
      job.updatedAt = new Date(nowMs).toISOString();
      if (job.attempts < MAX_ATTEMPTS) {
        job.status = "queued";
      } else {
        job.status = "failed";
        job.errorCode = "WORKER_LEASE_EXPIRED";
      }
      changed.push(structuredClone(job));
    }
    return changed;
  }

  cancel(jobId: string, now = new Date().toISOString()): MotionRenderJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error("Motion job not found");
    if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") throw new Error("Terminal motion job cannot be cancelled");
    job.status = "cancelled";
    job.updatedAt = new Date(assertTimestamp(now)).toISOString();
    delete job.workerId;
    delete job.leaseExpiresAt;
    return structuredClone(job);
  }

  private requireOwnedJob(jobId: string, workerId: string): MotionRenderJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error("Motion job not found");
    if (job.status !== "rendering" || job.workerId !== workerId) throw new Error("Worker does not own this active render lease");
    return job;
  }
}
