/**
 * Object-Pooled 3D Jakarta Traffic Manager for TJ WEAVE 3D
 * - Adapts hitbox & near-miss radius dynamically to the player's current vehicle
 * - Authentic Jakarta Sudden Lane-Swerve AI: Ojol, Bajaj, Angkot & Cars blink their amber
 *   turn signals (lampu sein) briefly, then suddenly cut into an adjacent lane!
 */

import * as THREE from "three";
import {
  BUSWAY_LANE,
  LANES,
  LANE_WIDTH,
  type StageConfig,
  type VehicleConfig,
  type WeaveModeConfig,
} from "./gameConfig";
import { createTrafficVehicleMesh, type TrafficVehicleType } from "./assetFactory";

type SwerveState = "none" | "armed" | "telegraph" | "swerving" | "done";

interface PooledVehicle {
  type: TrafficVehicleType;
  halfW: number;
  halfL: number;
  speedMin: number;
  speedMax: number;
  mesh: THREE.Group;
  leftSignal: THREE.Mesh;
  rightSignal: THREE.Mesh;
  active: boolean;
  lane: number;
  targetLane: number;
  x: number;
  z: number;
  speed: number;
  nearMissed: boolean;
  collided: boolean;
  comebackClaimed: boolean;
  // Sudden swerve AI state
  swerveState: SwerveState;
  swerveDir: -1 | 0 | 1;
  swerveTriggerZ: number;
  swerveTimer: number;
  swerveSpeed: number;
  everSwerved: boolean;
}

const VEHICLE_SPECS: Array<{
  type: TrafficVehicleType;
  halfW: number;
  halfL: number;
  speedMin: number;
  speedMax: number;
  poolCount: number;
  baseSwerveChance: number;
  swerveSpeed: number;
}> = [
  { type: "ojol", halfW: 0.42, halfL: 0.9, speedMin: 15, speedMax: 23, poolCount: 5, baseSwerveChance: 0.46, swerveSpeed: 7.4 },
  { type: "bajaj", halfW: 0.65, halfL: 1.05, speedMin: 12, speedMax: 18, poolCount: 4, baseSwerveChance: 0.34, swerveSpeed: 5.2 },
  { type: "angkot", halfW: 0.78, halfL: 1.6, speedMin: 14, speedMax: 21, poolCount: 4, baseSwerveChance: 0.38, swerveSpeed: 4.9 },
  { type: "car", halfW: 0.82, halfL: 1.65, speedMin: 18, speedMax: 27, poolCount: 6, baseSwerveChance: 0.25, swerveSpeed: 5.4 },
  { type: "truck", halfW: 0.95, halfL: 2.4, speedMin: 12, speedMax: 17, poolCount: 3, baseSwerveChance: 0.0, swerveSpeed: 3.5 },
  { type: "slowBus", halfW: 0.96, halfL: 2.45, speedMin: 15, speedMax: 20, poolCount: 2, baseSwerveChance: 0.0, swerveSpeed: 3.5 },
];

export class TrafficManager {
  private scene: THREE.Scene;
  private pool: PooledVehicle[] = [];
  private spawnTimer = 0.6;
  private blinkClock = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this._initPool();
  }

  private _initPool() {
    const signalMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 3.2,
      roughness: 0.2,
    });
    const signalGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);

    let variant = 0;
    for (const spec of VEHICLE_SPECS) {
      for (let i = 0; i < spec.poolCount; i++) {
        const mesh = createTrafficVehicleMesh(spec.type, variant++);

        // Attach bright amber rear-corner turn-signal cubes (lampu sein!)
        const sigY = spec.type === "ojol" ? 0.92 : 0.85;
        const sigX = spec.halfW + 0.08;
        const sigZ = spec.halfL + 0.04;

        const leftSignal = new THREE.Mesh(signalGeo, signalMat);
        leftSignal.position.set(-sigX, sigY, sigZ);
        leftSignal.visible = false;

        const rightSignal = new THREE.Mesh(signalGeo, signalMat);
        rightSignal.position.set(sigX, sigY, sigZ);
        rightSignal.visible = false;

        mesh.add(leftSignal, rightSignal);
        mesh.visible = false;
        this.scene.add(mesh);

        this.pool.push({
          type: spec.type,
          halfW: spec.halfW,
          halfL: spec.halfL,
          speedMin: spec.speedMin,
          speedMax: spec.speedMax,
          mesh,
          leftSignal,
          rightSignal,
          active: false,
          lane: 0,
          targetLane: 0,
          x: 0,
          z: -180,
          speed: 18,
          nearMissed: false,
          collided: false,
          comebackClaimed: false,
          swerveState: "none",
          swerveDir: 0,
          swerveTriggerZ: -55,
          swerveTimer: 0,
          swerveSpeed: spec.swerveSpeed,
          everSwerved: false,
        });
      }
    }
  }

  reset() {
    this.spawnTimer = 0.75;
    this.blinkClock = 0;
    for (const v of this.pool) {
      v.active = false;
      v.mesh.visible = false;
      v.mesh.rotation.set(0, 0, 0);
      v.leftSignal.visible = false;
      v.rightSignal.visible = false;
      v.nearMissed = false;
      v.collided = false;
      v.comebackClaimed = false;
      v.swerveState = "none";
      v.swerveDir = 0;
      v.everSwerved = false;
    }
  }

  private _isTargetLaneClear(mover: PooledVehicle, candidateLane: number): boolean {
    if (candidateLane < -2 || candidateLane > 2) return false;
    // Only cheeky ojol / bajaj cut directly into the dedicated Busway lane (-2)
    if (candidateLane === BUSWAY_LANE && mover.type !== "ojol" && mover.type !== "bajaj") {
      return false;
    }
    const targetX = candidateLane * LANE_WIDTH;
    for (const other of this.pool) {
      if (!other.active || other === mover) continue;
      const otherDestX = other.targetLane * LANE_WIDTH;
      const sameColumn =
        Math.abs(other.x - targetX) < 1.8 || Math.abs(otherDestX - targetX) < 1.8;
      if (sameColumn && Math.abs(other.z - mover.z) < 13) {
        return false;
      }
    }
    return true;
  }

  update(
    dt: number,
    playerState: { x: number; speed: number; recoveryTimer: number },
    vehicleCfg: VehicleConfig,
    stageCfg: StageConfig,
    modeCfg: WeaveModeConfig,
    callbacks: {
      onNearMiss: (superClose: boolean, dodgedSwerve: boolean) => void;
      onComebackBoost: () => void;
      onCrash: () => void;
    }
  ) {
    this.blinkClock += dt;
    const blinkOn = Math.floor(this.blinkClock * 11) % 2 === 0;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const interval = stageCfg.spawnInterval * modeCfg.spawnMult;
      this.spawnTimer = interval * (0.72 + Math.random() * 0.55);
      this._spawnOne(stageCfg, modeCfg);
    }

    const nearMissMargin =
      modeCfg.nearMissMargin + vehicleCfg.nearMissBonusMargin;

    for (const v of this.pool) {
      if (!v.active) continue;

      const relSpeed = Math.max(4, playerState.speed - v.speed);
      v.z += relSpeed * dt;

      // === SUDDEN LANE-SWERVE STATE MACHINE ("Sein Dulu, Baru Belok!") ===
      if (v.swerveState === "armed" && v.z >= v.swerveTriggerZ && v.z < -26) {
        // Choose a clear adjacent lane (angkot prefers right side, ojol likes cutting either way!)
        const preferredDirs: (-1 | 1)[] =
          v.type === "angkot"
            ? [1, -1]
            : Math.random() < 0.5
              ? [-1, 1]
              : [1, -1];

        let chosenDir: -1 | 1 | 0 = 0;
        for (const d of preferredDirs) {
          if (this._isTargetLaneClear(v, v.lane + d)) {
            chosenDir = d;
            break;
          }
        }

        if (chosenDir !== 0) {
          v.swerveDir = chosenDir;
          v.targetLane = v.lane + chosenDir;
          v.swerveState = "telegraph";
          // Shorter reaction telegraph on higher levels, still fair & readable!
          v.swerveTimer = Math.max(0.45, 0.72 - (stageCfg.levelNumber - 1) * 0.025);
        } else {
          v.swerveState = "done";
        }
      } else if (v.swerveState === "telegraph") {
        v.swerveTimer -= dt;
        v.leftSignal.visible = v.swerveDir === -1 && blinkOn;
        v.rightSignal.visible = v.swerveDir === 1 && blinkOn;
        // Subtle anticipation lean toward target lane
        const lean = -v.swerveDir * 0.06;
        v.mesh.rotation.z += (lean - v.mesh.rotation.z) * Math.min(1, dt * 8);

        if (v.swerveTimer <= 0) {
          v.swerveState = "swerving";
          v.everSwerved = true;
        }
      } else if (v.swerveState === "swerving") {
        v.leftSignal.visible = v.swerveDir === -1 && blinkOn;
        v.rightSignal.visible = v.swerveDir === 1 && blinkOn;

        const targetX = v.targetLane * LANE_WIDTH;
        const dxToTarget = targetX - v.x;
        const stepX = v.swerveSpeed * dt;

        if (Math.abs(dxToTarget) <= stepX) {
          v.x = targetX;
          v.lane = v.targetLane;
          v.swerveState = "done";
          v.leftSignal.visible = false;
          v.rightSignal.visible = false;
        } else {
          v.x += Math.sign(dxToTarget) * stepX;
          // Realistic bank + yaw while cutting across lanes!
          const targetYaw = -v.swerveDir * 0.22;
          const targetRoll = -v.swerveDir * (v.type === "ojol" ? 0.24 : 0.09);
          v.mesh.rotation.y += (targetYaw - v.mesh.rotation.y) * Math.min(1, dt * 12);
          v.mesh.rotation.z += (targetRoll - v.mesh.rotation.z) * Math.min(1, dt * 12);
        }
      } else {
        // Straighten smoothly after finishing swerve
        v.leftSignal.visible = false;
        v.rightSignal.visible = false;
        v.mesh.rotation.y *= Math.max(0, 1 - dt * 10);
        v.mesh.rotation.z *= Math.max(0, 1 - dt * 10);
      }

      v.mesh.position.set(v.x, 0, v.z);

      // Collision & Near-Miss detection
      const dx = Math.abs(v.x - playerState.x);
      const dz = Math.abs(v.z);

      const hitX = vehicleCfg.halfW + v.halfW - 0.16;
      const hitZ = vehicleCfg.halfL + v.halfL - 0.25;

      if (!v.collided && dx < hitX && dz < hitZ) {
        if (playerState.recoveryTimer > 0) {
          if (!v.comebackClaimed) {
            v.comebackClaimed = true;
            callbacks.onComebackBoost();
          }
        } else {
          v.collided = true;
          callbacks.onCrash();
        }
      }

      if (
        !v.nearMissed &&
        !v.collided &&
        v.z > -1.0 &&
        v.z < 3.6 &&
        dx >= hitX &&
        dx <= hitX + nearMissMargin
      ) {
        v.nearMissed = true;
        const superClose = dx <= hitX + 0.65;
        callbacks.onNearMiss(superClose, v.everSwerved);
      }

      if (v.z > 24) {
        v.active = false;
        v.mesh.visible = false;
        v.leftSignal.visible = false;
        v.rightSignal.visible = false;
      }
    }
  }

  private _spawnOne(stageCfg: StageConfig, modeCfg: WeaveModeConfig) {
    const inactive = this.pool.filter((v) => !v.active);
    if (inactive.length === 0) return;

    const shuffledLanes = [...LANES].sort(() => Math.random() - 0.5);
    let chosenLane: number | null = null;
    for (const ln of shuffledLanes) {
      const lx = ln * LANE_WIDTH;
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

    const busyFrontLanes = new Set(
      this.pool.filter((v) => v.active && v.z < -105 && v.z > -155).map((v) => v.lane)
    );
    if (busyFrontLanes.size >= 4) return;

    let candidates = inactive;
    if (chosenLane === BUSWAY_LANE) {
      const buswayPref = inactive.filter((v) => v.type === "ojol" || v.type === "slowBus");
      if (buswayPref.length > 0) candidates = buswayPref;
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const spec = VEHICLE_SPECS.find((s) => s.type === picked.type);

    picked.active = true;
    picked.lane = chosenLane;
    picked.targetLane = chosenLane;
    picked.x = chosenLane * LANE_WIDTH;
    picked.z = -150 - Math.random() * 25;
    picked.speed =
      picked.speedMin +
      Math.random() * (picked.speedMax - picked.speedMin) +
      (stageCfg.levelNumber - 1) * 1.15 +
      (modeCfg.id === "sibuk" ? 3 : 0);
    picked.nearMissed = false;
    picked.collided = false;
    picked.comebackClaimed = false;
    picked.everSwerved = false;
    picked.swerveDir = 0;
    picked.swerveTimer = 0;
    picked.mesh.rotation.set(0, 0, 0);
    picked.leftSignal.visible = false;
    picked.rightSignal.visible = false;

    // Decide if this NPC will suddenly swerve lanes ahead of the player!
    const baseChance = spec?.baseSwerveChance ?? 0;
    const levelBoost = (stageCfg.levelNumber - 1) * 0.032;
    const modeBoost = modeCfg.id === "sibuk" ? 0.14 : 0;
    const finalChance = Math.min(0.82, baseChance + levelBoost + modeBoost);

    if (baseChance > 0 && Math.random() < finalChance) {
      picked.swerveState = "armed";
      picked.swerveTriggerZ = -78 + Math.random() * 32; // triggers between z=-78 and z=-46
    } else {
      picked.swerveState = "none";
    }

    picked.mesh.position.set(picked.x, 0, picked.z);
    picked.mesh.visible = true;
  }
}
