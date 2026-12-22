import assert from "node:assert/strict";
import test from "node:test";
import { DATA_INTELLIGENCE_CATALOG, toDataToolRegistryDescriptor } from "./data-tools.js";

test("data intelligence catalog registers all 100 owner-supplied references uniquely", () => {
  assert.equal(DATA_INTELLIGENCE_CATALOG.length, 100);
  assert.equal(new Set(DATA_INTELLIGENCE_CATALOG.map(tool => tool.id)).size, 100);
  assert.equal(new Set(DATA_INTELLIGENCE_CATALOG.map(tool => tool.category)).size, 10);
  for (const tool of DATA_INTELLIGENCE_CATALOG) {
    const descriptor = toDataToolRegistryDescriptor(tool);
    assert.equal(descriptor.kind, "human_resource");
    assert.equal(descriptor.transport, "human_ui");
    assert.equal(descriptor.sideEffectClass, "read_only");
    assert.equal(descriptor.costStatus, "unknown");
    assert.equal(descriptor.configured, false);
    assert.equal(descriptor.enabled, false);
    assert.ok(descriptor.policyNotes.some(note => note.includes("not installed")));
  }
});
