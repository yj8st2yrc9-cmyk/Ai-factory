import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const workspace = resolve("motion-workspaces/3d");

test("3D workspace pins Three.js outside Effectory core", async () => {
  const manifest = JSON.parse(await readFile(resolve(workspace, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
    scripts: Record<string, string>;
  };
  assert.equal(manifest.dependencies.three, "0.188.0");
  assert.match(manifest.scripts.dev, /vite/);
  assert.match(manifest.scripts.build, /tsc.*vite build/);
});

test("3D scene includes orbit controls, touch-friendly input and bounded rendering", async () => {
  const source = await readFile(resolve(workspace, "src/main.ts"), "utf8");
  assert.match(source, /OrbitControls/);
  assert.match(source, /enableDamping = true/);
  assert.match(source, /minDistance/);
  assert.match(source, /maxDistance/);
  assert.match(source, /setPixelRatio\(Math.min\(window.devicePixelRatio \|\| 1, 1.5\)\)/);
  assert.match(source, /1000 \/ 45/);
  assert.match(source, /prefers-reduced-motion/);
});

test("3D scene supports local PNG export and disposes resources", async () => {
  const source = await readFile(resolve(workspace, "src/main.ts"), "utf8");
  assert.match(source, /toBlob/);
  assert.match(source, /effectory-3d-scene\.png/);
  assert.match(source, /resizeObserver\.disconnect/);
  assert.match(source, /renderer\.dispose/);
  assert.match(source, /controls\.dispose/);
});

test("3D browser renderer remains outside Effectory background worker", async () => {
  const worker = await readFile(resolve("src/motion-worker.ts"), "utf8");
  assert.match(worker, /supportedEngines: \["browser-canvas", "remotion"\]/);
  assert.doesNotMatch(worker, /THREE|three\.js|OrbitControls/);
});

test("LUME alpha stack is documented as deferred instead of silently installed", async () => {
  const readme = await readFile(resolve(workspace, "README.md"), "utf8");
  const manifest = JSON.parse(await readFile(resolve(workspace, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
  };
  assert.equal(manifest.dependencies.lume, undefined);
  assert.match(readme, /0\.3\.0-alpha\.7/);
  assert.match(readme, /older Three\.js line/);
});
