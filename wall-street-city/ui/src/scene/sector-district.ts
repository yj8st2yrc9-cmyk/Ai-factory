import * as THREE from "three";
import type { SceneUpdater } from "./city-scene";
import type { Position } from "../contract/schema";
import { pnlColor, sectorColor } from "../theme";
import { createLabelSprite } from "./label-sprite";

const CAPACITY = 96; // InstancedMesh is pre-allocated once; exceeding it truncates (never fabricated) — see notes below
const SECTOR_RADIUS = 20;
const GRID_GAP = 2.4;
const HEIGHT_SCALE = 1 / 180_000; // cents -> scene units, tuned for the demo fixture's magnitude
const MAX_HEIGHT = 16;

interface InstanceRecord {
  position: Position;
  targetHeight: number;
  currentHeight: number;
  baseX: number;
  baseZ: number;
}

/**
 * One InstancedMesh for every traded position, grouped into sector clusters
 * around the Empire City centre. Height = exposure (scaled), colour =
 * pnlPct via theme.pnlColor — missing pnlPct renders neutral slate, never
 * green/red (spec §1 §: "altezza = esposizione, colore ... = rendimento").
 */
export class SectorDistrict implements SceneUpdater {
  readonly mesh: THREE.InstancedMesh;
  private readonly sectorLabels = new THREE.Group();
  private records: InstanceRecord[] = [];
  private truncatedCount = 0;

  constructor(private readonly scene: THREE.Scene) {
    const geometry = new THREE.BoxGeometry(1.6, 1, 1.6);
    geometry.translate(0, 0.5, 0);
    const material = new THREE.MeshStandardMaterial({ metalness: 0.4, roughness: 0.45 });
    this.mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.name = "sector-district";
    scene.add(this.mesh, this.sectorLabels);
  }

  getPickTargets(): THREE.Object3D[] {
    return [this.mesh];
  }

  resolveInstanceId(instanceId: number): Position | null {
    return this.records[instanceId]?.position ?? null;
  }

  /** Public, read-only lookup for other systems (cashflow curves, camera focus) — never exposes the internal record array. */
  getPlacement(symbol: string): { x: number; z: number; height: number } | null {
    const record = this.records.find((r) => r.position.symbol === symbol);
    return record ? { x: record.baseX, z: record.baseZ, height: record.currentHeight } : null;
  }

  /** Returns how many positions couldn't be placed because CAPACITY was exceeded (surfaced in the UI, never silently dropped). */
  getTruncatedCount(): number {
    return this.truncatedCount;
  }

  setPositions(positions: Position[]): void {
    const bySector = new Map<string, Position[]>();
    for (const p of positions) {
      const list = bySector.get(p.sector) ?? [];
      list.push(p);
      bySector.set(p.sector, list);
    }

    const sectors = [...bySector.keys()];
    const records: InstanceRecord[] = [];
    const dummy = new THREE.Object3D();

    sectors.forEach((sector, sectorIndex) => {
      const angle = (sectorIndex / Math.max(1, sectors.length)) * Math.PI * 2;
      const cx = Math.cos(angle) * SECTOR_RADIUS;
      const cz = Math.sin(angle) * SECTOR_RADIUS;

      const label = createLabelSprite(sector.toUpperCase(), { color: "#94A3B8", fontSize: 30 });
      label.position.set(cx, 3, cz);
      this.sectorLabels.add(label);

      const list = bySector.get(sector)!;
      const perRow = Math.ceil(Math.sqrt(list.length));
      list.forEach((position, i) => {
        if (records.length >= CAPACITY) return;
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        const baseX = cx + (col - perRow / 2) * GRID_GAP;
        const baseZ = cz + (row - perRow / 2) * GRID_GAP;
        const targetHeight = THREE.MathUtils.clamp(position.exposure * HEIGHT_SCALE, 0.6, MAX_HEIGHT);
        const existing = this.records.find((r) => r.position.symbol === position.symbol);
        records.push({
          position,
          targetHeight,
          currentHeight: existing?.currentHeight ?? 0.1,
          baseX,
          baseZ,
        });
      });
    });

    this.truncatedCount = Math.max(0, positions.length - records.length);
    this.records = records;
    this.mesh.count = records.length;

    records.forEach((r, i) => {
      dummy.position.set(r.baseX, 0, r.baseZ);
      dummy.scale.set(1, Math.max(0.01, r.currentHeight), 1);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, new THREE.Color(pnlColor(r.position.pnlPct)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    if (this.records.length === 0) return;
    const dummy = new THREE.Object3D();
    let changed = false;
    this.records.forEach((r, i) => {
      if (Math.abs(r.currentHeight - r.targetHeight) > 0.001) {
        r.currentHeight = THREE.MathUtils.damp(r.currentHeight, r.targetHeight, 5, dt);
        changed = true;
      }
      dummy.position.set(r.baseX, 0, r.baseZ);
      dummy.scale.set(1, Math.max(0.01, r.currentHeight), 1);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    });
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.sectorLabels.children.forEach((child) => {
      const sprite = child as THREE.Sprite;
      (sprite.material.map as THREE.Texture | null)?.dispose();
      sprite.material.dispose();
    });
    this.mesh.removeFromParent();
    this.sectorLabels.removeFromParent();
  }
}
