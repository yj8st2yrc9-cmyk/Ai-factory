import assert from "node:assert/strict";
import test from "node:test";
import { OSINT_RESOURCE_CATALOG, toOsintRegistryDescriptor } from "./catalog.js";

test("OSINT catalog covers the core research categories without pretending tools are installed", () => {
  const ids = new Set(OSINT_RESOURCE_CATALOG.map(resource => resource.id));
  assert.equal(ids.size, OSINT_RESOURCE_CATALOG.length);
  assert.ok(OSINT_RESOURCE_CATALOG.length >= 12);
  for (const category of [
    "catalog", "domain-attack-surface", "public-web-collection", "username-presence",
    "metadata-forensics", "mobile-forensics", "threat-intelligence", "blockchain-public-data"
  ]) {
    assert.ok(OSINT_RESOURCE_CATALOG.some(resource => resource.category === category), `missing category: ${category}`);
  }
  for (const resource of OSINT_RESOURCE_CATALOG) {
    assert.match(resource.url, /^https:\/\//);
    assert.ok(resource.description.length > 10);
    assert.ok(resource.policyNotes.length > 0);
    const descriptor = toOsintRegistryDescriptor(resource);
    assert.equal(descriptor.kind, "human_resource");
    assert.equal(descriptor.transport, "human_ui");
    assert.equal(descriptor.costStatus, "unknown");
    assert.equal(descriptor.sideEffectClass, "read_only");
    assert.ok(descriptor.policyNotes.some(note => note.includes("no installation")));
  }
});

test("sensitive OSINT tools carry explicit consent and scope guardrails", () => {
  const byId = new Map(OSINT_RESOURCE_CATALOG.map(resource => [resource.id, resource]));
  assert.ok(byId.get("sherlock")?.policyNotes.some(note => note.includes("consented")));
  assert.ok(byId.get("maigret")?.policyNotes.some(note => note.includes("identity proof")));
  assert.ok(byId.get("mvt")?.policyNotes.some(note => note.includes("explicit authorization")));
  assert.ok(byId.get("blockscout")?.policyNotes.some(note => note.includes("beneficial ownership")));
});
