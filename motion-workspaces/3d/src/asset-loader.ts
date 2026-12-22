import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const MAX_ASSET_FILES = 32;
export const MAX_ASSET_BYTES = 50 * 1024 * 1024;
export const MAX_ASSET_MESHES = 1_000;
export const MAX_ASSET_VERTICES = 2_000_000;

const ALLOWED_EXTENSIONS = new Set(["glb", "gltf", "bin", "png", "jpg", "jpeg", "webp", "ktx2"]);

function extensionOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export function validateLocalAssetFiles(files: File[]): void {
  if (files.length < 1 || files.length > MAX_ASSET_FILES) throw new Error("ASSET_FILE_COUNT_OUT_OF_RANGE");
  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 1 || totalBytes > MAX_ASSET_BYTES) throw new Error("ASSET_TOTAL_SIZE_OUT_OF_RANGE");
  const models = files.filter(file => ["glb", "gltf"].includes(extensionOf(file.name)));
  if (models.length !== 1) throw new Error("ASSET_REQUIRES_ONE_GLB_OR_GLTF");
  const names = new Set<string>();
  for (const file of files) {
    const normalized = file.name.split(/[\\/]/).pop()?.toLowerCase() ?? "";
    if (!normalized || normalized !== file.name.toLowerCase() || !ALLOWED_EXTENSIONS.has(extensionOf(file.name))) {
      throw new Error("ASSET_FILE_TYPE_OR_NAME_NOT_ALLOWED");
    }
    if (names.has(normalized)) throw new Error("ASSET_DUPLICATE_FILENAME");
    names.add(normalized);
  }
}

function disposeObject(root: THREE.Object3D): void {
  root.traverse(item => {
    if (!(item instanceof THREE.Mesh)) return;
    item.geometry.dispose();
    const materials = Array.isArray(item.material) ? item.material : [item.material];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
  });
}

export interface LoadedLocalAsset {
  scene: THREE.Group;
  name: string;
  dispose: () => void;
}

export async function loadLocalGltfAsset(files: File[]): Promise<LoadedLocalAsset> {
  validateLocalAssetFiles(files);
  const modelFile = files.find(file => ["glb", "gltf"].includes(extensionOf(file.name)));
  if (!modelFile) throw new Error("ASSET_MODEL_NOT_FOUND");

  const objectUrls = new Map<string, string>();
  for (const file of files) if (file !== modelFile) objectUrls.set(file.name.toLowerCase(), URL.createObjectURL(file));

  const manager = new THREE.LoadingManager();
  manager.setURLModifier(requestedUrl => {
    if (requestedUrl.startsWith("data:") || requestedUrl.startsWith("blob:")) return requestedUrl;
    if (/^(https?:)?\\/\\//i.test(requestedUrl) || requestedUrl.startsWith("/") || requestedUrl.includes(":")) {
      throw new Error("ASSET_EXTERNAL_RESOURCE_BLOCKED");
    }
    const cleanName = decodeURIComponent(requestedUrl.split(/[?#]/)[0] ?? "").split("/").pop()?.toLowerCase();
    const localUrl = cleanName ? objectUrls.get(cleanName) : undefined;
    if (!localUrl) throw new Error("ASSET_DEPENDENCY_NOT_SELECTED");
    return localUrl;
  });

  try {
    const loader = new GLTFLoader(manager);
    const gltf = await loader.parseAsync(await modelFile.arrayBuffer(), "");
    let meshCount = 0;
    let vertexCount = 0;
    gltf.scene.traverse(item => {
      if (!(item instanceof THREE.Mesh)) return;
      meshCount += 1;
      vertexCount += item.geometry.getAttribute("position")?.count ?? 0;
    });
    if (meshCount > MAX_ASSET_MESHES || vertexCount > MAX_ASSET_VERTICES) {
      disposeObject(gltf.scene);
      throw new Error("ASSET_COMPLEXITY_LIMIT_EXCEEDED");
    }
    let disposed = false;
    return {
      scene: gltf.scene,
      name: modelFile.name,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        disposeObject(gltf.scene);
        for (const url of objectUrls.values()) URL.revokeObjectURL(url);
      }
    };
  } catch (error) {
    for (const url of objectUrls.values()) URL.revokeObjectURL(url);
    throw error;
  }
}
