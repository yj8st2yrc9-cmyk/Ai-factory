import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/**
 * Thin wrapper around three's own OrbitControls (already pinch/rotate-aware on
 * touch out of the box) constrained to feel like an isometric board-game
 * camera rather than a free-fly camera, with a "detail" zoom-in and a
 * one-call reset back to the initial Empire City framing (spec §1: "pinch-
 * to-zoom, rotazione e ritorno alla vista iniziale").
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly home: { position: THREE.Vector3; target: THREE.Vector3 };

  constructor(domElement: HTMLElement, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(32, aspect, 1, 400);
    const home = new THREE.Vector3(46, 46, 46);
    this.camera.position.copy(home);
    this.camera.lookAt(0, 0, 0);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 95;
    // Keep the "isometric board" feel: don't allow the camera under the ground
    // plane or fully overhead, but still allow real rotation as the brief asks.
    this.controls.minPolarAngle = THREE.MathUtils.degToRad(25);
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(75);
    this.controls.target.set(0, 2, 0);
    this.controls.update();

    this.home = { position: home.clone(), target: this.controls.target.clone() };
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Smoothly frames a point (e.g. a selected building) for the "detail" view. */
  focusOn(point: THREE.Vector3, distance = 16): void {
    const direction = this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.copy(point);
    this.camera.position.copy(point.clone().add(direction.multiplyScalar(distance)));
  }

  resetView(): void {
    this.camera.position.copy(this.home.position);
    this.controls.target.copy(this.home.target);
    this.controls.update();
  }

  update(): void {
    this.controls.update();
  }

  dispose(): void {
    this.controls.dispose();
  }
}
