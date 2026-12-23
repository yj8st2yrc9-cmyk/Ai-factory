import type { FastifyInstance } from "fastify";
import type { OsintCaseDraft, OsintCollectionMethod } from "./cases.js";
import { OSINT_RESOURCE_CATALOG } from "./catalog.js";
import type { OsintEvidenceInput } from "./evidence.js";
import { OsintStorageError, type OsintCaseStore } from "./persistence.js";
import { buildOsintCaseReport } from "./report.js";

const ACTOR = "authenticated-api-token";
type CaseParams = { caseId: string };
const CONFLICTS = new Set([
  "OSINT_CASE_ALREADY_EXISTS", "OSINT_CASE_NOT_DRAFT", "OSINT_CASE_NOT_APPROVED",
  "OSINT_CASE_EXPIRED", "OSINT_EVIDENCE_ALREADY_EXISTS"
]);

/** Register within the authenticated OSINT scope only. No route fetches a URL. */
export function registerOsintRoutes(app: FastifyInstance, store: OsintCaseStore) {
  app.addHook("onRequest", async (_request, reply) => {
    reply.header("cache-control", "no-store");
  });
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof OsintStorageError) {
      return reply.code(503).send({ error: "OSINT_STORE_UNAVAILABLE" });
    }
    if (error instanceof Error && /^OSINT_[A-Z_]+$/.test(error.message)) {
      const code = error.message;
      const status = code === "OSINT_CASE_NOT_FOUND" ? 404 : code === "OSINT_EVIDENCE_OUT_OF_SCOPE" ? 403
        : CONFLICTS.has(code) ? 409 : 400;
      return reply.code(status).send({ error: code });
    }
    throw error;
  });

  app.get("/catalog", async () => ({
    status: "reference_only",
    note: "Catalog entries are not installed or executable integrations.",
    resources: OSINT_RESOURCE_CATALOG
  }));

  app.post<{ Body: OsintCaseDraft }>("/cases", async (request, reply) => {
    const record = await store.create(request.body, ACTOR);
    return reply.code(201).send({ case: record });
  });

  app.get("/cases", async () => ({ cases: await store.list() }));

  app.get<{ Params: CaseParams }>("/cases/:caseId", async (request, reply) => {
    const { caseId } = request.params;
    const [record, audit] = await Promise.all([store.get(caseId), store.auditLog(caseId)]);
    if (!record) return reply.code(404).send({ error: "OSINT_CASE_NOT_FOUND" });
    return { case: record, audit };
  });

  app.post<{ Params: CaseParams }>("/cases/:caseId/approve", async request => ({
    case: await store.approve(request.params.caseId, ACTOR)
  }));

  app.post<{ Params: CaseParams; Body: { reason: string } }>("/cases/:caseId/revoke", async request => ({
    case: await store.revoke(request.params.caseId, ACTOR, request.body?.reason ?? "")
  }));

  app.post<{ Params: CaseParams; Body: { method: OsintCollectionMethod; targetDomain?: string } }>(
    "/cases/:caseId/collection-check", async (request, reply) => {
      const methods: OsintCollectionMethod[] = ["passive_public_web", "passive_dns", "local_metadata", "public_blockchain", "defensive_threat_intel"];
      if (!request.body || !methods.includes(request.body.method)) {
        return reply.code(400).send({ error: "unsupported OSINT collection method" });
      }
      return {
        permitted: await store.canCollect(request.params.caseId, request.body.method, request.body.targetDomain),
        note: "This permission check performs no collection."
      };
    }
  );

  app.post<{ Params: CaseParams; Body: Omit<OsintEvidenceInput, "caseId"> & { caseId?: string } }>(
    "/cases/:caseId/evidence", async (request, reply) => {
      const { caseId } = request.params;
      if (!request.body || typeof request.body !== "object" || Array.isArray(request.body) ||
          (request.body.caseId !== undefined && request.body.caseId !== caseId)) {
        return reply.code(400).send({ error: "OSINT_EVIDENCE_INPUT_INVALID" });
      }
      const evidence = await store.addEvidence({ ...request.body, caseId }, ACTOR);
      return reply.code(201).send({ evidence });
    }
  );

  app.get<{ Params: CaseParams }>("/cases/:caseId/evidence", async (request, reply) => {
    const { caseId } = request.params;
    if (!await store.get(caseId)) return reply.code(404).send({ error: "OSINT_CASE_NOT_FOUND" });
    return { evidence: await store.listEvidence(caseId) };
  });

  app.get<{ Params: CaseParams }>("/cases/:caseId/report", async (request, reply) => {
    const { caseId } = request.params;
    if (!await store.get(caseId)) return reply.code(404).send({ error: "OSINT_CASE_NOT_FOUND" });
    return { report: buildOsintCaseReport(caseId, await store.listEvidence(caseId)) };
  });
}
