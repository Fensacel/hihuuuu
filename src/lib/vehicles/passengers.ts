import * as THREE from "three";
import { Parts, updateInstances } from "./vehicleParts";
import { accessPath, boardingFrame, doorCenters } from "../boarding";
import type { StopPlacement } from "../busTelemetry";

const shirts = [0xff9527, 0x008e8b, 0xe24b57, 0x7351cf, 0x2481ea, 0xf9eac6];
const skins = [0xc27b52, 0xf6b984, 0xa96345, 0xe59666];
const hair = 0x231d2a;
// The rear of the line must still be wearing the same outfit after departure.
// Keep a separate colour per gate for the passenger walking towards the exit.
const waitingOutfits = [0, 1, 3, 4];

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

export function railPassengers() {
  const group = new Parts();
  for (const [i, x, z] of [[2, 5.1, -1.7], [1, -5.8, 1.6], [4, 5.47, -0.66]]) {
    const person = new Parts();
    person.pieces.push(commuter(i));
    for (const side of [-1,1]) {
      person.pieces.push(limb(true).translate(side * 0.115, 0.8, 0));
      person.pieces.push(limb(false).translate(side * 0.27, 1.29, 0));
    }
    group.pieces.push(person.merge().rotateY(Math.sign(x)*1.57).translate(x, 1.23, z));
  }
  return new THREE.Mesh(group.merge(), new THREE.MeshStandardMaterial({ vertexColors: true }));
}

// A single static cabin mesh per model and occupancy level. Side-facing
// seats leave the centre aisle and the sliding door openings clear.
export function createCabin(
  half: number,
  floor: number,
  brt: boolean,
  load: number,
) {
  const cabin = new Parts();
  const rows = brt
    ? [-2.35, -1.41, -0.47, 0.47, 1.41, 2.35]
    : half < 4
      ? [-1.36, 1.34, 2.18]
      : [-2.68, -1.62, 1.56, 2.62, 3.5];
  function rider(
    x: number,
    z: number,
    yaw: number,
    id: number,
    seated: boolean,
  ) {
    const p = new Parts();
    p.pieces.push(commuter(id % 6));
    for (const s of [-1, 1]) {
      p.pieces.push(limb(false).translate(s * 0.27, 1.29, 0));
      if (seated) {
        p.box(0x273850, 0.105 * s, 0.72, -0.14, 0.16, 0.17, 0.49);
        p.box(0x273850, 0.105 * s, 0.49, -0.34, 0.16, 0.42, 0.17);
        p.box(0x101827, s * 0.105, 0.27, -0.39, 0.18, 0.14, 0.29);
      } else p.pieces.push(limb(true).translate(s * 0.105, 0.8, 0));
    }
    cabin.pieces.push(
      p
        .merge()
        .scale(0.9, 0.9, 0.9)
        .rotateY(yaw)
        .translate(x, floor + (seated ? -0.14 : 0.02), z),
    );
  }
  for (const s of [-1, 1]) {
    rows.forEach((z, i) => {
      cabin.box(
        i === 0 ? 0xf06489 : 0x087aca,
        s * 0.88,
        floor + 0.39,
        z,
        0.51,
        0.14,
        0.65,
      );
      cabin.box(0x064685, s * 1.12, floor + 0.71, z, 0.09, 0.69, 0.65);
      cabin.box(0x43566d, s * 0.93, floor + 0.2, z, 0.26, 0.4, 0.31);
      if ((i + (s > 0 ? 1 : 0)) % 3 <= load)
        rider(0.9 * s, z, (s * Math.PI) / 2, i + (s > 0 ? 2 : 0), true);
    });
    cabin.box(0xffbb23, s * 0.49, 2.62, 0, 0.055, 0.055, half * 2 - 0.7);
    for (const z of rows.filter((_, i) => i % 2 === 0)) {
      cabin.box(0xffbb23, s * 0.49, 2.48, z, 0.035, 0.27, 0.035);
      cabin.box(0xfff1c2, s * 0.49, 2.35, z, 0.06, 0.045, 0.19);
    }
  }
  const standing = brt
    ? [0.1, 1.34, -1.48]
    : half < 4
      ? [1.75]
      : [1.51, -1.6, 2.86];
  standing
    .slice(0, load + 1)
    .forEach((z, i) => rider(0, z, i % 2 ? 0 : Math.PI, i + 3, false));
  cabin.box(0x223d55, 0.65, floor + 0.54, -half + 0.33, 0.83, 0.54, 0.45);
  return new THREE.Mesh(
    cabin.merge(),
    new THREE.MeshStandardMaterial({ vertexColors: true }),
  );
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
  const bodies = shirts.map((_, i) => batch(commuter(i), 1024));
  const legs = batch(limb(true), 6144),
    arms = batch(limb(false), 6144);
  const meshes = [...bodies, legs, arms];
  const base = new THREE.Matrix4(),
    pose = new THREE.Matrix4(),
    part = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const queues = new WeakMap<
    StopPlacement,
    { first: number; complete: boolean }
  >();
  // Idle stops are packed before moving passengers. Reuse the unchanged
  // prefix until a stop, its local transform, or its boarding state changes.
  const cached: {
    stop: StopPlacement;
    origin: THREE.Matrix4;
    counts: number[];
    density: number;
  }[] = [];
  let reused = 0,
    idleCount = 0,
    changed = false;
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
      reused = idleCount = 0;
      changed = false;
      for (const mesh of meshes) mesh.count = 0;
    },
    add(
      stop: StopPlacement,
      origin: THREE.Matrix4,
      remaining: number,
      floor: number,
      density = 0,
    ) {
      const previous = cached[idleCount];
      if (
        !changed &&
        remaining <= 0 &&
        previous?.stop === stop &&
        previous.density === density &&
        previous.origin.equals(origin)
      ) {
        reused = ++idleCount;
        return;
      }
      if (!changed && reused) {
        const counts = cached[reused - 1].counts;
        for (let i = 0; i < meshes.length; i++) meshes[i].count = counts[i];
      }
      changed = true;
      base.copy(origin);
      const { side, brt } = stop;
      const deck = brt ? 1.04 : 0.21;
      const stage = boardingFrame(remaining, stop);
      let queue = queues.get(stop);
      if (!queue) {
        queue = { first: stop.index % waitingOutfits.length, complete: false };
        queues.set(stop, queue);
      }
      if (remaining <= 0 && queue.complete) {
        queue.first = (queue.first + 1) % waitingOutfits.length;
        queue.complete = false;
      }
      if (stage.on >= 1) queue.complete = true;
      const facing = (side * Math.PI) / 2;
      const stepHeight = (x: number) =>
        floor + (deck - floor) * THREE.MathUtils.smoothstep(x, 1.22, 1.86);
      for (const [i, gate] of doorCenters(brt).entries()) {
        const id = waitingOutfits[queue.first] + i * 3;
        const second =
          waitingOutfits[(queue.first + 1) % waitingOutfits.length] + i * 3;
        const tail =
          waitingOutfits[(queue.first + 2) % waitingOutfits.length] + i * 3;
        const exit = 2 + i * 3;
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
            second,
            side * (3.17 - 0.9 * on),
            deck,
            gate + 0.86,
            facing - 0.57 * side * on,
            on,
          );
          if (density >= 1)
            person(second + 2, side * 2.31, deck, gate + 1.84, facing, 0);
          if (density >= 2)
            person(
              id + 2,
              side * 2.31,
              deck,
              gate + 2.81,
              facing + side * 0.35,
              0,
            );
          if (stage.enter > 0) {
            const entry = accessPath(brt, true, stage.enter);
            person(
              tail,
              side * entry.x,
              entry.y,
              gate + entry.z,
              facing *
                (entry.turn + THREE.MathUtils.smoothstep(stage.enter, 0.9, 1)),
              stage.enter * 2,
            );
          }
        }
        if (off > 0 && stage.exit < 1) {
          const path = accessPath(brt, false, stage.exit);
          const x = 0.46 + 2.24 * off + path.x - 2.7;
          const turn = THREE.MathUtils.smoothstep(off, 0.54, 1);
          const z = path.z + 0.86 * (1 - turn);
          const look = -facing * (1 - turn + path.turn);
          person(
            exit,
            side * x,
            off < 1 ? stepHeight(x) : path.y,
            gate + z,
            look,
            off + stage.exit * 2,
          );
        }
      }
      if (remaining <= 0) {
        const entry = previous ?? {
          stop,
          origin: new THREE.Matrix4(),
          counts: [],
          density,
        };
        entry.stop = stop;
        entry.density = density;
        entry.origin.copy(origin);
        for (let i = 0; i < meshes.length; i++)
          entry.counts[i] = meshes[i].count;
        cached[idleCount++] = entry;
      }
    },
    end() {
      cached.length = idleCount;
      const prefix = cached[reused - 1]?.counts;
      for (let i = 0; i < meshes.length; i++) {
        const first = prefix?.[i] ?? 0;
        if (!changed) meshes[i].count = first;
        updateInstances(meshes[i], first);
      }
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
