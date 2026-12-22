import test from "node:test";
import assert from "node:assert/strict";
import { discoverToolRequirements } from "./tool-discovery.js";

test("discovers image and 3D asset requirements in Italian", () => {
  const found = discoverToolRequirements("Crea un'immagine concept e un modello 3D esplorabile.");
  assert.deepEqual(found.map(item => item.capability), ["image-generation", "3d-generation"]);
});

test("discovers video and audio requirements", () => {
  const found = discoverToolRequirements("Genera un video con musica e sound effect.");
  assert.deepEqual(found.map(item => item.capability), ["video-generation", "audio-generation"]);
});

test("does not mistake short substrings inside unrelated words for tool needs", () => {
  assert.deepEqual(discoverToolRequirements("Build code for a browser game."), []);
});

test("discovers explicit web research and code execution requests", () => {
  const found = discoverToolRequirements("Fai ricerca web e poi esegui i test.");
  assert.deepEqual(found.map(item => item.capability), ["web-search", "code-execution"]);
});

test("builds validated Firecrawl search and explicit HTTPS scrape contexts", async () => {
  const { createToolInvocationContext } = await import("./tool-discovery.js");
  assert.deepEqual(createToolInvocationContext(["web-search"], "Find official Effectory docs"), {
    operation: "search", query: "Find official Effectory docs"
  });
  assert.deepEqual(createToolInvocationContext(["web-scrape"], "Scrape https://docs.example.org/guide."), {
    operation: "scrape", url: "https://docs.example.org/guide"
  });
  assert.equal(createToolInvocationContext(["web-scrape"], "Scrape this page without a URL"), undefined);\n  assert.deepEqual(createToolInvocationContext(["osint-research"], "Research public information about example.org"), {\n    operation: "search", query: "Public-source OSINT research: Research public information about example.org", limit: 5\n  });
});

test("discovers OSINT capability families without claiming tools are installed", () => {
  const found = discoverToolRequirements("Fai una ricerca OSINT su fonti pubbliche, verifica immagini e analizza indicatori di compromissione.");
  assert.deepEqual(found.map(item => item.capability), [
    "osint-research",
    "cyber-threat-intel",
    "image-verification"
  ]);
});

test("distinguishes defensive dark-web monitoring from generic web research", () => {
  const found = discoverToolRequirements("Attiva monitoraggio Dark Web per threat intelligence difensiva.");
  assert.deepEqual(found.map(item => item.capability), ["dark-web-threat-intel", "cyber-threat-intel"]);
});
