/**
 * Object-Pooled 3D Jakarta Traffic Manager for TJ WEAVE 3D
 * Zero per-frame mesh allocations (60fps mobile stable).
 * Supports Near-Miss / Super-Close detection, Combo Chain & Recovery Comeback Boost (+15%).
 */

import { BUSWAY_LANE, LANES, LANE_WIDTH } from "./gameConfig.js";
import { createTrafficVehicleMesh } from "./assetFactory.js";

const VEHICLE_SPECS = [
  { type: "ojol", halfW: 0.42, halfL: 0.9, speedMin: 16, speedMax: 24, weight: 22 },
  { type: "bajaj", halfW: 0.65, halfL: 1.05, speedMin: 12, speedMax: 18, weight: 18 },
  { type: "angkot", halfW: 0.78, halfL: 1.6, speedMin: 14, speedMax: 21, weight: 18 },
  { type: "car", halfW: 0.82, halfL: 1.65, speedMin: 18, speedMax: 27, weight: 24 },
  { type: "truck", halfW: 0.95, halfL: 2.4, speedMin: 12, speedMax: 17, weight: 10 },
  { type: "slowBus", halfW: 0.96, halfL: 2.45, speedMin: 15, speedMax: 20, weight: 8 },
];

const PLAYER_HALF_W = 0.88;
const PLAYER_HALF_L = 2.25;

export class TrafficManager {
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.spawnTimer = 0.6;
    this._initPool();
  }

  _initPool() {
    // Pre-build 24 pooled 3D vehicles covering all 6 Jakarta vehicle types
    const counts = { ojol: 5, bajaj: 4, angkot: 4, car: 6, truck: 3, slowBus: 2 };
    let variant = 0;

    for (const spec of VEHICLE_SPECS) {
      const n = counts[spec.type] || 3;
      for (let i = 0; i < n; i++) {
        const mesh = createTrafficVehicleMesh(spec.type, variant++);
        mesh.visible = false;
        this.scene.add(mesh);
        this.pool.push({
          ...spec,
          mesh,
          active: false,
          lane: 0,
          x: 0,
          z: -180,
          speed: 18,
          nearMissed: false,
          collided: false,
          comebackClaimed: false,
        });
      }
    }
  }

  reset() {
    this.spawnTimer = 0.7;
    for (const v of this.pool) {
      v.active = false;
      v.mesh.visible = false;
      v.nearMissed = false;
      v.collided = false;
      v.comebackClaimed = false;
    }
  }

  update(dt, playerState, modeCfg, callbacks) {
    // 1. Spawn from pool
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = modeCfg.spawnInterval * (0.72 + Math.random() * 0.55);
      this._spawnOne(modeCfg);
    }

    // 2. Move active vehicles & evaluate collisions / near-misses
    for (const v of this.pool) {
      if (!v.active) continue;

      // Relative speed along Z toward player (player sits at z = 0)
      const relSpeed = Math.max(4, playerState.speed - v.speed);
      v.z += relSpeed * dt;
      v.mesh.position.set(v.x, 0, v.z);

      const dx = Math.abs(v.x - playerState.x);
      const dz = Math.abs(v.z);

      const hitX = PLAYER_HALF_W + v.halfW - 0.16; // Forgiving arcade hitbox
      const hitZ = PLAYER_HALF_L + v.halfL - 0.25;

      // Collision or Recovery Comeback Boost check
      if (!v.collided && dx < hitX && dz < hitZ) {
        if (playerState.recoveryTimer > 0) {
          if (!v.comebackClaimed) {
            v.comebackClaimed = true;
            callbacks.onComebackBoost?.();
          }
        } else {
          v.collided = true;
          callbacks.onCrash?.(v);
        }
      }

      // Near-Miss / Super-Close detection as vehicle zips closely beside player bus
      if (
        !v.nearMissed &&
        !v.collided &&
        v.z > -1.0 &&
        v.z < 3.6 &&
        dx >= hitX &&
        dx <= hitX + modeCfg.nearMissExtraMargin
      ) {
        v.nearMissed = true;
        const superClose = dx <= hitX + 0.65;
        callbacks.onNearMiss?.(superClose, v);
      }

      // Recycle once past camera
      if (v.z > 22) {
        v.active = false;
        v.mesh.visible = false;
      }
    }
  }

  _spawnOne(modeCfg) {
    const inactive = this.pool.filter((v) => !v.active);
    if (inactive.length === 0) return;

    // Pick a free lane that does not overlap another recently spawned vehicle
    const shuffledLanes = [...LANES].sort(() => Math.random() - 0.5);
    let chosenLane = null;
    for (const ln of shuffledLanes) {
      const lx = ln * LANE_WIDTH;
      // Keep Busway lane (-2) slightly less crowded than regular lanes
      if (ln === BUSWAY_LANE && Math.random() < 0.45) continue;
      const blocked = this.pool.some(
        (v) => v.active && Math.abs(v.x - lx) < 1.2 && v.z < -92
      );
      if (!blocked) {
        chosenLane = ln;
        break;
      }
    }
    if (chosenLane === null) return;

    // Guarantee at least 1 lane remains open across the current spawn wave
    const busyFrontLanes = new Set(
      this.pool.filter((v) => v.active && v.z < -105 && v.z > -155).map((v) => v.lane)
    );
    if (busyFrontLanes.size >= 4) return;

    // Pick vehicle type suitable for lane (slowBus & ojol allowed in busway)
    let candidates = inactive;
    if (chosenLane === BUSWAY_LANE) {
      const buswayPref = inactive.filter((v) => v.type === "ojol" || v.type === "slowBus");
      if (buswayPref.length > 0) candidates = buswayPref;
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    picked.active = true;
    picked.lane = chosenLane;
    picked.x = chosenLane * LANE_WIDTH;
    picked.z = -150 - Math.random() * 25;
    picked.speed =
      picked.speedMin +
      Math.random() * (picked.speedMax - picked.speedMin) +
      (modeCfg.id === "sibuk" ? 4 : 0);
    picked.nearMissed = false;
    picked.collided = false;
    picked.comebackClaimed = false;
    picked.mesh.position.set(picked.x, 0, picked.z);
    picked.mesh.visible = true;
  }
}
