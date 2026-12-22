import Fastify from "fastify";
import { config } from "./config.js";
import { checkApiAuthorization } from "./auth.js";
import { orchestrate } from "./orchestrator.js";
import { brains, listAgentProfiles, listUniversalRegistry } from "./registry.js";
import { planTask } from "./planner.js";
import type { ChatRequest } from "./types.js";

const app = Fastify({ logger: true, bodyLimit: 1_000_000 });

async function requireApiToken(request: Parameters<NonNullable<Parameters<typeof app.post>[1]["preHandler"]>>[0], reply: Parameters<NonNullable<Parameters<typeof app.post>[1]["preHandler"]>>[1]) {
  const authorization = checkApiAuthorization(request.headers.authorization, config.apiToken);
  if (authorization === "not_configured") {
    return reply.code(503).send({ error: "API disabled: configure EFFECTORY_API_TOKEN on the server." });
  }
  if (authorization === "unauthorized") {
    return reply.code(401).send({ error: "Unauthorized" });
  }
}

app.get("/health", async () => ({ status: "ok", service: "effectory-ai-factory" }));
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
  return planTask(body.message);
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
  if (body.agents?.some(id => !allowed.has(id))) {
    return reply.code(400).send({ error: "unknown agent id" });
  }
  const result = await orchestrate(body.message, body.agents, body.synthesize ?? true);
  return { ...result, timestamp: new Date().toISOString() };
});

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
