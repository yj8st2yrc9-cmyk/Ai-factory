import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import "./style.css";

const host = document.querySelector<HTMLDivElement>("#viewer");
const status = document.querySelector<HTMLSpanElement>("#status");
const resetButton = document.querySelector<HTMLButtonElement>("#reset");
const rotateButton = document.querySelector<HTMLButtonElement>("#rotate");
const screenshotButton = document.querySelector<HTMLButtonElement>("#screenshot");
if (!host || !status || !resetButton || !rotateButton || !screenshotButton) {
  throw new Error("THREE_STUDIO_DOM_NOT_READY");
}

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b0909");
scene.fog = new THREE.Fog("#0b0909", 8, 18);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
const initialCameraPosition = new THREE.Vector3(0, 1.1, 6.2);
camera.position.copy(initialCameraPosition);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false,
  powerPreference: "high-performance",
  preserveDrawingBuffer: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
host.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 3.2;
controls.maxDistance = 9;
controls.minPolarAngle = Math.PI * 0.22;
controls.maxPolarAngle = Math.PI * 0.78;
controls.target.set(0, 0.15, 0);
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

const object = new THREE.Group();
scene.add(object);

const bodyMaterial = new THREE.MeshStandardMaterial({
  color: "#171313",
  metalness: 0.82,
  roughness: 0.23
});
const accentMaterial = new THREE.MeshStandardMaterial({
  color: "#d92828",
  emissive: "#5c0808",
  emissiveIntensity: 1.1,
  metalness: 0.5,
  roughness: 0.28
});
const core = new THREE.Mesh(new THREE.TorusKnotGeometry(0.9, 0.27, 180, 24, 2, 3), bodyMaterial);
core.rotation.x = Math.PI * 0.12;
object.add(core);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(1.48, 0.018, 12, 160),
  accentMaterial
);
ring.rotation.x = Math.PI * 0.5;
ring.rotation.y = Math.PI * 0.12;
object.add(ring);

const orbitRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.75, 0.009, 8, 128),
  new THREE.MeshBasicMaterial({ color: "#8e2929", transparent: true, opacity: 0.8 })
);
orbitRing.rotation.set(1.0, 0.4, 0.25);
object.add(orbitRing);

const floor = new THREE.GridHelper(12, 32, "#592020", "#241515");
floor.position.y = -1.65;
(scene.add(floor));

const resizeObserver = new ResizeObserver(entries => {
  const rect = entries[0]?.contentRect;
  if (!rect || rect.width < 1 || rect.height < 1) return;
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
  renderer.setSize(rect.width, rect.height, false);
});
resizeObserver.observe(host);

let running = true;
let lastFrame = 0;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
if (reducedMotion.matches) controls.autoRotate = false;

function renderFrame(now: number): void {
  if (!running) return;
  requestAnimationFrame(renderFrame);
  if (now - lastFrame < 1000 / 45) return;
  lastFrame = now;
  controls.update();
  renderer.render(scene, camera);
}
requestAnimationFrame(renderFrame);

resetButton.addEventListener("click", () => {
  camera.position.copy(initialCameraPosition);
  controls.target.set(0, 0.15, 0);
  controls.update();
});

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
    link.download = "effectory-3d-scene.png";
    link.click();
    URL.revokeObjectURL(url);
    status.textContent = "Image saved locally";
  }, "image/png");
});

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

status.textContent = "Ready · drag to rotate · pinch to zoom";
window.addEventListener("beforeunload", () => {
  running = false;
  resizeObserver.disconnect();
  controls.dispose();
  scene.traverse(item => {
    if (item instanceof THREE.Mesh) {
      item.geometry.dispose();
      const material = item.material;
      if (Array.isArray(material)) material.forEach(entry => entry.dispose());
      else material.dispose();
    }
  });
  renderer.dispose();
});
