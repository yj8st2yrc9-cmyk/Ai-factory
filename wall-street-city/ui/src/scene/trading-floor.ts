import * as THREE from "three";
import type { SceneUpdater } from "./city-scene";
import type { Bot, BotState } from "../contract/schema";
import { TRADING_FLOOR_ROLES, type TradingFloorRole } from "../contract/schema";
import { botStateColor, palette } from "../theme";
import { createLabelSprite, updateLabelSprite } from "./label-sprite";

const FLOOR_RADIUS = 34;

interface Station {
  role: TradingFloorRole;
  group: THREE.Group;
  light: THREE.Mesh;
  label: THREE.Sprite;
  state: BotState;
}

/**
 * Seven fixed role stations (spec §3). RISK sits on its own elevated,
 * physically separate platform with a veto beam. SNIPER is visually tagged
 * "observation only" — no station in this file ever gets an execute control;
 * that capability simply does not exist anywhere in this UI.
 */
export class TradingFloor implements SceneUpdater {
  private readonly group = new THREE.Group();
  private readonly stations = new Map<TradingFloorRole, Station>();
  private readonly riskBeam: THREE.Mesh;
  private riskBlocked = false;

  constructor(scene: THREE.Scene, private readonly isPaused: () => boolean) {
    TRADING_FLOOR_ROLES.forEach((role, i) => {
      const angle = (i / TRADING_FLOOR_ROLES.length) * Math.PI * 2 + Math.PI / 7;
      const isRisk = role === "RISK";
      const radius = isRisk ? FLOOR_RADIUS + 10 : FLOOR_RADIUS;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const station = this.buildStation(role, isRisk);
      station.group.position.set(x, isRisk ? 1.2 : 0, z); // RISK's control room is physically elevated
      this.group.add(station.group);
      this.stations.set(role, station);
    });

    // Veto beam, hidden until a validated snapshot actually reports RISK as "blocked".
    const beamGeo = new THREE.CylinderGeometry(0.08, 0.6, 6, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({ color: palette.amber, transparent: true, opacity: 0 });
    this.riskBeam = new THREE.Mesh(beamGeo, beamMat);
    const riskStation = this.stations.get("RISK")!;
    this.riskBeam.position.set(0, 3.5, 0);
    riskStation.group.add(this.riskBeam);

    scene.add(this.group);
  }

  private buildStation(role: TradingFloorRole, isRisk: boolean): Station {
    const group = new THREE.Group();

    const pedestalGeo = new THREE.CylinderGeometry(isRisk ? 2.2 : 1.4, isRisk ? 2.6 : 1.6, isRisk ? 1.2 : 0.6, 16);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: isRisk ? 0x1e293b : 0x16213a,
      metalness: 0.5,
      roughness: 0.5,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.userData.role = role;
    group.add(pedestal);

    const light = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 16, 16),
      new THREE.MeshStandardMaterial({ color: botStateColor.offline, emissive: botStateColor.offline, emissiveIntensity: 1 }),
    );
    light.position.y = (isRisk ? 1.2 : 0.6) + 0.5;
    light.userData.role = role;
    group.add(light);

    const label = createLabelSprite(role, { color: "#F8FAFC", fontSize: 32 });
    label.position.y = light.position.y + 1.4;
    group.add(label);

    if (role === "SNIPER") {
      const tag = createLabelSprite("OSSERVAZIONE", { color: "#94A3B8", fontSize: 22 });
      tag.position.y = label.position.y + 0.9;
      tag.scale.set(3, 0.7, 1);
      group.add(tag);
    }

    return { role, group, light, label, state: "offline" };
  }

  /** Exposes station hit-targets for the raycaster-based tap selection in main.ts. */
  getPickTargets(): THREE.Object3D[] {
    return [...this.stations.values()].flatMap((s) => s.group.children);
  }

  resolveRoleFromObject(object: THREE.Object3D): TradingFloorRole | null {
    let node: THREE.Object3D | null = object;
    while (node) {
      if (node.userData.role) return node.userData.role as TradingFloorRole;
      node = node.parent;
    }
    return null;
  }

  /**
   * Applies the latest snapshot's bots[]. A role with no matching bot id is
   * rendered "offline" — never "active" without verified data (spec §3).
   */
  setBots(bots: Bot[]): void {
    const byId = new Map(bots.map((b) => [b.id.toUpperCase(), b]));
    for (const role of TRADING_FLOOR_ROLES) {
      const station = this.stations.get(role)!;
      const bot = byId.get(role);
      const state: BotState = bot?.state ?? "offline";
      station.state = state;
      const color = botStateColor[state];
      const material = station.light.material as THREE.MeshStandardMaterial;
      material.color.setHex(color);
      material.emissive.setHex(color);
      updateLabelSprite(station.label, `${role} · ${state}`, "#F8FAFC");

      if (role === "RISK") {
        this.riskBlocked = state === "blocked";
        (this.riskBeam.material as THREE.MeshBasicMaterial).opacity = this.riskBlocked ? 0.55 : 0;
      }
    }
  }

  update(dt: number, elapsed: number): void {
    if (this.isPaused()) return;
    if (this.riskBlocked) {
      const pulse = 0.4 + Math.sin(elapsed * 4) * 0.2;
      (this.riskBeam.material as THREE.MeshBasicMaterial).opacity = pulse + 0.2;
    }
    for (const station of this.stations.values()) {
      if (station.state === "analysing") {
        const mat = station.light.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.6 + Math.sin(elapsed * 5 + station.group.position.x) * 0.4;
      }
    }
  }

  dispose(): void {
    for (const station of this.stations.values()) {
      station.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
        }
        const sprite = obj as THREE.Sprite;
        if ((sprite as THREE.Sprite).isSprite) {
          (sprite.material.map as THREE.Texture | null)?.dispose();
          sprite.material.dispose();
        }
      });
    }
    this.riskBeam.geometry.dispose();
    (this.riskBeam.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
