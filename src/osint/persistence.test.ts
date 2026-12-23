import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonlOsintCaseRepository } from "./persistence.js";
import type { OsintCaseDraft } from "./cases.js";

const draft: OsintCaseDraft = {
  id: "persist-case-01",
  title: "Owned domain passive review",
  purpose: "Review public information for an owned domain.",
  subjectType: "domain",
  subjectIdentifier: "example.org",
  authorizationBasis: "owned_asset",
  authorizationEvidenceRef: "asset-register:example.org",
  allowedDomains: ["example.org"],
  allowedMethods: ["passive_public_web", "passive_dns"],
  expiresAt: "2027-01-01T00:00:00.000Z"
};

test("OSINT cases and authorization audit survive repository restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "effectory-osint-"));
  const path = join(dir, "cases.jsonl");
  try {
    const first = new JsonlOsintCaseRepository(path);
    await first.create(draft, "operator-1", "2026-12-22T10:00:00.000Z");
    await first.approve(draft.id, "operator-1", "2026-12-22T10:01:00.000Z");
    assert.equal(await first.canCollect(draft.id, "passive_dns", "api.example.org", "2026-12-22T10:02:00.000Z"), true);

    const restarted = new JsonlOsintCaseRepository(path);
    assert.equal((await restarted.get(draft.id))?.status, "approved");
    assert.deepEqual((await restarted.auditLog(draft.id)).map(event => event.action), ["created", "approved"]);
    await restarted.revoke(draft.id, "operator-1", "Review closed", "2026-12-22T10:03:00.000Z");
    assert.equal(await restarted.canCollect(draft.id, "passive_dns", "example.org", "2026-12-22T10:04:00.000Z"), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("OSINT journal detects tampering", async () => {
  const dir = await mkdtemp(join(tmpdir(), "effectory-osint-tamper-"));
  const path = join(dir, "cases.jsonl");
  try {
    const store = new JsonlOsintCaseRepository(path);
    await store.create(draft, "operator-1", "2026-12-22T10:00:00.000Z");
    const raw = await readFile(path, "utf8");
    await writeFile(path, raw.replace("Owned domain passive review", "Tampered case title"));
    const restarted = new JsonlOsintCaseRepository(path);
    await assert.rejects(() => restarted.list(), /OSINT_JOURNAL_HASH_CHAIN_INVALID_LINE_1/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("queued mutations check the latest state before appending, including evidence after revocation", async t => {
  const dir = await mkdtemp(join(tmpdir(), "effectory-osint-queue-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "cases.jsonl");
  const store = new JsonlOsintCaseRepository(path);
  const at = "2026-12-22T10:00:00.000Z";
  const evidence = {
    caseId: draft.id, claim: "New service hours", sourceName: "Bulletin", sourceUrl: "https://example.org/hours",
    sourceType: "official" as const, sensitivity: "public" as const, observedAt: at, retrievedAt: at, excerpt: "Open all day."
  };
  const writes = await Promise.allSettled([
    store.create(draft, "operator", at), store.create(draft, "other", at),
    store.approve(draft.id, "operator", at), store.approve(draft.id, "other", at),
    store.addEvidence(evidence, "operator", at), store.addEvidence(evidence, "other", at),
    store.revoke(draft.id, "operator", "closed", at),
    store.addEvidence({ ...evidence, claim: "Updated again" }, "other", at)
  ]);
  assert.deepEqual(writes.map(item => item.status), [
    "fulfilled", "rejected", "fulfilled", "rejected", "fulfilled", "rejected", "fulfilled", "rejected"
  ]);
  const restarted = new JsonlOsintCaseRepository(path);
  assert.deepEqual((await restarted.auditLog()).map(item => item.action), ["created", "approved", "evidence_added", "revoked"]);
  const records = await restarted.listEvidence(draft.id);
  assert.equal(records.length, 1);
  records[0].excerpt = "changed";
  assert.equal((await restarted.listEvidence(draft.id))[0].excerpt, evidence.excerpt);
});

test("bad tails and damaged records never expose partial state or duplicate events after repair", async t => {
  const dir = await mkdtemp(join(tmpdir(), "effectory-osint-repair-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "cases.jsonl");
  const store = new JsonlOsintCaseRepository(path);
  const at = "2026-12-22T10:00:00.000Z";
  await store.create(draft, "operator", at);
  await store.approve(draft.id, "operator", at);
  const raw = await readFile(path, "utf8");
  const restarted = new JsonlOsintCaseRepository(path);
  for (const damaged of [raw + "{", raw + "\n", raw + "null\n", raw.replace("Explicit operator approval", "edited")]) {
    await writeFile(path, damaged);
    await assert.rejects(restarted.list(), /OSINT_JOURNAL_/);
    await assert.rejects(restarted.revoke(draft.id, "operator", "closing", at), /OSINT_JOURNAL_/);
    assert.equal(await readFile(path, "utf8"), damaged);
  }
  await writeFile(path, raw);
  assert.deepEqual(await restarted.auditLog(), await store.auditLog());
  await restarted.revoke(draft.id, "operator", "closing", at);
  assert.equal((await new JsonlOsintCaseRepository(path).auditLog()).length, 3);
});

test("a stale writer cannot append over a newer journal and must reload on its next access", async t => {
  const dir = await mkdtemp(join(tmpdir(), "effectory-osint-stale-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "cases.jsonl");
  const first = new JsonlOsintCaseRepository(path);
  const stale = new JsonlOsintCaseRepository(path);
  const at = "2026-12-22T10:00:00.000Z";
  await first.create(draft, "operator", at);
  assert.equal((await stale.get(draft.id))?.status, "draft");
  await first.approve(draft.id, "operator", at);
  await assert.rejects(stale.approve(draft.id, "second", at), /OSINT_STORE_WRITE_FAILED/);
  assert.equal((await stale.get(draft.id))?.approvedBy, "operator");
});
