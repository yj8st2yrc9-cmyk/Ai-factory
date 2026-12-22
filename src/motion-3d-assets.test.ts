import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const workspace = resolve("motion-workspaces/3d");

test("3D asset workspace includes local GLTF loader and explicit file bounds", async () => {
  const [loader, manifest] = await Promise.all([
    readFile(resolve(workspace, "src/asset-loader.ts"), "utf8"),
    readFile(resolve(workspace, "package.json"), "utf8")
  ]);
  assert.match(manifest, /"three": "0\.188\.0"/);
  assert.match(loader, /GLTFLoader/);
  assert.match(loader, /MAX_ASSET_FILES = 32/);
  assert.match(loader, /MAX_ASSET_BYTES = 50 \* 1024 \* 1024/);
  assert.match(loader, /MAX_ASSET_MESHES = 1_000/);
  assert.match(loader, /MAX_ASSET_VERTICES = 2_000_000/);
  assert.match(loader, /ASSET_DUPLICATE_FILENAME/);
  assert.match(loader, /"png", "jpg", "jpeg", "webp"/);
  assert.doesNotMatch(loader, /"ktx2"/);
});

test("GLTF resource resolver blocks remote and unselected external resources", async () => {
  const loader = await readFile(resolve(workspace, "src/asset-loader.ts"), "utf8");
  assert.match(loader, /ASSET_EXTERNAL_RESOURCE_BLOCKED/);
  assert.match(loader, /ASSET_DEPENDENCY_NOT_SELECTED/);
  assert.match(loader, /setURLModifier/);
  assert.match(loader, /URL\.createObjectURL/);
  assert.match(loader, /URL\.revokeObjectURL/);
});

test("3D studio exposes model import, framing, material controls and local screenshot", async () => {
  const [html, main, readme] = await Promise.all([
    readFile(resolve(workspace, "index.html"), "utf8"),
    readFile(resolve(workspace, "src/main.ts"), "utf8"),
    readFile(resolve(workspace, "README.md"), "utf8")
  ]);
  assert.match(html, /accept="\.glb,\.gltf,\.bin/);
  assert.match(html, /Material Studio/);
  assert.match(main, /loadLocalGltfAsset/);
  assert.match(main, /fitObject/);
  assert.match(main, /metalness/);
  assert.match(main, /roughness/);
  assert.match(main, /effectory-3d-asset\.png/);
  assert.match(readme, /50 MiB/);
  assert.match(readme, /never uploaded|No server upload/);
});

test("asset replacement and page shutdown release loaded model resources", async () => {
  const [main, loader] = await Promise.all([
    readFile(resolve(workspace, "src/main.ts"), "utf8"),
    readFile(resolve(workspace, "src/asset-loader.ts"), "utf8")
  ]);
  assert.match(main, /currentAsset\.dispose\(\)/);
  assert.match(main, /currentAsset\?\.dispose\(\)/);
  assert.match(loader, /geometry\.dispose\(\)/);
  assert.match(loader, /material\.dispose\(\)/);
  assert.match(loader, /disposed = true/);
});
