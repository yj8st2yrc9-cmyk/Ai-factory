import * as THREE from "three";
import { CameraController } from "./camera-controller";
import { palette } from "../theme";

export interface SceneUpdater {
  /** Called once per rendered frame (not per animation-paused frame) with elapsed seconds. */
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

/**
 * Owns the renderer, scene graph, lights, resize and the animation loop.
 * Districts/tower/trading-floor/cashflow register themselves as SceneUpdaters
 * so this file stays a thin, testable shell instead of a god-object.
 *
 * Performance choices (spec §7):
 *  - devicePixelRatio clamped to 2
 *  - render loop stops entirely on document.hidden (rAF loop, not setInterval)
 *  - dispose() walks the scene graph and frees GPU buffers/textures
 */
export class CityScene {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  readonly cameraController: CameraController;
  private readonly mount: HTMLElement;
  private readonly updaters = new Set<SceneUpdater>();
  private readonly clock = new THREE.Clock();
  private resizeObserver: ResizeObserver | null = null;
  private visibilityHandler = () => this.handleVisibilityChange();
  private running = false;
  private raycaster = new THREE.Raycaster();

  constructor(mount: HTMLElement) {
    this.mount = mount;
    this.scene.background = new THREE.Color(palette.anthracite);
    this.scene.fog = new THREE.FogExp2(palette.anthracite, 0.012);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(mount.clientWidth, mount.clientHeight);
    this.renderer.shadowMap.enabled = false; // baked-look via emissive/ambient instead — cheaper on iPad GPUs
    mount.appendChild(this.renderer.domElement);

    this.cameraController = new CameraController(mount, mount.clientWidth / Math.max(1, mount.clientHeight));

    this.buildLights();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(mount);
    document.addEventListener("visibilitychange", this.visibilityHandler);
  }

  private buildLights(): void {
    const ambient = new THREE.AmbientLight(0x8893a8, 0.55);
    const key = new THREE.DirectionalLight(palette.iceWhite, 0.9);
    key.position.set(30, 40, 20);
    const fillCyan = new THREE.PointLight(palette.cyan, 0.6, 80);
    fillCyan.position.set(-20, 12, -10);
    const fillGold = new THREE.PointLight(palette.gold, 0.5, 80);
    fillGold.position.set(20, 10, 15);
    this.scene.add(ambient, key, fillCyan, fillGold);
  }

  register(updater: SceneUpdater): void {
    this.updaters.add(updater);
  }

  unregister(updater: SceneUpdater): void {
    this.updaters.delete(updater);
    updater.dispose();
  }

  /** Converts a pointer/tap event to a ray for building selection (see scene/buildings.ts). */
  pick(ndcX: number, ndcY: number, targets: THREE.Object3D[]): THREE.Intersection[] {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.cameraController.camera);
    return this.raycaster.intersectObjects(targets, true);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  stop(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.1); // clamp to avoid a huge dt after a tab was hidden
    const elapsed = this.clock.getElapsedTime();
    this.cameraController.update();
    for (const u of this.updaters) u.update(dt, elapsed);
    this.renderer.render(this.scene, this.cameraController.camera);
  }

  private handleVisibilityChange(): void {
    if (document.hidden) this.stop();
    else this.start();
  }

  private handleResize(): void {
    const w = this.mount.clientWidth;
    const h = this.mount.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
    this.cameraController.setAspect(w / h);
  }

  dispose(): void {
    this.stop();
    document.removeEventListener("visibilitychange", this.visibilityHandler);
    this.resizeObserver?.disconnect();
    for (const u of [...this.updaters]) this.unregister(u);
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh || mesh.isMesh) {
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of materials) (m as THREE.Material | undefined)?.dispose();
      }
    });
    this.cameraController.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
