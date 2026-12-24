import * as THREE from "three";
import { driveBus, disposeBus } from "../vehicles/tjBus";
import { createTrafficVehicleMesh } from "./assetFactory";
import {
  GAME_HEADSIGNS,
  type StageConfig,
  type VehicleConfig,
  type WeaveModeConfig,
} from "./gameConfig";
import { TrafficFlow, isBike, type Driver } from "./trafficFlow";

interface Actor {
  root: THREE.Group;
  model: THREE.Group;
  brake: THREE.Mesh;
  left: THREE.Mesh;
  right: THREE.Mesh;
}
interface Events {
  onNearMiss: (superClose: boolean, dodgedSwerve: boolean) => void;
  onComebackBoost: () => void;
  onCrash: () => void;
}

export class TrafficManager {
  private scene: THREE.Scene;
  private flow = new TrafficFlow();
  private actors = new Map<Driver, Actor>();
  private templates = new Map<string, THREE.Group>();
  private idle = new Map<string, Actor[]>();
  private signal = new THREE.MeshBasicMaterial({
    color: 0xffb516,
    toneMapped: false,
  });
  private red = new THREE.MeshBasicMaterial({
    color: 0xff172a,
    toneMapped: false,
  });
  private lens = new THREE.BoxGeometry(1, 1, 1);
  private clock = 0;
  private headsign = "";

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private key(v: Driver) {
    const variants =
      v.type === "car" || isBike(v.type) ? 6 : v.type === "taxi" ? 1 : 3;
    return (
      v.type +
      "-" +
      (v.variant % variants) +
      (v.type === "slowBus" ? this.headsign : "")
    );
  }

  private acquire(v: Driver) {
    const key = this.key(v);
    const pooled = this.idle.get(key)?.pop();
    if (pooled) {
      pooled.root.rotation.set(0, 0, 0);
      return pooled;
    }
    // Clone transforms only. Identical vehicle variants share painted geometry and textures.
    let template = this.templates.get(key);
    if (!template) {
      template = createTrafficVehicleMesh(v.type, v.variant, this.headsign);
      this.templates.set(key, template);
    }
    const model = template.clone();
    const root = new THREE.Group();
    root.add(model);
    const bike = isBike(v.type);
    const left = new THREE.Mesh(this.lens, this.signal);
    left.scale.set(bike ? 0.105 : 0.18, bike ? 0.085 : 0.116, 0.057);
    const signalHeight = bike
      ? 0.673
      : v.type === "bajaj"
        ? 0.75
        : v.type === "slowBus"
          ? 0.65
          : 0.82;
    const inset = bike ? 0.228 : 0.17;
    const rear =
      v.halfL -
      (bike
        ? 0.059
        : v.type === "bajaj"
          ? 0.028
          : v.type === "slowBus"
            ? 0.02
            : -0.034);
    left.position.set(-v.halfW + inset, signalHeight, rear);
    const right = left.clone();
    right.position.x = -left.position.x;
    const brake = new THREE.Mesh(this.lens, this.red);
    brake.scale.set(bike ? 0.237 : v.halfW * 1.12, bike ? 0.094 : 0.066, 0.042);
    brake.position.set(
      0,
      bike ? 0.7 : v.type === "slowBus" ? 0.87 : 0.869,
      rear + 0.041,
    );
    root.add(left, right, brake);
    return { root, model, brake, left, right };
  }

  private release(driver: Driver, actor: Actor) {
    this.scene.remove(actor.root);
    const key = this.key(driver);
    if (!this.idle.has(key)) this.idle.set(key, []);
    this.idle.get(key)!.push(actor);
    this.actors.delete(driver);
  }

  private render(dt: number) {
    for (const [v, actor] of this.actors) {
      if (!this.flow.active.includes(v)) this.release(v, actor);
    }
    for (const v of this.flow.active) {
      let actor = this.actors.get(v);
      if (!actor) {
        actor = this.acquire(v);
        this.actors.set(v, actor);
        this.scene.add(actor.root);
      }
      const { root, model, brake, left, right } = actor;
      root.position.set(v.x, 0, v.z);
      const yaw = THREE.MathUtils.clamp(
        -Math.atan2(v.lateralSpeed, Math.max(v.speed, 6)),
        -0.3,
        0.3,
      );
      root.rotation.y = THREE.MathUtils.damp(root.rotation.y, yaw, 12, dt);
      root.rotation.z = THREE.MathUtils.damp(
        root.rotation.z,
        yaw * (isBike(v.type) ? 0.74 : 0.13),
        10,
        dt,
      );
      const flash = (this.clock + v.phase) % 0.58 < 0.32;
      left.visible = v.signal < 0 && flash;
      right.visible = v.signal > 0 && flash;
      brake.visible = v.braking;
      if (v.type === "slowBus") driveBus(model, dt * v.speed);
      if (isBike(v.type)) {
        for (const part of model.children)
          if (part.name === "rims") {
            part.rotation.x =
              (part.rotation.x - (dt * v.speed) / 0.286) % (Math.PI * 2);
          }
      }
    }
  }

  reset(stage?: StageConfig, mode?: WeaveModeConfig) {
    for (const [v, actor] of this.actors) this.release(v, actor);
    this.clock = 0;
    if (stage && mode) {
      this.headsign = GAME_HEADSIGNS[stage.id];
      this.flow.reset(stage, mode);
      this.render(0);
    }
  }

  update(
    dt: number,
    player: { x: number; speed: number; recoveryTimer: number },
    vehicle: VehicleConfig,
    mode: WeaveModeConfig,
    events: Events,
  ) {
    this.clock += dt;
    this.flow.update(dt, player.speed);
    this.render(dt);
    const margin = mode.nearMissMargin + vehicle.nearMissBonusMargin;
    for (const v of this.flow.active) {
      if (v.collided || v.passed) continue;
      const dx = Math.abs(v.x - player.x);
      const hitX = vehicle.halfW + v.halfW - 0.12;
      const hitZ = vehicle.halfL + v.halfL - 0.18;
      if (dx < hitX && Math.abs(v.z) < hitZ) {
        if (player.recoveryTimer > 0) {
          if (!v.recovered) events.onComebackBoost();
          v.recovered = true;
        } else {
          v.collided = true;
          events.onCrash();
        }
      }
      // Award a pass only after the whole player vehicle has cleared the NPC.
      if (v.z >= hitZ) {
        v.passed = true;
        if (!v.recovered && dx >= hitX && dx <= hitX + margin) {
          events.onNearMiss(dx <= hitX + 0.65, v.changed);
        }
      }
    }
  }

  dispose() {
    this.reset();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    for (const model of this.templates.values()) {
      if (model.name.startsWith("TJ-")) disposeBus(model);
      else
        model.traverse((part) => {
          if (part instanceof THREE.Mesh) {
            geometries.add(part.geometry);
            for (const mat of [part.material].flat()) materials.add(mat);
          }
        });
    }
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.templates.clear();
    this.idle.clear();
    this.lens.dispose();
    this.signal.dispose();
    this.red.dispose();
  }
}
