import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const workspace = resolve("motion-workspaces/motion-canvas");

test("Motion Canvas workspace pins isolated renderer dependencies", async () => {
  const manifest = JSON.parse(await readFile(resolve(workspace, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
    scripts: Record<string, string>;
  };
  assert.equal(manifest.dependencies["@motion-canvas/core"], "3.17.2");
  assert.equal(manifest.dependencies["@motion-canvas/2d"], "3.17.2");
  assert.equal(manifest.devDependencies["@motion-canvas/vite-plugin"], "3.17.2");
  assert.equal(manifest.devDependencies["@motion-canvas/ffmpeg"], "1.1.1");
  assert.match(manifest.scripts.studio, /vite/);
  assert.match(manifest.scripts.build, /tsc.*vite build/);
});

test("Motion Canvas project registers the Effectory vector scene and FFmpeg exporter", async () => {
  const [project, scene, viteConfig] = await Promise.all([
    readFile(resolve(workspace, "src/project.ts"), "utf8"),
    readFile(resolve(workspace, "src/scenes/effectory-intro.tsx"), "utf8"),
    readFile(resolve(workspace, "vite.config.ts"), "utf8")
  ]);
  assert.match(project, /makeProject/);
  assert.match(project, /effectory-intro\?scene/);
  assert.match(scene, /makeScene2D/);
  assert.match(scene, /EFFECTORY/);
  assert.match(scene, /yield\* all/);
  assert.match(viteConfig, /motionCanvas\(\)/);
  assert.match(viteConfig, /ffmpeg\(\)/);
});

test("Motion Canvas is not falsely advertised as a background-worker engine", async () => {
  const worker = await readFile(resolve("src/motion-worker.ts"), "utf8");
  assert.match(worker, /supportedEngines: \["browser-canvas", "remotion"\]/);
  assert.doesNotMatch(worker, /renderMotionCanvasJob/);
});
