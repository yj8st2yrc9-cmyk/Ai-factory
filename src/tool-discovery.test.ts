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
  assert.deepEqual(found.map(item => item.capability), ["web-research", "code-execution"]);
});
