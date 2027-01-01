import * as THREE from "three";
import type { SceneUpdater } from "./city-scene";
import type { Flow } from "../contract/schema";
import { palette } from "../theme";

const CAPACITY = 48;
const LIQUIDITY_POINT = new THREE.Vector3(0, 1.2, 0); // base of the MEHY tower
const TREASURY_POINT = new THREE.Vector3(0, 6, 0); // upper tower — fee sink

interface ActiveParticle {
  curve: THREE.QuadraticBezierCurve3;
  t: number;
  speed: number;
  colorHex: number;
  slot: number;
}

/**
 * Animates money flow along curved arcs between the liquidity reserve, a
 * building, and the treasury (spec §2). Only flows whose `id` has not been
 * seen before are animated — replaying the same snapshot never re-spawns a
 * particle, and an empty `flows` array means the city is "alive but idle"
 * (no particles in flight), never a fabricated idle pulse.
 */
export class CashflowSystem implements SceneUpdater {
  readonly mesh: THREE.InstancedMesh;
  private readonly seenFlowIds = new Set<string>();
  private active: ActiveParticle[] = [];
  private freeSlots: number[] = Array.from({ length: CAPACITY }, (_, i) => i);

  constructor(
    scene: THREE.Scene,
    private readonly resolveBuildingPosition: (symbol: string) => THREE.Vector3 | null,
    private readonly isPaused: () => boolean,
    private readonly isReducedMode: () => boolean,
  ) {
    const geometry = new THREE.IcosahedronGeometry(0.22, 0);
    const material = new THREE.MeshStandardMaterial({ metalness: 0.2, roughness: 0.3, emissiveIntensity: 0.6 });
    this.mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // BUGFIX (found in manual review, never executed before this point): count must stay at
    // CAPACITY — InstancedMesh only draws instances below `count`, so leaving it at 0 meant
    // every particle was correctly positioned but never actually drawn. Unused slots are kept
    // invisible by parking them at y=-999 (below), not by excluding them from the draw count.
    this.mesh.count = CAPACITY;
    this.mesh.name = "cashflow-particles";
    scene.add(this.mesh);
    // Instances start off-screen so an unused slot never renders a stray dot.
    const dummy = new THREE.Object3D();
    dummy.position.set(0, -999, 0);
    dummy.updateMatrix();
    for (let i = 0; i < CAPACITY; i++) this.mesh.setMatrixAt(i, dummy.matrix);
  }

  /** Call every time a new snapshot arrives. Diff is internal via `seenFlowIds`. */
  ingestFlows(flows: Flow[]): void {
    const newFlows = flows.filter((f) => !this.seenFlowIds.has(f.id));
    for (const f of newFlows) {
      this.seenFlowIds.add(f.id);
      this.spawn(f);
    }
  }

  /**
   * Clears the "already animated" memory and parks every particle off-screen again.
   * Required when the data source itself is swapped (e.g. switching the demo scenario,
   * or reconnecting to a different live snapshot) — otherwise flow ids that happen to
   * repeat across sources would be silently treated as already-seen and never animate.
   */
  reset(): void {
    this.seenFlowIds.clear();
    const dummy = new THREE.Object3D();
    dummy.position.set(0, -999, 0);
    dummy.updateMatrix();
    for (let i = 0; i < CAPACITY; i++) this.mesh.setMatrixAt(i, dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.active = [];
    this.freeSlots = Array.from({ length: CAPACITY }, (_, i) => i);
  }

  private spawn(flow: Flow): void {
    if (this.isReducedMode() && this.active.length >= CAPACITY / 2) return; // fewer concurrent particles in reduced mode
    const slot = this.freeSlots.pop();
    if (slot === undefined) return; // capacity reached — event is still recorded in the Journal panel, just not animated

    const buildingPoint = flow.symbol ? this.resolveBuildingPosition(flow.symbol) : null;
    const target = buildingPoint ?? TREASURY_POINT;
    let start: THREE.Vector3;
    let end: THREE.Vector3;
    let colorHex: number;

    if (flow.type === "simulated_buy") {
      start = LIQUIDITY_POINT;
      end = target;
      colorHex = palette.cyan;
    } else if (flow.type === "simulated_sell") {
      start = target;
      end = LIQUIDITY_POINT;
      colorHex = palette.green;
    } else {
      start = target;
      end = TREASURY_POINT;
      colorHex = palette.amber;
    }

    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 4, 0));
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    // Larger notional -> slightly faster, more energetic arc; never duplicates the same event twice.
    const speed = THREE.MathUtils.clamp(0.25 + flow.amount / 400_000, 0.25, 1.2);
    this.active.push({ curve, t: 0, speed, colorHex, slot });
    this.mesh.setColorAt(slot, new THREE.Color(colorHex));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    if (this.isPaused() || this.active.length === 0) return;
    const dummy = new THREE.Object3D();
    const stillActive: ActiveParticle[] = [];
    for (const p of this.active) {
      p.t += dt * p.speed;
      if (p.t >= 1) {
        dummy.position.set(0, -999, 0);
        dummy.updateMatrix();
        this.mesh.setMatrixAt(p.slot, dummy.matrix);
        this.freeSlots.push(p.slot);
        continue;
      }
      const point = p.curve.getPoint(p.t);
      dummy.position.copy(point);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(p.slot, dummy.matrix);
      stillActive.push(p);
    }
    this.active = stillActive;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}
