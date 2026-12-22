import assert from "node:assert/strict";
import test from "node:test";
import { InMemoryOsintCaseStore, type OsintCaseDraft } from "./cases.js";

const draft: OsintCaseDraft = {
  id: "case-domain-01",
  title: "Owned domain exposure review",
  purpose: "Passive review of public infrastructure belonging to the organization.",
  subjectType: "domain",
  subjectIdentifier: "example.org",
  authorizationBasis: "owned_asset",
  authorizationEvidenceRef: "internal://asset-inventory/example.org",
  allowedDomains: ["example.org"],
  allowedMethods: ["passive_public_web", "passive_dns"],
  expiresAt: "2027-01-01T00:00:00.000Z"
};

test("OSINT cases begin as drafts and require explicit operator approval", () => {
  const store = new InMemoryOsintCaseStore();
  const created = store.create(draft, "operator-1", "2026-12-22T10:00:00.000Z");
  assert.equal(created.status, "draft");
  assert.equal(store.canCollect(draft.id, "passive_dns", "example.org", "2026-12-22T10:01:00.000Z"), false);
  const approved = store.approve(draft.id, "operator-1", "2026-12-22T10:02:00.000Z");
  assert.equal(approved.status, "approved");
  assert.equal(store.canCollect(draft.id, "passive_dns", "api.example.org", "2026-12-22T10:03:00.000Z"), true);
});

test("domain scope blocks unrelated targets and unapproved collection methods", () => {
  const store = new InMemoryOsintCaseStore();
  store.create(draft, "operator-1", "2026-12-22T10:00:00.000Z");
  store.approve(draft.id, "operator-1", "2026-12-22T10:02:00.000Z");
  assert.equal(store.canCollect(draft.id, "passive_dns", "example.net", "2026-12-22T10:03:00.000Z"), false);
  assert.equal(store.canCollect(draft.id, "local_metadata", undefined, "2026-12-22T10:03:00.000Z"), false);
  assert.equal(store.canCollect(draft.id, "passive_dns", undefined, "2026-12-22T10:03:00.000Z"), false);
});

test("rejects domain cases without exact target in allowlist and invalid expiry", () => {
  const store = new InMemoryOsintCaseStore();
  assert.throws(() => store.create({ ...draft, allowedDomains: ["example.net"] }, "operator-1"));
  assert.throws(() => store.create({ ...draft, expiresAt: "2020-01-01T00:00:00.000Z" }, "operator-1"));
});

test("public-interest cases cannot authorize local metadata or device forensics", () => {
  const store = new InMemoryOsintCaseStore();
  assert.throws(() => store.create({
    ...draft,
    id: "case-metadata-01",
    subjectType: "organization",
    subjectIdentifier: "Example Organization",
    authorizationBasis: "public_interest",
    allowedDomains: [],
    allowedMethods: ["local_metadata"]
  }, "operator-1"));
  assert.throws(() => store.create({
    ...draft,
    id: "case-device-01",
    subjectType: "owned_device",
    subjectIdentifier: "device-01",
    authorizationBasis: "public_interest",
    allowedDomains: [],
    allowedMethods: ["local_metadata"]
  }, "operator-1"));
});

test("revocation is audited and immediately disables collection", () => {
  const store = new InMemoryOsintCaseStore();
  store.create(draft, "operator-1", "2026-12-22T10:00:00.000Z");
  store.approve(draft.id, "operator-1", "2026-12-22T10:02:00.000Z");
  store.revoke(draft.id, "operator-1", "Scope closed", "2026-12-22T10:04:00.000Z");
  assert.equal(store.canCollect(draft.id, "passive_dns", "example.org", "2026-12-22T10:05:00.000Z"), false);
  assert.deepEqual(store.auditLog(draft.id).map(event => event.action), ["created", "approved", "revoked"]);
});

test("expired cases cannot be approved or used", () => {
  const store = new InMemoryOsintCaseStore();
  store.create(draft, "operator-1", "2026-12-22T10:00:00.000Z");
  assert.throws(() => store.approve(draft.id, "operator-1", "2027-01-02T00:00:00.000Z"));
  assert.equal(store.canCollect(draft.id, "passive_dns", "example.org", "2027-01-02T00:00:00.000Z"), false);
});
