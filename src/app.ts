import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { config } from "./config.js";
import { checkApiAuthorization } from "./auth.js";
import { orchestrate } from "./orchestrator.js";
import { brains, listAgentProfiles, listUniversalRegistry, universalRegistry } from "./registry.js";
import { AgentGateway } from "./agent-gateway.js";
import { listBrainDefinitions, listSpecialistRoles, planBrainAssignments } from "./brain-system.js";
import { planTask } from "./planner.js";
import { getTaskStore, type TaskStore } from "./task-store.js";
import { getLatestTaskCheckpoint, handoffTask, resumeTask, type HandoffResult } from "./task-continuity.js";
import { WorkerScheduler, type AcquireLeaseRequest } from "./worker-scheduler.js";
import { recoverTask } from "./recovery-manager.js";
import { replayNextPhase } from "./phase-replay.js";
import type { ChatRequest } from "./types.js";
import { InMemoryOsintCaseStore, type OsintCaseDraft, type OsintCollectionMethod } from "./osint/cases.js";
import { OSINT_RESOURCE_CATALOG } from "./osint/catalog.js";
import { InMemoryMotionJobStore, type MotionArtifact, type MotionEngine, type MotionJobRequest } from "./motion-jobs.js";
import { readRadarTab } from "./finance/radar-report.js";
import { loadLiveMehyFeeds } from "./finance/live-feeds.js";
import { loadLiveRadarTape, type LiveRadarTapeResult } from "./finance/live-radar-tape.js";
import { loadLiveRiskContext } from "./finance/live-risk-feeds.js";
import { loadInstitutional13F } from "./finance/sec-13f-live.js";
import { mapRadarScreen, renderRadarHtml } from "./finance/radar-view.js";
import type { MehyFeeds } from "./finance/feeds.js";

export interface AppDependencies {
  apiToken?: string;
  taskStore?: TaskStore;
  plan?: typeof planTask;
  runOrchestration?: typeof orchestrate;
  logger?: boolean;
  motionJobStore?: InMemoryMotionJobStore;
  osintCaseStore?: InMemoryOsintCaseStore;
  workerScheduler?: WorkerScheduler;
  agentGateway?: AgentGateway;
  liveFeeds?: boolean;
  loadFeeds?: () => Promise<MehyFeeds>;
  loadLiveTape?: (instrumentId: string) => Promise<LiveRadarTapeResult>;
  loadRiskContext?: (instrumentId: string) => Promise<import("./finance/live-risk-feeds.js").LiveRiskContext>;
}

/** Build an injectable Fastify app without binding a network port. */
export function createApp(dependencies: AppDependencies = {}) {
  const app = Fastify({ logger: dependencies.logger ?? true, bodyLimit: 1_000_000 });
  const apiToken = dependencies.apiToken ?? config.apiToken;
  const taskStore = dependencies.taskStore ?? getTaskStore();
  const runPlan = dependencies.plan ?? planTask;
  const runOrchestration = dependencies.runOrchestration ?? orchestrate;
  const motionJobStore = dependencies.motionJobStore ?? new InMemoryMotionJobStore();
  const osintCaseStore = dependencies.osintCaseStore ?? new InMemoryOsintCaseStore();
  const workerScheduler = dependencies.workerScheduler;
  const agentGateway = dependencies.agentGateway ?? new AgentGateway(universalRegistry, taskStore);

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

  const liveFeedsEnabled = dependencies.liveFeeds ?? process.env.MEHY_LIVE_FEEDS === "true";
  let cachedLiveFeeds: MehyFeeds | null = null;

  function requestedInstrument(query: unknown, fallback?: string): string | undefined {
    if (!query || typeof query !== "object" || !("strumento" in query)) return fallback;
    const value = (query as { strumento?: unknown }).strumento;
    return typeof value === "string" && value.length > 0 && value.length < 24 ? value : fallback;
  }

  async function radarReport(instrumentId?: string) {
    if (!liveFeedsEnabled) return readRadarTab(undefined, undefined, "synthetic", instrumentId);
    const resolvedInstrument = instrumentId ?? "BTC-USD";
    const feedsPromise = cachedLiveFeeds
      ? Promise.resolve(cachedLiveFeeds)
      : (dependencies.loadFeeds ?? loadLiveMehyFeeds)().then(feeds => {
          cachedLiveFeeds = feeds;
          return feeds;
        });
    const [feeds, liveTape, riskContext, institutional] = await Promise.all([
      feedsPromise,
      (dependencies.loadLiveTape ?? loadLiveRadarTape)(resolvedInstrument),
      dependencies.loadRiskContext
        ? dependencies.loadRiskContext(resolvedInstrument)
        : dependencies.loadLiveTape
          ? Promise.resolve({
              leverage: {
                instrumentId: resolvedInstrument,
                status: "non disponibile" as const,
                relativeFundingRate: null,
                percentile: null,
                zScore: null,
                openInterest: null,
                openInterestChange: null,
                crowdedLongs: false,
                crowdedShorts: false,
                observedAtUtc: null,
                reason: "Funding o storico non disponibile o stantio"
              },
              correlation: null,
              rug: null
            })
          : loadLiveRiskContext(resolvedInstrument, new Date().toISOString()),
      dependencies.loadLiveTape ? Promise.resolve(null) : loadInstitutional13F(resolvedInstrument, new Date().toISOString())
    ]);
    cachedLiveFeeds = feeds;
    const chainFeeds = riskContext.rug ? {
      ...feeds,
      chain: {
        ...feeds.chain,
        read(id: string, asOfUtc: string) {
          const base = feeds.chain.read(id, asOfUtc);
          if (id !== resolvedInstrument || !riskContext.rug) return base;
          return {
            instrumentId: id,
            asOfUtc,
            source: riskContext.rug.source,
            sourceUrl: "https://api.rugcheck.xyz/",
            observedAtUtc: riskContext.rug.observedAtUtc ?? asOfUtc,
            retrievedAtUtc: asOfUtc,
            lpLocked: riskContext.rug.lpLocked,
            devSupplyShare: base?.devSupplyShare ?? null,
            topHolderCluster: riskContext.rug.top10ExcludingVenues,
            mintAuthorityRevoked: riskContext.rug.mintAuthorityRevoked,
            freezeAuthorityRevoked: riskContext.rug.freezeAuthorityRevoked,
            top10HolderShare: riskContext.rug.top10HolderShare,
            tvlUsd: base?.tvlUsd ?? null,
            poolCount: base?.poolCount ?? null
          };
        }
      }
    } : feeds;
    return readRadarTab(liveTape.tape, chainFeeds, "live", resolvedInstrument, {
      asOfUtc: liveTape.asOfUtc,
      market: liveTape.market,
      leverage: riskContext.leverage,
      correlation: riskContext.correlation,
      institutional
    });
  }

  app.get("/api/finance/radar", { preHandler: requireApiToken }, async (request, reply) => {
    reply.header("cache-control", "no-store");
    return radarReport(requestedInstrument(request.query));
  });

  app.get("/radar/data", async (request, reply) => {
    reply.header("cache-control", "no-store");
    return radarReport(requestedInstrument(request.query, "BTC-USD"));
  });

  app.get("/radar", async (request, reply) => {
    reply.header("cache-control", "no-store");
    reply.type("text/html; charset=utf-8");
    return renderRadarHtml(mapRadarScreen(await radarReport(requestedInstrument(request.query, "BTC-USD"))));
  });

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

  app.get("/api/osint/catalog", { preHandler: requireApiToken }, async (_request, reply) => {
    reply.header("cache-control", "no-store");
    return {
      status: "reference_only",
      note: "Catalog entries are not installed or executable integrations.",
      resources: OSINT_RESOURCE_CATALOG
    };
  });

  app.post<{ Body: OsintCaseDraft }>("/api/osint/cases", { preHandler: requireApiToken }, async (request, reply) => {
    try {
      const record = osintCaseStore.create(request.body, "authenticated-api-token");
      reply.header("cache-control", "no-store");
      return reply.code(201).send({ case: record });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "invalid OSINT case" });
    }
  });

  app.get<{ Params: { caseId: string } }>("/api/osint/cases/:caseId", { preHandler: requireApiToken }, async (request, reply) => {
    const record = osintCaseStore.get(request.params.caseId);
    if (!record) return reply.code(404).send({ error: "OSINT case not found" });
    reply.header("cache-control", "no-store");
    return { case: record, audit: osintCaseStore.auditLog(request.params.caseId) };
  });

  app.get("/api/osint/cases", { preHandler: requireApiToken }, async (_request, reply) => {
    reply.header("cache-control", "no-store");
    return { cases: osintCaseStore.list() };
  });

  app.post<{ Params: { caseId: string } }>("/api/osint/cases/:caseId/approve", { preHandler: requireApiToken }, async (request, reply) => {
    try {
      const record = osintCaseStore.approve(request.params.caseId, "authenticated-api-token");
      reply.header("cache-control", "no-store");
      return { case: record };
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "OSINT case approval rejected" });
    }
  });

  app.post<{ Params: { caseId: string }; Body: { reason: string } }>("/api/osint/cases/:caseId/revoke", { preHandler: requireApiToken }, async (request, reply) => {
    try {
      const record = osintCaseStore.revoke(request.params.caseId, "authenticated-api-token", request.body?.reason ?? "");
      reply.header("cache-control", "no-store");
      return { case: record };
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "OSINT case revocation rejected" });
    }
  });

  app.post<{ Params: { caseId: string }; Body: { method: OsintCollectionMethod; targetDomain?: string } }>("/api/osint/cases/:caseId/collection-check", { preHandler: requireApiToken }, async (request, reply) => {
    const allowedMethods: OsintCollectionMethod[] = ["passive_public_web", "passive_dns", "local_metadata", "public_blockchain", "defensive_threat_intel"];
    if (!request.body || !allowedMethods.includes(request.body.method)) {
      return reply.code(400).send({ error: "unsupported OSINT collection method" });
    }
    reply.header("cache-control", "no-store");
    return {
      permitted: osintCaseStore.canCollect(request.params.caseId, request.body.method, request.body.targetDomain),
      note: "This is a permission preflight only; it does not collect data or invoke a tool."
    };
  });

  app.get("/api/agents", async () => ({ agents: listAgentProfiles() }));
  app.get("/api/brains", async () => ({ brains, definitions: listBrainDefinitions() }));
  app.get("/api/specialists", async (request, reply) => {
    const brain = typeof (request.query as { brain?: unknown }).brain === "string" ? (request.query as { brain: string }).brain : undefined;
    if (brain && !["research","code","business","creative","data","automation","security","analyst"].includes(brain)) {
      return reply.code(400).send({ error: "unknown brain id" });
    }
    return { total: listSpecialistRoles(brain as import("./registry.js").BrainId | undefined).length, roles: listSpecialistRoles(brain as import("./registry.js").BrainId | undefined) };
  });
  app.post<{ Body: { message: string } }>("/api/brain-plan", { preHandler: requireApiToken }, async (request, reply) => {
    if (!request.body || typeof request.body.message !== "string" || !request.body.message.trim()) return reply.code(400).send({ error: "message is required" });
    if (request.body.message.length > 30000) return reply.code(413).send({ error: "message is too long (max 30000 characters)" });
    return { mode: "plan_only", note: "Piano di instradamento; non avvia agenti o strumenti catalog-only.", assignments: planBrainAssignments(request.body.message) };
  });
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

  app.post<{ Body: AcquireLeaseRequest }>("/api/workers/lease", { preHandler: requireApiToken }, async (request, reply) => {
    if (!workerScheduler) return reply.code(503).send({ error: "worker scheduler is not configured" });
    try {
      const result = await workerScheduler.acquire(request.body);
      reply.header("cache-control", "no-store");
      return reply.code(result.status === "leased" ? 201 : 200).send({ result });
    } catch (error) {
      return reply.code(400).send({ error: error instanceof Error ? error.message : "lease request rejected" });
    }
  });

  app.post<{ Params: { leaseId: string } }>("/api/workers/leases/:leaseId/complete", { preHandler: requireApiToken }, async (request, reply) => {
    if (!workerScheduler) return reply.code(503).send({ error: "worker scheduler is not configured" });
    try {
      const lease = await workerScheduler.complete(request.params.leaseId);
      reply.header("cache-control", "no-store");
      return { lease };
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "lease completion rejected" });
    }
  });

  app.post<{ Params: { leaseId: string }; Body: { reason: string; maxAttempts?: number } }>("/api/workers/leases/:leaseId/fail", { preHandler: requireApiToken }, async (request, reply) => {
    if (!workerScheduler) return reply.code(503).send({ error: "worker scheduler is not configured" });
    try {
      const lease = await workerScheduler.fail(request.params.leaseId, request.body?.reason ?? "", request.body?.maxAttempts);
      reply.header("cache-control", "no-store");
      return { lease };
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "lease failure rejected" });
    }
  });

  app.post("/api/workers/recover-expired", { preHandler: requireApiToken }, async (_request, reply) => {
    if (!workerScheduler) return reply.code(503).send({ error: "worker scheduler is not configured" });
    const recovered = await workerScheduler.recoverExpired();
    reply.header("cache-control", "no-store");
    return { recovered };
  });

  app.post<{ Params: { taskId: string } }>("/api/tasks/:taskId/recover", { preHandler: requireApiToken }, async (request, reply) => {
    if (!workerScheduler) return reply.code(503).send({ error: "worker scheduler is not configured" });
    try {
      const result = await recoverTask(taskStore, workerScheduler, request.params.taskId);
      reply.header("cache-control", "no-store");
      const statusCode = result.status === "blocked" || result.status === "not_recoverable" ? 409 : 200;
      return reply.code(statusCode).send({ recovery: result });
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "task recovery rejected" });
    }
  });

  app.post<{ Params: { taskId: string } }>("/api/tasks/:taskId/replay-next", { preHandler: requireApiToken }, async (request, reply) => {
    if (!workerScheduler) return reply.code(503).send({ error: "worker scheduler is not configured" });
    try {
      const checkpoint = await getLatestTaskCheckpoint(taskStore, request.params.taskId);
      if (!checkpoint) return reply.code(404).send({ error: "task checkpoint not found" });
      const nextPhase = checkpoint.pendingSteps[0] ?? checkpoint.currentStep;
      const deterministicPhase = nextPhase === "meta_decision" || nextPhase === "validation";
      if (!deterministicPhase) {
        const leaseValid = await workerScheduler.hasActiveLease(request.params.taskId, checkpoint.providerState.workerId);
        if (!leaseValid) return reply.code(409).send({ error: "an active lease for the checkpoint worker is required before provider-backed replay" });
      }
      const result = await replayNextPhase(taskStore, agentGateway, request.params.taskId);
      reply.header("cache-control", "no-store");
      return reply.code(result.status === "blocked" ? 409 : result.status === "failed" ? 502 : 200).send({ replay: result });
    } catch (error) {
      return reply.code(409).send({ error: error instanceof Error ? error.message : "phase replay rejected" });
    }
  });

  app.get<{ Params: { taskId: string } }>("/api/tasks/:taskId/checkpoint", { preHandler: requireApiToken }, async (request, reply) => {
    reply.header("cache-control", "no-store");
    const checkpoint = await getLatestTaskCheckpoint(taskStore, request.params.taskId);
    if (!checkpoint) return reply.code(404).send({ error: "task checkpoint not found" });
    return { checkpoint };
  });

  app.post<{ Params: { taskId: string }; Body: { toWorker: string; reason: HandoffResult["reason"] } }>(
    "/api/tasks/:taskId/handoff", { preHandler: requireApiToken }, async (request, reply) => {
      const allowedReasons = ["quota_exhausted", "rate_limited", "context_limit", "unavailable", "manual"];
      if (!request.body || typeof request.body.toWorker !== "string" || !request.body.toWorker.trim() ||
          !allowedReasons.includes(request.body.reason)) {
        return reply.code(400).send({ error: "toWorker and a supported handoff reason are required" });
      }
      try {
        const handoff = await handoffTask(taskStore, request.params.taskId, request.body.toWorker, request.body.reason);
        reply.header("cache-control", "no-store");
        return { handoff };
      } catch (error) {
        return reply.code(409).send({ error: error instanceof Error ? error.message : "handoff rejected" });
      }
    }
  );

  app.post<{ Params: { taskId: string }; Body: { provider: string; model: string } }>(
    "/api/tasks/:taskId/resume", { preHandler: requireApiToken }, async (request, reply) => {
      if (!request.body || typeof request.body.provider !== "string" || typeof request.body.model !== "string" ||
          !request.body.provider.trim() || !request.body.model.trim()) {
        return reply.code(400).send({ error: "provider and model are required" });
      }
      try {
        const events = await taskStore.getEvents(request.params.taskId);
        const event = [...events].reverse().find(item => item.type === "worker_handoff");
        if (!event) return reply.code(409).send({ error: "no pending handoff found" });
        const data = event.payload as { fromWorker: string; toWorker: string; reason: HandoffResult["reason"]; checkpointRevision: number };
        const checkpoint = await getLatestTaskCheckpoint(taskStore, request.params.taskId);
        if (!checkpoint || checkpoint.revision !== data.checkpointRevision) {
          return reply.code(409).send({ error: "checkpoint changed after handoff; create a fresh handoff" });
        }
        const handoff: HandoffResult = {
          checkpoint, fromWorker: data.fromWorker, toWorker: data.toWorker, reason: data.reason
        };
        const resumed = await resumeTask(taskStore, handoff, request.body.provider, request.body.model);
        reply.header("cache-control", "no-store");
        return { checkpoint: resumed, execution: "not_started", note: "Checkpoint restored. Provider execution requires a separately configured and authorized adapter." };
      } catch (error) {
        return reply.code(409).send({ error: error instanceof Error ? error.message : "resume rejected" });
      }
    }
  );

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

  app.post<{ Body: ChatRequest }>("/api/chat", { preHandler: requireApiToken }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body.message !== "string" || !body.message.trim()) {
      return reply.code(400).send({ error: "message is required" });
    }
    if (body.message.length > 30_000) {
      return reply.code(413).send({ error: "message is too long (max 30000 characters)" });
    }
    const allowed = new Set(listAgentProfiles().map(profile => profile.id));
    if (body.agents?.some(id => !allowed.has(id))) {
      return reply.code(400).send({ error: "unknown agent id" });
    }
    const result = await runOrchestration(body.message, body.agents, body.synthesize ?? true, { taskStore, agentGateway });
    return { ...result, timestamp: new Date().toISOString() };
  });

  return app;
}
