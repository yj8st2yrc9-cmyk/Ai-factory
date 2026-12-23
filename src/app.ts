import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { config } from "./config.js";
import { checkApiAuthorization } from "./auth.js";
import { orchestrate } from "./orchestrator.js";
import { LocalResumeError, prepareLocalResume } from "./local-resume.js";
import { brains, listAgentProfiles, listUniversalRegistry } from "./registry.js";
import { planTask } from "./planner.js";
import { getTaskStore, type TaskStore } from "./task-store.js";
import type { ChatRequest } from "./types.js";
import { createOsintStore, type OsintCaseStore } from "./osint/persistence.js";
import { registerOsintRoutes } from "./osint/routes.js";
import { InMemoryMotionJobStore, type MotionArtifact, type MotionEngine, type MotionJobRequest } from "./motion-jobs.js";

export interface AppDependencies {
  apiToken?: string;
  taskStore?: TaskStore;
  plan?: typeof planTask;
  runOrchestration?: typeof orchestrate;
  logger?: boolean;
  motionJobStore?: InMemoryMotionJobStore;
  osintCaseStore?: OsintCaseStore;
}

/** Build an injectable Fastify app without binding a network port. */
export function createApp(dependencies: AppDependencies = {}) {
  const app = Fastify({ logger: dependencies.logger ?? true, bodyLimit: 1_000_000 });
  const apiToken = dependencies.apiToken ?? config.apiToken;
  const taskStore = dependencies.taskStore ?? getTaskStore();
  const runPlan = dependencies.plan ?? planTask;
  const runOrchestration = dependencies.runOrchestration ?? orchestrate;
  const motionJobStore = dependencies.motionJobStore ?? new InMemoryMotionJobStore();
  const osintCaseStore = dependencies.osintCaseStore ?? createOsintStore();

  async function requireApiToken(request: FastifyRequest, reply: FastifyReply) {
    const authorization = checkApiAuthorization(request.headers.authorization, apiToken);
    if (authorization === "not_configured") {
      return reply.code(503).send({ error: "API disabled: configure EFFECTORY_API_TOKEN on the server." });
    }
    if (authorization === "unauthorized") {
      return reply.code(401).send({ error: "Unauthorized" });
    }
  }

  app.get("/health", async () => ({ status: "ok", service: "effectory-ai-factory" }));

  app.post<{ Body: MotionJobRequest }>("/api/motion/jobs", { preHandler: requireApiToken }, async (request, reply) => {
    try {
      const job = motionJobStore.createJob(request.body);
      reply.header("cache-control", "no-store");
      return reply.code(201).send({ job });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "invalid motion job" });
    }
  });

  app.get<{ Params: { jobId: string } }>("/api/motion/jobs/:jobId", { preHandler: requireApiToken }, async (request, reply) => {
    const job = motionJobStore.getJob(request.params.jobId);
    if (!job) return reply.code(404).send({ error: "motion job not found" });
    reply.header("cache-control", "no-store");
    return { job };
  });

  app.post<{ Body: { workerId: string; supportedEngines: MotionEngine[] } }>("/api/motion/claim", { preHandler: requireApiToken }, async (request, reply) => {
    const body = request.body;
    const engines = ["remotion", "motion-canvas", "manim", "browser-canvas"];
    if (!body || typeof body.workerId !== "string" || !Array.isArray(body.supportedEngines) ||
        body.supportedEngines.length === 0 || body.supportedEngines.some(engine => !engines.includes(engine))) {
      return reply.code(400).send({ error: "workerId and supportedEngines are required" });
    }
    try {
      motionJobStore.requeueExpired();
      const job = motionJobStore.claimNext(body.workerId, body.supportedEngines);
      reply.header("cache-control", "no-store");
      return { job: job ?? null };
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "invalid worker claim" });
    }
  });

  app.post<{ Params: { jobId: string }; Body: { workerId: string; leaseMs?: number } }>("/api/motion/jobs/:jobId/heartbeat", { preHandler: requireApiToken }, async (request, reply) => {
    try {
      const job = motionJobStore.heartbeat(request.params.jobId, request.body.workerId, undefined, request.body.leaseMs);
      return { job };
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "heartbeat rejected" });
    }
  });

  app.post<{ Params: { jobId: string }; Body: { workerId: string; artifact: MotionArtifact } }>("/api/motion/jobs/:jobId/complete", { preHandler: requireApiToken }, async (request, reply) => {
    try {
      const job = motionJobStore.complete(request.params.jobId, request.body.workerId, request.body.artifact);
      return { job };
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "completion rejected" });
    }
  });

  app.post<{ Params: { jobId: string }; Body: { workerId: string; errorCode: string } }>("/api/motion/jobs/:jobId/fail", { preHandler: requireApiToken }, async (request, reply) => {
    try {
      const job = motionJobStore.fail(request.params.jobId, request.body.workerId, request.body.errorCode);
      return { job };
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "failure report rejected" });
    }
  });

  app.register(async scope => {
    scope.addHook("preHandler", requireApiToken);
    registerOsintRoutes(scope, osintCaseStore);
  }, { prefix: "/api/osint" });

  app.get("/api/agents", async () => ({ agents: listAgentProfiles() }));
  app.get("/api/brains", async () => ({ brains }));
  app.get("/api/registry", async () => ({
    policy: "zero_cost_only_no_paid_fallback",
    note: "Configured status does not prove availability, remaining quota, provider pricing, data region or retention. Unknown values remain explicit.",
    entries: listUniversalRegistry()
  }));

  app.post<{ Body: { message: string } }>("/api/plan", { preHandler: requireApiToken }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body.message !== "string" || !body.message.trim()) {
      return reply.code(400).send({ error: "message is required" });
    }
    if (body.message.length > 30_000) {
      return reply.code(413).send({ error: "message is too long (max 30000 characters)" });
    }
    return runPlan(body.message);
  });

  app.get("/api/tasks", { preHandler: requireApiToken }, async (_request, reply) => {
    reply.header("cache-control", "no-store");
    const tasks = await taskStore.listTasks();
    return { tasks };
  });

  app.get<{ Params: { taskId: string }; Querystring: { limit?: string } }>(
    "/api/tasks/:taskId/events",
    { preHandler: requireApiToken },
    async (request, reply) => {
      reply.header("cache-control", "no-store");
      const rawLimit = request.query.limit;
      const limit = rawLimit === undefined ? 50 : Number(rawLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
        return reply.code(400).send({ error: "limit must be an integer between 1 and 200" });
      }
      const events = await taskStore.getEvents(request.params.taskId);
      if (events.length === 0) return reply.code(404).send({ error: "task not found" });
      return { taskId: request.params.taskId, total: events.length, events: events.slice(-limit) };
    }
  );

  // Per-process guard against double taps. The parent stays immutable, including
  // its terminal event. Each explicit continuation receives a fresh task ID.
  const resuming = new Set<string>();
  app.post<{ Params: { taskId: string } }>("/api/tasks/:taskId/resume", { preHandler: requireApiToken }, async (request, reply) => {
    reply.header("cache-control", "no-store");
    if (request.body !== undefined && (!request.body || typeof request.body !== "object" ||
        Array.isArray(request.body) || Object.keys(request.body).length)) {
      return reply.code(400).send({ error: "RESUME_TAKES_NO_ARGUMENTS" });
    }
    const { taskId } = request.params;
    if (resuming.has(taskId)) return reply.code(409).send({ error: "RESUME_IN_PROGRESS" });
    resuming.add(taskId);
    try {
      const localResume = prepareLocalResume(taskId, await taskStore.getEvents(taskId));
      const result = await runOrchestration(localResume.originalRequest, ["ollama"], true, { taskStore, localResume });
      if (result.phaseStatuses.generation !== "completed") {
        return reply.code(503).send({ error: "LOCAL_GENERATION_FAILED", taskId: result.taskId, continuation: localResume.provenance });
      }
      return { ...result, timestamp: new Date().toISOString() };
    } catch (error) {
      if (error instanceof LocalResumeError) return reply.code(error.statusCode).send({ error: error.message });
      return reply.code(503).send({ error: "RESUME_UNAVAILABLE" });
    } finally { resuming.delete(taskId); }
  });

  app.post<{ Body: ChatRequest }>("/api/chat", { preHandler: requireApiToken }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body.message !== "string" || !body.message.trim()) {
      return reply.code(400).send({ error: "message is required" });
    }
    if (body.message.length > 30_000) {
      return reply.code(413).send({ error: "message is too long (max 30000 characters)" });
    }
    const allowed = new Set(listAgentProfiles().map(profile => profile.id));
    if (body.agents !== undefined && (!Array.isArray(body.agents) || body.agents.some(id => !allowed.has(id)))) {
      return reply.code(400).send({ error: "unknown agent id" });
    }
    reply.header("cache-control", "no-store");
    const result = await runOrchestration(body.message, body.agents, body.synthesize ?? true, { taskStore });
    return { ...result, timestamp: new Date().toISOString() };
  });

  return app;
}
