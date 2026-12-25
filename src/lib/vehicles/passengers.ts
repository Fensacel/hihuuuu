import * as THREE from "three";
import { Parts } from "./vehicleParts";
import { boardingFrame, doorCenters } from "../boarding";
import type { StopPlacement } from "../busTelemetry";

const shirts = [0xff9527, 0x008e8b, 0xe24b57, 0x7351cf, 0x2481ea, 0xf9eac6];
const skins = [0xc27b52, 0xf6b984, 0xa96345, 0xe59666];
const hair = 0x231d2a;

// Local -Z is forward. The moving limbs pivot at the hip and shoulder.
function commuter(index: number) {
  const p = new Parts(),
    skin = skins[index % skins.length];
  const coat = shirts[index],
    scarf = index === 1 || index === 3;
  p.box(coat, 0, 1.055, 0, 0.43, 0.59, 0.32, 0.055);
  p.box(0x233453, 0, 0.79, 0, 0.405, 0.14, 0.31);
  p.box(skin, 0, 1.38, 0, 0.18, 0.16, 0.18);
  p.box(skin, 0, 1.54, -0.025, 0.35, 0.365, 0.36, 0.09);
  for (const s of [-1, 1])
    p.box(hair, s * 0.073, 1.55, -0.206, 0.033, 0.048, 0.018);
  const fabric = scarf ? (index === 1 ? 0xffe1a1 : 0xff91bb) : hair;
  p.box(fabric, 0, 1.695, 0, 0.4, 0.16, 0.42, 0.064);
  p.box(fabric, 0, 1.53, 0.118, 0.39, 0.3, 0.19, 0.04);
  if (scarf) {
    for (const s of [-1, 1])
      p.box(fabric, s * 0.18, 1.49, 0, 0.084, 0.38, 0.34, 0.035);
    p.box(fabric, 0, 1.345, 0, 0.48, 0.16, 0.4, 0.06);
  } else if (index === 0 || index === 4) {
    p.box(coat, 0, 1.723, -0.06, 0.412, 0.105, 0.52, 0.045);
    p.box(0x213451, 0, 1.075, 0.2, 0.36, 0.46, 0.22, 0.05);
    p.box(0x466284, 0, 0.99, 0.307, 0.31, 0.19, 0.035);
    for (const s of [-1, 1])
      p.box(0x223958, s * 0.139, 1.15, -0.01, 0.055, 0.44, 0.36);
  } else {
    p.box(0xf9f7ef, 0, 1.124, -0.167, 0.028, 0.42, 0.03);
    p.box(0x183763, 0.07, 1.047, -0.183, 0.112, 0.154, 0.035);
  }
  return p.merge();
}

function limb(leg: boolean) {
  const p = new Parts();
  if (leg) {
    p.box(0x243452, 0, -0.339, 0, 0.167, 0.676, 0.209);
    p.box(0x111f30, 0, -0.706, -0.045, 0.185, 0.134, 0.305);
    p.box(0xf5faff, 0, -0.787, -0.045, 0.185, 0.026, 0.305);
  } else {
    p.box(0x303c5c, 0, -0.188, 0, 0.129, 0.44, 0.196);
    p.box(0xde9464, 0, -0.502, -0.024, 0.121, 0.222, 0.149);
  }
  return p.merge();
}

export function createPlatformCrowd(scene: THREE.Scene) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
  });
  function batch(geometry: THREE.BufferGeometry, capacity: number) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  // At most 256 visible shelters with two gates each. Variants alternate per gate.
  const bodies = shirts.map((_, i) => batch(commuter(i), 512));
  const legs = batch(limb(true), 4096),
    arms = batch(limb(false), 4096);
  const meshes = [...bodies, legs, arms];
  const base = new THREE.Matrix4(),
    pose = new THREE.Matrix4(),
    part = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const queues = new WeakMap<
    StopPlacement,
    { first: number; complete: boolean }
  >();
  function person(
    index: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    walk = 0,
  ) {
    const variant = index % shirts.length;
    const height = 0.91 + (variant % 3) * 0.033;
    pose.makeRotationY(yaw).scale(size.setScalar(height));
    const swing = Math.sin(walk * Math.PI * 6) * 0.48;
    pose
      .setPosition(x, y + height * 0.8 * (Math.cos(swing) - 1), z)
      .premultiply(base);
    const body = bodies[variant];
    body.setMatrixAt(body.count++, pose);
    for (const s of [-1, 1]) {
      part
        .makeRotationX(s * swing)
        .setPosition(s * 0.105, 0.8, 0)
        .premultiply(pose);
      legs.setMatrixAt(legs.count++, part);
      part
        .makeRotationX(-s * swing * 0.75)
        .setPosition(s * 0.271, 1.282, 0)
        .premultiply(pose);
      arms.setMatrixAt(arms.count++, part);
    }
  }
  return {
    begin() {
      for (const mesh of meshes) mesh.count = 0;
    },
    add(
      stop: StopPlacement,
      origin: THREE.Matrix4,
      remaining: number,
      floor: number,
    ) {
      base.copy(origin);
      const { side, brt } = stop;
      const deck = brt ? 1.04 : 0.21;
      const stage = boardingFrame(remaining, stop);
      let queue = queues.get(stop);
      if (!queue) {
        queue = { first: stop.index % shirts.length, complete: false };
        queues.set(stop, queue);
      }
      if (remaining <= 0 && queue.complete) {
        queue.first = (queue.first + 1) % shirts.length;
        queue.complete = false;
      }
      if (stage.on >= 1) queue.complete = true;
      const facing = (side * Math.PI) / 2;
      const stepHeight = (x: number) =>
        floor + (deck - floor) * THREE.MathUtils.smoothstep(x, 1.22, 1.86);
      for (const [i, gate] of doorCenters(brt).entries()) {
        const id = queue.first + i * 3;
        const { on, off } = stage;
        // One queue beside each opening leaves a clear way out. The next
        // commuter steps up as the first boards. Both paths stay inside the gate.
        if (stop.pickup) {
          if (on < 1) {
            const x = 2.27 - 1.81 * on;
            const align = THREE.MathUtils.smoothstep(on, 0, 0.39);
            person(
              id,
              side * x,
              stepHeight(x),
              gate + 0.86 - 0.86 * align,
              facing - 0.57 * side * (1 - align),
              on,
            );
          }
          person(
            id + 1,
            side * (3.17 - 0.9 * on),
            deck,
            gate + 0.86,
            facing - 0.57 * side * on,
            on,
          );
        }
        if (off > 0) {
          const x = 0.46 + 2.71 * off;
          const turn = THREE.MathUtils.smoothstep(off, 0.54, 1);
          const z = -0.86 * turn + 1.72 * on;
          const look =
            -facing +
            side * turn * 0.68 -
            side *
              ((Math.PI / 2 + 0.68) * THREE.MathUtils.smoothstep(on, 0, 0.25) +
                (Math.PI / 2) * THREE.MathUtils.smoothstep(on, 0.78, 1));
          person(id + 2, side * x, stepHeight(x), gate + z, look, off + on);
        }
        if (brt)
          person(
            stop.index + i * 3 + 4,
            side * 2.7,
            deck,
            gate - 1.98,
            facing + side * 0.43,
          );
      }
      if (!brt)
        person(stop.index + 3, side * 2.38, deck, -2.56, facing + side * 0.22);
    },
    end() {
      for (const mesh of meshes)
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.dispose();
        mesh.geometry.dispose();
      }
      material.dispose();
    },
  };
}
