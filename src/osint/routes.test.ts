import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { createApp } from "../app.js";
import { InMemoryOsintCaseStore, type OsintCaseDraft } from "./cases.js";
import { createOsintStore, JsonlOsintCaseRepository } from "./persistence.js";

const draft: OsintCaseDraft = {
  id: "notice-01", title: "Service bulletin", purpose: "Archive public service updates.",
  subjectType: "organization", subjectIdentifier: "Example", authorizationBasis: "public_interest",
  authorizationEvidenceRef: "internal://public-bulletins", allowedDomains: ["example.org", "example.net"],
  allowedMethods: ["passive_public_web"], expiresAt: new Date(Date.now() + 86_400_000).toISOString()
};
const source = {
  sourceUrl: "https://status.example.org/notice", sourceName: "Status page", sourceType: "official" as const,
  claim: "A maintenance notice was published", excerpt: "Manutenzione programmata lunedì.",
  observedAt: "2026-12-22T09:00:00.000Z", retrievedAt: "2026-12-22T09:05:00.000Z",
  sensitivity: "public" as const
};
const root = "/api/osint/cases";
const url = root + "/" + draft.id;
const headers = { authorization: "Bearer test" };

async function temporaryPath(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), "effectory-cases-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "cases.jsonl");
}

test("source and report API require a token, explicit scope and a valid approved case", async t => {
  const app = createApp({ logger: false, apiToken: "test", osintCaseStore: new InMemoryOsintCaseStore() });
  t.after(() => app.close());
  for (const [method, suffix] of [["GET", "/report"], ["GET", "/evidence"], ["POST", "/evidence"]] as const) {
    const response = await app.inject({ method, url: url + suffix });
    assert.equal(response.statusCode, 401);
    assert.equal(response.headers["cache-control"], "no-store");
  }
  const add = (extra: object = {}) => app.inject({ method: "POST", url: url + "/evidence", headers, payload: { ...source, ...extra } });
  assert.equal((await add()).statusCode, 404);
  assert.equal((await app.inject({ method: "GET", url: url + "/report", headers })).statusCode, 404);
  assert.equal((await app.inject({ method: "POST", url: root, headers, payload: { ...draft, id: undefined } })).statusCode, 400);
  const created = await app.inject({ method: "POST", url: root, headers,
    payload: { ...draft, status: "approved", approvedBy: "forged", extra: "hidden" } });
  assert.equal(created.json().case.status, "draft");
  assert.equal(created.json().case.approvedBy, undefined);
  assert.equal(created.json().case.extra, undefined);
  assert.equal((await add()).statusCode, 409);
  await app.inject({ method: "POST", url: url + "/approve", headers });
  for (const invalid of [{ caseId: "other-case" }, { sensitivity: "private" }, { sourceType: "unknown" },
    { sourceUrl: "https://user:pass@example.org" }, { sourceUrl: "https://127.0.0.1" }, { observedAt: false }]) {
    assert.equal((await add(invalid)).statusCode, 400);
  }
  assert.equal((await add({ sourceUrl: "https://notexample.org/fake" })).statusCode, 403);
  const stored = await add({ sourceHost: "forged", id: "forged", token: "hidden" });
  assert.equal(stored.statusCode, 201);
  assert.equal(stored.json().evidence.sourceHost, "status.example.org");
  assert.equal(stored.json().evidence.token, undefined);
  assert.equal((await add()).statusCode, 409);
  const report = await app.inject({ method: "GET", url: url + "/report", headers });
  assert.equal(report.json().report.evidenceCount, 1);
  assert.equal(report.json().report.claims[0].status, "unverified");
});

test("environment-selected storage preserves the report, provenance and revocation across restarts", async t => {
  const path = await temporaryPath(t);
  const previous = process.env.EFFECTORY_OSINT_STORE_PATH;
  process.env.EFFECTORY_OSINT_STORE_PATH = path;
  t.after(() => {
    if (previous === undefined) delete process.env.EFFECTORY_OSINT_STORE_PATH;
    else process.env.EFFECTORY_OSINT_STORE_PATH = previous;
  });
  const start = () => createApp({ logger: false, apiToken: "test" });
  let app = start();
  t.after(() => app.close());
  const post = (target: string, payload?: object) => app.inject({ method: "POST", url: target, headers, payload });
  const get = (target: string) => app.inject({ method: "GET", url: target, headers });
  assert.equal((await post(root, draft)).statusCode, 201);
  assert.equal((await post(root, { ...draft, id: "other-case" })).statusCode, 201);
  assert.equal((await post(url + "/approve")).statusCode, 200);
  const first = await post(url + "/evidence", { ...source, token: "NEVER_PERSIST" });
  assert.equal(first.statusCode, 201);
  assert.equal((await post(url + "/evidence", { ...source, sourceUrl: "https://example.net/post", sourceType: "secondary" })).statusCode, 201);
  const before = (await get(url)).json().audit;
  assert.equal(before[2].evidenceId, first.json().evidence.id);
  assert.equal(before[2].evidence, undefined);
  assert.doesNotMatch(await readFile(path, "utf8"), /NEVER_PERSIST/);
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  await app.close();
  app = start();
  assert.deepEqual((await get(url)).json().audit, before);
  assert.equal((await get(root)).json().cases.length, 2);
  assert.equal((await get(root + "/other-case/report")).json().report.evidenceCount, 0);
  assert.deepEqual((await get(url + "/evidence")).json().evidence[0], first.json().evidence);
  const response = await get(url + "/report");
  assert.equal(response.headers["cache-control"], "no-store");
  const report = response.json().report;
  assert.equal(report.evidenceCount, 2);
  assert.equal(report.claims[0].status, "corroborated");
  assert.equal(report.claims[0].evidence[0].contentHash, first.json().evidence.contentHash);
  assert.equal(report.timeline.length, 4);
  assert.equal((await post(url + "/revoke", { reason: "Closed" })).statusCode, 200);
  await app.close();
  app = start();
  assert.equal((await post(url + "/evidence", { ...source, claim: "New" })).statusCode, 409);
  assert.equal((await post(url + "/collection-check", { method: "passive_public_web", targetDomain: "example.org" })).json().permitted, false);
  assert.equal((await get(url + "/report")).json().report.evidenceCount, 2);
  assert.equal((await get(url)).json().case.status, "revoked");
});

test("missing web grant, empty domain scope, invalid time and expiry block capture", () => {
  for (const scope of [{ allowedDomains: [] }, { allowedMethods: ["passive_dns" as const] }, {}]) {
    const store = new InMemoryOsintCaseStore();
    store.create({ ...draft, ...scope }, "operator");
    assert.throws(() => store.approve(draft.id, "operator", "invalid"));
    store.approve(draft.id, "operator");
    const at = Object.keys(scope).length ? new Date().toISOString() : draft.expiresAt;
    assert.equal(store.canCollect(draft.id, "passive_public_web", "status.example.org", "invalid"), false);
    assert.throws(() => store.addEvidence({ caseId: draft.id, ...source }, "operator", at), /OUT_OF_SCOPE/);
    assert.equal(store.listEvidence(draft.id).length, 0);
  }
});

test("unreadable journal returns a generic 503 without leaking paths or using a memory fallback", async t => {
  const path = await temporaryPath(t);
  await writeFile(path, '{"unfinished":');
  const app = createApp({ logger: false, apiToken: "test", osintCaseStore: new JsonlOsintCaseRepository(path) });
  t.after(() => app.close());
  for (const method of ["GET", "POST"] as const) {
    const res = await app.inject({ method, url: root, headers, ...(method === "POST" ? { payload: draft } : {}) });
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.json(), { error: "OSINT_STORE_UNAVAILABLE" });
  }
  assert.equal(await readFile(path, "utf8"), '{"unfinished":');
  assert.ok(createOsintStore("") instanceof InMemoryOsintCaseStore);
});
