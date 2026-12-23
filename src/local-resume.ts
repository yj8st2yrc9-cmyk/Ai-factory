import type { ArtifactRecord } from "./meta-decision.js";
import type { TaskEventRecord } from "./task-store.js";
import { selectValidArtifacts, validateArtifactSet } from "./validation.js";

export class LocalResumeError extends Error {
  readonly statusCode: 404 | 409 | 503;
  constructor(status: 404 | 409 | 503, code: string) {
    super(code);
    this.statusCode = status;
  }
}

export interface LocalResume {
  originalRequest: string;
  context: string[];
  provenance: {
    sourceTaskId: string;
    sourceEventId: string;
    reusedArtifactIds: string[];
    invalidArtifacts: number;
    truncated: boolean;
  };
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** Reuse only validated proposals. Old tool outputs, reviews and credentials are never replayed. */
export function prepareLocalResume(taskId: string, events: TaskEventRecord[]): LocalResume {
  const last = events.at(-1);
  if (!last) throw new LocalResumeError(404, "TASK_NOT_FOUND");
  if (events.some(event => event.taskId !== taskId) || events[0].type !== "task_created" ||
      events.slice(1).some(event => event.type === "task_created")) {
    throw new LocalResumeError(409, "INVALID_TASK_HISTORY");
  }
  const generation = object(object(last.payload).phaseStatuses).generation;
  const incomplete = last.type === "task_interrupted" || last.type === "task_failed" ||
    (last.type === "task_completed" && (generation === "partial" || generation === "failed"));
  if (!incomplete) throw new LocalResumeError(409, "TASK_NOT_RESUMABLE");
  const brief = object(object(events[0].payload).brief);
  const originalRequest = brief.originalRequest;
  if (brief.taskId !== taskId || typeof originalRequest !== "string" || !originalRequest.trim() ||
      originalRequest.length > 30_000 || /\[REDACTED(?:_KEY|_CONTENT)?\]/i.test(originalRequest)) {
    throw new LocalResumeError(409, "TASK_REQUEST_NOT_RECOVERABLE");
  }

  // The aggregate events supersede individual checkpoints. Never count both.
  const aggregate = [...events].reverse().find(event => event.type === "improvement_results_recorded" || event.type === "generation_results_recorded");
  const payload = object(aggregate?.payload);
  const records = !aggregate
    ? events.filter(event => event.type === "generation_checkpoint").map(event => object(event.payload).artifact)
    : aggregate.type === "improvement_results_recorded" ? payload.artifacts : payload.originalArtifacts;
  if (!Array.isArray(records)) throw new LocalResumeError(409, "INVALID_TASK_ARTIFACTS");

  const artifacts = records as ArtifactRecord[];
  const validation = validateArtifactSet(artifacts);
  const selected = new Map<string, ArtifactRecord>();
  for (const artifact of selectValidArtifacts(artifacts, validation)) {
    if (!selected.has(artifact.agent) || artifact.phase === "improvement") selected.set(artifact.agent, artifact);
  }

  // Share a fixed prompt budget among contributors. The originals stay intact.
  const proposals = [...selected.values()].slice(0, 8);
  const limit = Math.floor(12_000 / Math.max(1, proposals.length));
  const context = proposals.map(item => JSON.stringify({
    id: item.id, phase: item.phase, content: item.content.slice(0, limit), truncated: item.content.length > limit
  }));
  return {
    originalRequest, context,
    provenance: {
      sourceTaskId: taskId, sourceEventId: last.id,
      reusedArtifactIds: proposals.map(item => item.id),
      invalidArtifacts: validation.invalid,
      truncated: selected.size > proposals.length || proposals.some(item => item.content.length > limit)
    }
  };
}
