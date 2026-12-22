import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const workspace = resolve("motion-workspaces/2d");

test("2D workspace pins isolated Anime.js, Konva and GIF encoder dependencies", async () => {
  const manifest = JSON.parse(await readFile(resolve(workspace, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
    scripts: Record<string, string>;
  };
  assert.equal(manifest.dependencies.animejs, "5.1.0");
  assert.equal(manifest.dependencies.konva, "10.14.0");
  assert.equal(manifest.dependencies.gifenc, "1.0.3");
  assert.match(manifest.scripts.dev, /vite/);
  assert.match(manifest.scripts.build, /tsc.*vite build/);
});

test("GIF exporter enforces frame, dimension, palette and output limits", async () => {
  const source = await readFile(resolve(workspace, "src/gif-export.ts"), "utf8");
  assert.match(source, /MAX_DIMENSION = 640/);
  assert.match(source, /MAX_FRAMES = 60/);
  assert.match(source, /DEFAULT_MAX_BYTES = 8 \* 1024 \* 1024/);
  assert.match(source, /GIF_FRAME_COUNT_OUT_OF_RANGE/);
  assert.match(source, /GIF_OUTPUT_SIZE_LIMIT_EXCEEDED/);
  assert.match(source, /quantize\(pixels, maxColors\)/);
  assert.match(source, /applyPalette\(pixels, palette\)/);
  assert.match(source, /encoder\.finish\(\)/);
});

test("2D studio uses Konva scene graph, Anime.js preview and local GIF download", async () => {
  const [main, html, readme] = await Promise.all([
    readFile(resolve(workspace, "src/main.ts"), "utf8"),
    readFile(resolve(workspace, "index.html"), "utf8"),
    readFile(resolve(workspace, "README.md"), "utf8")
  ]);
  assert.match(main, /from "animejs"/);
  assert.match(main, /from "konva"/);
  assert.match(main, /encodeCanvasGif/);
  assert.match(main, /image\/gif/);
  assert.match(main, /createObjectURL/);
  assert.match(html, /Export GIF/);
  assert.match(readme, /not uploaded/);
});

test("2D browser renderer remains outside the Effectory background worker", async () => {
  const worker = await readFile(resolve("src/motion-worker.ts"), "utf8");
  assert.match(worker, /supportedEngines: \["browser-canvas", "remotion"\]/);
  assert.doesNotMatch(worker, /encodeCanvasGif/);
});
