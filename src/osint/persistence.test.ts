import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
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
    await import("node:fs/promises").then(fs => fs.writeFile(path, raw.replace("Owned domain passive review", "Tampered case title")));
    const restarted = new JsonlOsintCaseRepository(path);
    await assert.rejects(() => restarted.list(), /OSINT_JOURNAL_HASH_CHAIN_INVALID_LINE_1/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
