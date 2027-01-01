import * as THREE from "three";
import type { SceneUpdater } from "./city-scene";
import { palette } from "../theme";
import { equityRatio } from "../utils/money";
import { createLabelSprite, updateLabelSprite } from "./label-sprite";

const BASE_HEIGHT = 14;

/**
 * Central MEHY Tower. Height is purely `equityRatio(equity, initialEquity) * BASE_HEIGHT`
 * — it grows or shrinks only because the portfolio value actually changed (spec §1:
 * "niente crescita fittizia"). The lerp below only smooths the visual transition
 * between two real snapshots; it never animates toward a value nobody reported.
 */
export class MehyTower implements SceneUpdater {
  readonly group = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly label: THREE.Sprite;
  private targetHeight = BASE_HEIGHT;
  private currentHeight = BASE_HEIGHT;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.BoxGeometry(4, BASE_HEIGHT, 4);
    geometry.translate(0, 0.5, 0); // pivot at the base so scaling grows upward
    const material = new THREE.MeshStandardMaterial({
      color: palette.gold,
      metalness: 0.65,
      roughness: 0.28,
      emissive: new THREE.Color(palette.gold).multiplyScalar(0.08),
    });
    this.body = new THREE.Mesh(geometry, material);
    this.body.name = "mehy-tower";
    this.group.add(this.body);

    this.label = createLabelSprite("MEHY", { color: "#0B1120", fontSize: 44 });
    this.label.position.set(0, BASE_HEIGHT + 2, 0);
    this.group.add(this.label);

    scene.add(this.group);
  }

  /** Call whenever a new validated snapshot arrives. */
  setPortfolio(equity: number, initialEquity: number): void {
    const ratio = equityRatio(equity, initialEquity);
    this.targetHeight = Math.max(2, ratio * BASE_HEIGHT);
    const pct = ((ratio - 1) * 100).toFixed(1);
    updateLabelSprite(this.label, `MEHY ${pct}%`, ratio >= 1 ? "#2DD4A0" : "#FB7185");
  }

  update(dt: number): void {
    this.currentHeight = THREE.MathUtils.damp(this.currentHeight, this.targetHeight, 4, dt);
    this.body.scale.y = this.currentHeight / BASE_HEIGHT;
    this.label.position.y = this.currentHeight + 2;
  }

  dispose(): void {
    this.body.geometry.dispose();
    (this.body.material as THREE.Material).dispose();
    (this.label.material as THREE.SpriteMaterial).map?.dispose();
    (this.label.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
