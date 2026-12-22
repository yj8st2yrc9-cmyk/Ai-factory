import assert from "node:assert/strict";
import test from "node:test";
import {
  getChatGptIntegration,
  listChatGptIntegrationCatalog,
  listIntegrationsForBrain
} from "./chatgpt-integration-catalog.js";

test("ChatGPT integration catalog has unique IDs and namespaces", () => {
  const items = listChatGptIntegrationCatalog();
  assert.ok(items.length >= 30);
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
  assert.equal(new Set(items.map(item => item.namespace)).size, items.length);
});

test("discovered ChatGPT integrations remain catalog-only and non-executable", () => {
  for (const item of listChatGptIntegrationCatalog()) {
    assert.equal(item.discoveryStatus, "discovered_in_chatgpt");
    assert.equal(item.effectoryStatus, "catalog_only");
    assert.equal(item.executionEnabled, false);
    assert.equal(item.permissionsInherited, false);
  }
});

test("catalog lookups return defensive copies", () => {
  const first = getChatGptIntegration("Firecrawl");
  assert.ok(first);
  first.recommendedBrains.push("meta");
  const second = getChatGptIntegration("firecrawl");
  assert.ok(second);
  assert.equal(second.recommendedBrains.includes("meta"), false);
});

test("brain routing returns recommendations without enabling execution", () => {
  const research = listIntegrationsForBrain("research");
  assert.ok(research.some(item => item.namespace === "Firecrawl"));
  assert.ok(research.some(item => item.namespace === "Consensus"));
  assert.ok(research.every(item => item.executionEnabled === false));
});
