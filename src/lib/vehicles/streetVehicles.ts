import * as THREE from "three";
import { Parts } from "./vehicleParts";
import type { TrafficVehicleType } from "../weave3d/trafficFlow";

const rubber = 0x121923,
  graphite = 0x263247,
  chrome = 0xb7c7d6,
  glass = 0x24425d,
  cream = 0xf5f8fa;
const sides = [-1, 1];
type Point = [number, number, number];

function link(p: Parts, color: number, a: Point, b: Point, r: number, end = r) {
  const start = new THREE.Vector3(...a),
    to = new THREE.Vector3(...b);
  const delta = to.clone().sub(start);
  const shape = new THREE.CylinderGeometry(end, r, delta.length(), 8);
  shape.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      delta.normalize(),
    ),
  );
  const mid = start.lerp(to, 0.5);
  p.add(shape, color, mid.x, mid.y, mid.z);
}

function oval(
  p: Parts,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  p.add(new THREE.SphereGeometry(1, 12, 8).scale(w, h, d), color, x, y, z);
}

function tire(p: Parts, x: number, z: number, r: number, w: number) {
  p.disc(rubber, x, r, z, r, w);
  p.disc(chrome, x, r, z, r * 0.66, w + 0.018);
  p.disc(graphite, x, r, z, r * 0.45, w + 0.024);
  p.disc(chrome, x, r, z, r * 0.2, w + 0.03);
}

function rider(p: Parts, jacket: number, helmet: number, passenger: boolean) {
  const z = passenger ? 0.497 : -0.049;
  const h = passenger ? 0.08 : 0;
  // Hip, knee and foot positions differ for the rear foot pegs.
  for (const s of sides) {
    const hip: Point = [s * 0.12, 0.88 + h, z];
    const knee: Point = [s * 0.215, 0.67 + h, z - (passenger ? 0.29 : 0.34)];
    const boot: Point = [s * 0.22, 0.36 + h, z - (passenger ? 0.08 : 0.22)];
    link(p, graphite, hip, knee, 0.126, 0.103);
    link(p, 0x172640, knee, boot, 0.098, 0.073);
    p.box(
      rubber,
      boot[0],
      boot[1],
      boot[2] - 0.047,
      0.143,
      0.115,
      0.264,
      0.047,
    );
    p.box(
      chrome,
      boot[0],
      boot[1] - 0.052,
      boot[2] - 0.052,
      0.135,
      0.022,
      0.248,
    );
    const arm: Point = [s * 0.194, 1.34 + h, z - 0.09];
    const elbow: Point = [s * 0.29, 1.1 + h, z - 0.14];
    const hand: Point = passenger
      ? [s * 0.214, 1.05, z - 0.39]
      : [s * 0.299, 1.116, -0.525];
    link(p, jacket, arm, elbow, 0.097, 0.077);
    link(p, jacket, elbow, hand, 0.081, 0.054);
    oval(p, rubber, ...hand, 0.068, 0.058, 0.08);
    link(
      p,
      cream,
      arm,
      new THREE.Vector3(...arm)
        .lerp(new THREE.Vector3(...elbow), 0.18)
        .toArray(),
      0.102,
    );
  }
  link(p, jacket, [0, 0.9 + h, z], [0, 1.35 + h, z - 0.09], 0.176, 0.23);
  oval(p, jacket, 0, 1.327 + h, z - 0.09, 0.248, 0.128, 0.191);
  p.box(0x142437, 0, 1.412 + h, z - 0.095, 0.3, 0.115, 0.28, 0.05);
  // Half-face helmet with a smoked visor, rim, pivots and reflective stripe.
  const hy = 1.633 + h,
    hz = z - 0.14;
  oval(p, 0x9b613f, 0, hy - 0.055, hz - 0.026, 0.152, 0.168, 0.172);
  oval(p, helmet, 0, hy, hz, 0.197, 0.205, 0.22);
  oval(p, 0x142234, 0, hy + 0.005, hz - 0.116, 0.193, 0.129, 0.167);
  oval(p, 0x4f7895, 0, hy + 0.046, hz - 0.148, 0.17, 0.062, 0.143);
  p.box(rubber, 0, hy - 0.113, hz + 0.018, 0.337, 0.045, 0.329, 0.02);
  for (const s of sides)
    p.disc(chrome, s * 0.195, hy, hz - 0.035, 0.044, 0.012, false, 8);
  p.box(cream, 0, hy + 0.02, hz + 0.216, 0.144, 0.044, 0.013);
  for (const s of sides)
    p.box(cream, s * 0.174, hy + 0.081, hz + 0.03, 0.014, 0.035, 0.114);
  p.box(cream, 0, 1.28 + h, z + 0.139, 0.266, 0.038, 0.018);
  if (!passenger) {
    const badge = new THREE.TorusGeometry(0.059, 0.013, 5, 14);
    p.add(badge, cream, 0, 1.159, z + 0.152);
    oval(p, cream, 0, 1.159, z + 0.152, 0.022, 0.022, 0.01);
  }
}

function scooter(p: Parts, lights: Parts, variant: number, ojol: boolean) {
  const delivery = ojol && variant % 3 === 0;
  const tandem = variant % 3 === 1;
  const paint = [0x167955, 0x172130, 0xed413b, 0x406bd3, 0xf4f3eb][variant % 5];
  const jacket = ojol
    ? [0x06ba60, 0x10a650, 0x00ac80][variant % 3]
    : [0xff7737, 0x3c5aaa, 0x415168, 0xefba3b][variant % 4];
  for (const z of [-0.62, 0.62]) tire(p, 0, z, 0.286, 0.132);
  p.box(rubber, 0, 0.314, -0.08, 0.4, 0.128, 0.89, 0.05);
  oval(p, paint, 0, 0.609, 0.346, 0.241, 0.239, 0.509);
  p.box(rubber, 0, 0.811, 0.251, 0.416, 0.142, 1.078, 0.07);
  p.box(0x121b2e, 0, 0.85, 0.565, 0.416, 0.12, 0.45, 0.052);
  link(p, paint, [0, 0.37, -0.43], [0, 1.08, -0.55], 0.13, 0.204);
  p.box(paint, 0, 1.118, -0.55, 0.425, 0.188, 0.262, 0.08);
  lights.box(0xfff8d2, 0, 1.12, -0.69, 0.277, 0.116, 0.041);
  for (const s of sides) {
    link(p, chrome, [s * 0.099, 0.28, -0.62], [s * 0.099, 0.843, -0.48], 0.036);
    link(
      p,
      graphite,
      [s * 0.103, 0.272, 0.62],
      [s * 0.107, 0.39, 0.135],
      0.057,
    );
    link(p, rubber, [0, 1.12, -0.55], [s * 0.355, 1.12, -0.526], 0.029);
    link(p, chrome, [s * 0.23, 1.157, -0.55], [s * 0.343, 1.318, -0.52], 0.013);
    oval(p, rubber, s * 0.345, 1.322, -0.52, 0.079, 0.052, 0.029);
    p.box(chrome, s * 0.343, 1.325, -0.493, 0.098, 0.052, 0.01);
  }
  link(p, 0x516078, [0.161, 0.341, 0.34], [0.161, 0.448, 0.848], 0.073);
  p.box(rubber, 0, 0.485, 0.85, 0.247, 0.201, 0.041);
  p.box(cream, 0, 0.507, 0.873, 0.147, 0.022, 0.009);
  lights.box(0xff2732, 0, 0.698, 0.842, 0.256, 0.081, 0.072);
  rider(
    p,
    jacket,
    ojol ? 0x01bd5f : [0xf4f5f6, 0xed5d2a, 0x17283d][variant % 3],
    false,
  );
  if (tandem)
    rider(p, ojol ? 0x4563b1 : 0xdb8b83, ojol ? 0x19d168 : cream, true);
  if (delivery) {
    p.box(0x111d29, 0, 1.178, 0.509, 0.602, 0.606, 0.525, 0.052);
    p.box(jacket, 0, 1.177, 0.515, 0.607, 0.512, 0.537, 0.047);
    p.box(0x085b4c, 0, 1.429, 0.519, 0.62, 0.076, 0.553, 0.029);
    p.box(cream, 0, 1.032, 0.786, 0.546, 0.038, 0.012);
    // Small parcel pictogram, visible from the chase camera.
    p.box(cream, 0, 1.236, 0.788, 0.183, 0.138, 0.012);
    p.box(jacket, 0, 1.27, 0.798, 0.044, 0.065, 0.011);
  }
}

function bajaj(p: Parts, lights: Parts, variant: number) {
  const blue = variant % 3 === 2 ? 0xf97120 : 0x1683e4;
  tire(p, 0, -0.813, 0.26, 0.15);
  for (const s of sides) {
    tire(p, s * 0.547, 0.613, 0.26, 0.163);
    link(p, blue, [s * 0.105, 0.24, -0.826], [s * 0.389, 0.92, -0.701], 0.036);
    link(
      p,
      rubber,
      [s * 0.532, 0.904, -0.746],
      [s * 0.528, 1.648, -0.55],
      0.041,
    );
    p.box(blue, s * 0.565, 1.18, 0.664, 0.107, 0.68, 0.63);
    lights.box(0xf72321, s * 0.455, 0.728, 1.007, 0.121, 0.229, 0.047);
    lights.box(0xffe189, s * 0.36, 0.821, -0.958, 0.15, 0.125, 0.061);
  }
  p.box(blue, 0, 0.633, 0.179, 1.19, 0.62, 1.637, 0.13);
  p.box(blue, 0, 0.815, -0.722, 1.108, 0.416, 0.497, 0.139);
  p.box(rubber, 0, 1.704, 0.161, 1.292, 0.333, 1.817, 0.159);
  p.box(rubber, 0, 1.26, 0.913, 1.206, 0.88, 0.184);
  p.box(glass, 0, 1.322, 1.011, 0.828, 0.358, 0.031, 0.014);
  p.add(
    new THREE.BoxGeometry(1.044, 0.618, 0.055).rotateX(0.29),
    glass,
    0,
    1.276,
    -0.654,
    true,
  );
  p.box(0xffce3f, 0, 0.66, 1.015, 0.393, 0.166, 0.031);
  p.box(chrome, 0, 0.392, 1.006, 1.217, 0.082, 0.097);
  p.box(graphite, 0, 0.94, 0.449, 0.993, 0.266, 0.398);
  p.box(0x408fce, 0, 1.097, -0.173, 0.358, 0.387, 0.238, 0.09);
  oval(p, 0x915c36, 0, 1.398, -0.231, 0.136, 0.164, 0.148);
}

function auto(
  p: Parts,
  lights: Parts,
  type: "car" | "truck" | "taxi" | "angkot",
  variant: number,
) {
  const taxi = type === "taxi",
    truck = type === "truck",
    minibus = type === "angkot";
  const mpv = type === "car" && variant % 3 !== 1;
  const half = truck ? 2.46 : minibus ? 1.65 : 1.83;
  const x = truck ? 0.93 : minibus ? 0.765 : 0.82;
  const paint = taxi
    ? 0x43b8ed
    : truck
      ? [0x88bc24, 0xf2b32b, 0x167fc8][variant % 3]
      : minibus
        ? [0x2d9bd7, 0xd74335, 0x0488aa][variant % 3]
        : [cream, graphite, 0x8a9ba6, 0x194c75, 0xb32328, 0xebece7][
            variant % 6
          ];
  const radius = truck ? 0.369 : 0.3;
  p.box(graphite, 0, 0.361, 0, x * 1.9, 0.277, half * 1.93, 0.09);
  p.box(paint, 0, 0.702, 0, x * 2, 0.773, half * 2, 0.114);
  for (const s of sides) {
    for (const end of sides)
      tire(p, (x - 0.033) * s, end * half * 0.625, radius, 0.188);
    p.box(
      rubber,
      s * (x + 0.065),
      1.18,
      -half + 0.748,
      0.159,
      0.115,
      0.219,
      0.042,
    );
    lights.box(0xfff1b4, s * (x - 0.225), 0.794, -half, 0.31, 0.126, 0.047);
    lights.box(0xff223b, s * (x - 0.179), 0.8, half, 0.248, 0.137, 0.061);
    if (mpv || minibus)
      lights.box(
        0xff2533,
        s * (x - 0.111),
        1.1,
        half - 0.046,
        0.103,
        0.516,
        0.082,
      );
  }
  p.box(0x101926, 0, 0.692, -half, 0.712, 0.23, 0.056);
  p.box(chrome, 0, 0.451, half, 1.46, 0.05, 0.047);
  p.box(
    taxi || truck || minibus ? 0xffc431 : variant % 2 ? cream : rubber,
    0,
    0.647,
    half + 0.011,
    0.431,
    0.149,
    0.035,
  );
  if (truck) {
    p.box(glass, 0, 1.48, -1.711, 1.803, 0.84, 1.37, 0.092);
    p.box(paint, 0, 1.964, -1.711, 1.84, 0.19, 1.39, 0.061);
    p.box(cream, 0, 1.798, 0.792, 1.861, 1.669, 3.32, 0.05);
    for (const s of sides) {
      p.box(0x78859a, s * 0.409, 1.808, 2.465, 0.05, 1.499, 0.058);
      p.box(graphite, s * 0.409, 1.338, 2.5, 0.245, 0.057, 0.035);
      p.box(paint, s * 0.929, 1.314, 0.792, 0.029, 0.229, 3.23);
      for (let i = 0; i < 7; i++)
        p.box(chrome, s * 0.934, 1.99, -0.669 + i * 0.477, 0.021, 1.01, 0.041);
    }
    p.box(graphite, 0, 1.799, 2.462, 0.032, 1.606, 0.026);
    p.box(0xffaf22, 0, 2.543, 2.471, 1.747, 0.054, 0.027);
    return;
  }
  const height = minibus ? 1.94 : mpv ? 1.685 : 1.517;
  const z0 = minibus ? -1.533 : -1.166,
    z1 = minibus || mpv ? half - 0.052 : 1.369;
  const cabin = new THREE.BoxGeometry(2 * x - 0.073, height - 1.027, z1 - z0);
  const position = cabin.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 0) continue;
    position.setX(i, position.getX(i) * (minibus ? 0.97 : 0.876));
    position.setZ(
      i,
      position.getZ(i) +
        (position.getZ(i) < 0
          ? minibus
            ? 0.226
            : 0.532
          : mpv || minibus
            ? -0.09
            : -0.438),
    );
  }
  cabin.computeVertexNormals();
  p.add(cabin, glass, 0, (height + 1.027) / 2, (z0 + z1) / 2, true);
  const topZ = z0 + (minibus ? 0.226 : 0.532),
    endZ = z1 - (mpv || minibus ? 0.09 : 0.438);
  p.box(
    minibus ? 0xffc826 : paint,
    0,
    height,
    (topZ + endZ) / 2,
    x * (minibus ? 1.94 : 1.78),
    0.113,
    endZ - topZ + 0.09,
    0.053,
  );
  for (const s of sides) {
    for (const z of minibus
      ? [-0.498, 0.33, 1.048]
      : mpv
        ? [0, 1.036]
        : [0.1]) {
      link(
        p,
        graphite,
        [s * (x - 0.032), 1.06, z],
        [s * (x - (minibus ? 0.055 : 0.131)), height, z],
        0.045,
      );
    }
    if (mpv)
      p.box(rubber, s * 0.587, height + 0.08, 0.515, 0.046, 0.058, 1.889);
    if (minibus) p.box(0xffc534, s * x, 0.896, 0, 0.027, 0.114, 3.146);
  }
  if (taxi || minibus) {
    p.box(
      taxi ? cream : 0xffc826,
      0,
      height + 0.145,
      -0.196,
      0.587,
      0.198,
      0.372,
      0.047,
    );
    p.box(
      taxi ? 0x0b5181 : graphite,
      0,
      height + 0.143,
      -0.002,
      0.414,
      0.092,
      0.022,
    );
  }
  if (minibus) {
    p.box(0xffe368, 0, 1.689, z1, 0.68, 0.159, 0.076);
    p.box(0x0e375a, 0, 1.689, z1 + 0.045, 0.455, 0.055, 0.019);
  }
  p.box(chrome, 0, 0.91, half + 0.01, 1.01, 0.05, 0.027);
  lights.box(0xf72a34, 0, height - 0.045, endZ + 0.047, 0.38, 0.047, 0.047);
}

export function streetVehicle(
  type: Exclude<TrafficVehicleType, "slowBus">,
  variant: number,
) {
  const group = new THREE.Group();
  group.name = type + "-" + variant;
  const p = new Parts(),
    lights = new Parts();
  if (type === "ojol" || type === "motor")
    scooter(p, lights, variant, type === "ojol");
  else if (type === "bajaj") bajaj(p, lights, variant);
  else auto(p, lights, type, variant);
  const body = new THREE.Mesh(
    p.merge(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.47,
      metalness: 0.09,
    }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  const leds = new THREE.Mesh(
    lights.merge(),
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  );
  group.add(body, leds);
  if (type === "ojol" || type === "motor") {
    const hub = new Parts();
    for (const s of sides)
      for (let j = 0; j < 5; j++) {
        const angle = (j * Math.PI * 2) / 5;
        const spoke = new THREE.BoxGeometry(0.012, 0.116, 0.022).rotateX(angle);
        hub.add(
          spoke,
          chrome,
          s * 0.084,
          Math.cos(angle) * 0.115,
          Math.sin(angle) * 0.115,
        );
      }
    const rims = new THREE.Mesh(hub.merge(), body.material);
    rims.name = "rims";
    rims.position.set(0, 0.286, -0.62);
    const rear = rims.clone();
    rear.position.z = 0.62;
    group.add(rims, rear);
  }
  return group;
}
