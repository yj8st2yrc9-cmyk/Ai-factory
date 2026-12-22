import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadLocalGltfAsset, MAX_ASSET_BYTES } from "./asset-loader";
import "./style.css";

const host = document.querySelector<HTMLDivElement>("#viewer");
const status = document.querySelector<HTMLSpanElement>("#status");
const resetButton = document.querySelector<HTMLButtonElement>("#reset");
const rotateButton = document.querySelector<HTMLButtonElement>("#rotate");
const screenshotButton = document.querySelector<HTMLButtonElement>("#screenshot");
const fileInput = document.querySelector<HTMLInputElement>("#model-files");
const assetName = document.querySelector<HTMLSpanElement>("#asset-name");
const colorInput = document.querySelector<HTMLInputElement>("#material-color");
const metalnessInput = document.querySelector<HTMLInputElement>("#material-metalness");
const roughnessInput = document.querySelector<HTMLInputElement>("#material-roughness");
const metalnessValue = document.querySelector<HTMLOutputElement>("#metalness-value");
const roughnessValue = document.querySelector<HTMLOutputElement>("#roughness-value");
if (!host || !status || !resetButton || !rotateButton || !screenshotButton || !fileInput ||
    !assetName || !colorInput || !metalnessInput || !roughnessInput || !metalnessValue || !roughnessValue) {
  throw new Error("THREE_STUDIO_DOM_NOT_READY");
}

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b0909");
scene.fog = new THREE.Fog("#0b0909", 8, 18);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
host.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 0.2;
controls.maxDistance = 100;
controls.minPolarAngle = Math.PI * 0.04;
controls.maxPolarAngle = Math.PI * 0.96;
controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
controls.autoRotateSpeed = 1.2;

scene.add(new THREE.HemisphereLight("#f4dddd", "#180909", 2.0));
const keyLight = new THREE.DirectionalLight("#fff0e8", 3.2);
keyLight.position.set(3, 5, 4);
scene.add(keyLight);
const rimLight = new THREE.PointLight("#ff2525", 38, 10, 2);
rimLight.position.set(-3, 1.5, -2);
scene.add(rimLight);
const fillLight = new THREE.PointLight("#a83a3a", 16, 8, 2);
fillLight.position.set(2, -1, 3);
scene.add(fillLight);

const demoObject = new THREE.Group();
scene.add(demoObject);
const demoMaterial = new THREE.MeshStandardMaterial({ color: "#171313", metalness: 0.82, roughness: 0.23 });
const accentMaterial = new THREE.MeshStandardMaterial({ color: "#d92828", emissive: "#5c0808", emissiveIntensity: 1.1, metalness: 0.5, roughness: 0.28 });
const core = new THREE.Mesh(new THREE.TorusKnotGeometry(0.9, 0.27, 180, 24, 2, 3), demoMaterial);
core.rotation.x = Math.PI * 0.12;
demoObject.add(core);
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.018, 12, 160), accentMaterial);
ring.rotation.x = Math.PI * 0.5;
ring.rotation.y = Math.PI * 0.12;
demoObject.add(ring);
const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.009, 8, 128), new THREE.MeshBasicMaterial({ color: "#8e2929", transparent: true, opacity: 0.8 }));
orbitRing.rotation.set(1.0, 0.4, 0.25);
demoObject.add(orbitRing);
const floor = new THREE.GridHelper(12, 32, "#592020", "#241515");
floor.position.y = -1.65;
scene.add(floor);

let currentAsset: Awaited<ReturnType<typeof loadLocalGltfAsset>> | undefined;
let selectedMaterials: THREE.MeshStandardMaterial[] = [demoMaterial, accentMaterial];
let lastFrame = 0;
let running = true;
const resizeObserver = new ResizeObserver(entries => {
  const rect = entries[0]?.contentRect;
  if (!rect || rect.width < 1 || rect.height < 1) return;
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
  renderer.setSize(rect.width, rect.height, false);
});
resizeObserver.observe(host);

function fitObject(target: THREE.Object3D): void {
  target.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(target);
  if (bounds.isEmpty()) throw new Error("ASSET_EMPTY_SCENE");
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) throw new Error("ASSET_INVALID_BOUNDS");
  target.position.sub(sphere.center);
  controls.target.set(0, 0, 0);
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const distance = (sphere.radius / Math.sin(fov / 2)) * 1.35;
  camera.position.set(distance * 0.15, distance * 0.12, distance);
  controls.minDistance = Math.max(sphere.radius * 0.15, 0.05);
  controls.maxDistance = Math.max(sphere.radius * 12, controls.minDistance + 1);
  camera.near = Math.max(distance / 1000, 0.001);
  camera.far = Math.max(distance * 100, 100);
  camera.updateProjectionMatrix();
  controls.update();
}

function selectMaterials(root: THREE.Object3D): void {
  selectedMaterials = [];
  root.traverse(item => {
    if (!(item instanceof THREE.Mesh)) return;
    const materials = Array.isArray(item.material) ? item.material : [item.material];
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhysicalMaterial) selectedMaterials.push(material);
    }
  });
  const first = selectedMaterials[0];
  if (first) {
    colorInput.value = `#${first.color.getHexString()}`;
    metalnessInput.value = String(first.metalness);
    roughnessInput.value = String(first.roughness);
  }
  metalnessValue.value = metalnessInput.value;
  roughnessValue.value = roughnessInput.value;
}

function disposeDemo(): void {
  demoObject.traverse(item => {
    if (!(item instanceof THREE.Mesh)) return;
    item.geometry.dispose();
    const materials = Array.isArray(item.material) ? item.material : [item.material];
    materials.forEach(material => material.dispose());
  });
}

function updateMaterialControls(): void {
  for (const material of selectedMaterials) {
    material.color.set(colorInput.value);
    material.metalness = Number(metalnessInput.value);
    material.roughness = Number(roughnessInput.value);
    material.needsUpdate = true;
  }
  metalnessValue.value = metalnessInput.value;
  roughnessValue.value = roughnessInput.value;
}
colorInput.addEventListener("input", updateMaterialControls);
metalnessInput.addEventListener("input", updateMaterialControls);
roughnessInput.addEventListener("input", updateMaterialControls);

fileInput.addEventListener("change", async () => {
  const files = Array.from(fileInput.files ?? []);
  if (!files.length) return;
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (total > MAX_ASSET_BYTES) {
    status.textContent = "Asset exceeds 50 MiB limit";
    fileInput.value = "";
    return;
  }
  fileInput.disabled = true;
  status.textContent = "Loading local model…";
  let nextAsset: Awaited<ReturnType<typeof loadLocalGltfAsset>> | undefined;
  try {
    nextAsset = await loadLocalGltfAsset(files);
    fitObject(nextAsset.scene);
    if (currentAsset) {
      scene.remove(currentAsset.scene);
      currentAsset.dispose();
    } else {
      scene.remove(demoObject);
      disposeDemo();
    }
    currentAsset = nextAsset;
    scene.add(nextAsset.scene);
    selectMaterials(nextAsset.scene);
    assetName.textContent = nextAsset.name;
    status.textContent = "Model loaded locally · external resources blocked";
  } catch (error) {
    if (nextAsset && nextAsset !== currentAsset) nextAsset.dispose();
    status.textContent = error instanceof Error ? error.message : "ASSET_LOAD_FAILED";
  } finally {
    fileInput.disabled = false;
    fileInput.value = "";
  }
});

resetButton.addEventListener("click", () => fitObject(currentAsset?.scene ?? demoObject));
rotateButton.addEventListener("click", () => {
  controls.autoRotate = !controls.autoRotate;
  rotateButton.textContent = `Auto rotate: ${controls.autoRotate ? "on" : "off"}`;
  rotateButton.setAttribute("aria-pressed", String(controls.autoRotate));
});
screenshotButton.addEventListener("click", () => {
  renderer.render(scene, camera);
  renderer.domElement.toBlob(blob => {
    if (!blob) {
      status.textContent = "IMAGE_EXPORT_FAILED";
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "effectory-3d-asset.png";
    link.click();
    URL.revokeObjectURL(url);
    status.textContent = "Image saved locally";
  }, "image/png");
});

function renderFrame(now: number): void {
  if (!running) return;
  requestAnimationFrame(renderFrame);
  if (now - lastFrame < 1000 / 45) return;
  lastFrame = now;
  controls.update();
  renderer.render(scene, camera);
}
requestAnimationFrame(renderFrame);

renderer.domElement.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  running = false;
  status.textContent = "WebGL context lost — reload the page to restart";
});
renderer.domElement.addEventListener("webglcontextrestored", () => {
  running = true;
  status.textContent = "3D scene restored";
  requestAnimationFrame(renderFrame);
});
status.textContent = "Ready · import GLB/GLTF · drag to rotate · pinch to zoom";
window.addEventListener("beforeunload", () => {
  running = false;
  resizeObserver.disconnect();
  controls.dispose();
  currentAsset?.dispose();
  disposeDemo();
  renderer.dispose();
});
