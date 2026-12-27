import * as THREE from "three";
import { Parts } from "./vehicleParts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { VehicleConfig } from "../weave3d/gameConfig";

// Local axes: +Y up, -Z front. Shared by the Mercator layer and the chase camera.
const ink = 0x101c31,
  glass = 0x24425d,
  chrome = 0xb8cddd,
  white = 0xf4fbff;
const sides = [-1, 1];
const resources = new WeakMap<THREE.Group, THREE.Object3D[]>();

// One atlas per detailed vehicle. Route numbers here belong only to the game.
function lettering(
  cfg: VehicleConfig,
  half: number,
  mini: boolean,
  headsign?: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const routes = {
    classic: "1   KOTA",
    ev: "6   RAGUNAN",
    pink: "1   BLOK M",
    metrotrans: "1A   BALAI KOTA",
    gandeng: "1   KOTA",
    mikrotrans: "JAK   MIKROTRANS",
  };
  function row(i: number, bg: string, fg: string, text: string, size: number) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, i * 128, 1024, 128);
    ctx.fillStyle = fg;
    ctx.font = "900 " + size + "px " + (i === 0 ? "monospace" : "Arial");
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(text, 512, i * 128 + 68, 970);
  }
  row(0, "#080f1d", "#ffbc38", headsign ?? routes[cfg.id], 100);
  row(
    1,
    "#ffffff",
    cfg.id === "pink" ? "#c92076" : "#07519d",
    mini ? "Mikrotrans" : "transjakarta",
    110,
  );
  row(2, "#ffbc2d", "#111827", "B  70" + cfg.tier + "  TJ", 106);
  row(
    3,
    "#0e213b",
    "#ffffff",
    cfg.id === "ev" ? "ELECTRIC   /   EV" : "TJ    •    00" + cfg.tier,
    98,
  );
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  const panels: THREE.BufferGeometry[] = [];
  function panel(
    row: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    angle: number,
  ) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < 4; i++)
      uv.setY(i, 1 - (row + 0.98 - uv.getY(i) * 0.96) / 4);
    panels.push(g.rotateY(angle).translate(x, y, z));
  }
  for (const s of sides) {
    const rot = s === 1 ? 0 : Math.PI;
    panel(0, 0, 2.53, s * (half + 0.018), 1.72, 0.31, rot);
    panel(2, 0, 0.62, s * (half + 0.062), 0.59, 0.145, rot);
    panel(
      1,
      s * 1.251,
      1.22,
      cfg.id === "gandeng" ? -3.08 : -0.53,
      mini ? 1.24 : 1.65,
      0.24,
      (s * Math.PI) / 2,
    );
  }
  panel(3, 0, 1.86, half + 0.018, 1.18, 0.21, 0);
  panel(1, 0, 1.22, half + 0.011, 1.32, 0.225, 0);
  return new THREE.Mesh(
    mergeGeometries(panels),
    new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false }),
  );
}

export function halfLength(cfg: VehicleConfig) {
  return cfg.id === "gandeng"
    ? 7.65
    : cfg.id === "mikrotrans"
      ? 3.1
      : cfg.id === "metrotrans"
        ? 4.3
        : 5.25;
}

export const DOOR_HALF_WIDTH = 0.73;
export const DOOR_TOP = 2.82;

// The detailed map layer instantiates door leaves separately. Build real
// recesses with a floor and an aisle so passengers can pass into the body.
function boardingShell(
  parts: Parts,
  cfg: VehicleConfig,
  half: number,
  doors: { centers: readonly number[]; floor: number; openRoof?: boolean },
) {
  const box = parts.box.bind(parts);
  const { centers, floor } = doors;
  const height = DOOR_TOP - floor;
  box(
    cfg.bodyBottom,
    0,
    (floor + 0.36) / 2,
    0,
    2.48,
    floor - 0.36,
    2 * half - 0.02,
  );
  box(ink, 0, floor - 0.04, 0, 2.51, 0.08, 2 * half - 0.02);
  if (!doors.openRoof)
    box(ink, 0, floor + height / 2, 0, 0.14, height, half * 2 - 0.02);
  else box(0xaebdcb, 0, floor, 0, 2.4, 0.03, half * 2 - 0.1);
  let start = -half;
  for (const door of [...centers, half + DOOR_HALF_WIDTH]) {
    const end = door - DOOR_HALF_WIDTH;
    const length = end - start;
    const z = (start + end) / 2;
    box(cfg.bodyBottom, 0, (floor + 1.51) / 2, z, 2.48, 1.51 - floor, length);
    box(cfg.bodyTop, 0, 1.29, z, 2.49, 0.48, length);
    if (!doors.openRoof) box(ink, 0, 2.16, z, 2.48, 1.34, length);
    const panes = Math.max(1, Math.round(length / 1.36));
    const pitch = length / panes;
    for (const side of sides) {
      for (let i = 0; i < panes; i++) {
        if (doors.openRoof) {
          box(ink, side * 1.22, 2.16, start + pitch * i, 0.08, 1.34, 0.065);
          continue;
        }
        box(
          glass,
          side * 1.24,
          2.12,
          start + pitch * (i + 0.5),
          0.024,
          1.19,
          pitch - 0.075,
        );
      }
      if (floor < 0.87)
        box(cfg.stripe, side * 1.246, 0.87, z, 0.022, 0.082, length);
      if (door < half) {
        box(
          0xffbd26,
          side * 1.24,
          floor,
          door,
          0.12,
          0.06,
          2 * DOOR_HALF_WIDTH,
        );
        for (const edge of sides)
          box(
            0xffb62e,
            side * 1.06,
            floor + height / 2,
            door + edge * 0.67,
            0.05,
            height,
            0.05,
          );
      }
    }
    start = door + DOOR_HALF_WIDTH;
  }
  if (floor >= 0.87) box(cfg.stripe, 0, 0.87, 0, 2.51, 0.08, half * 2 - 0.14);
}

export function createDoorLeaf(floor: number) {
  const p = new Parts();
  const h = DOOR_TOP - floor;
  const y = floor + h / 2;
  p.box(ink, 0, y, 0, 0.066, h, DOOR_HALF_WIDTH);
  p.box(0x3c6987, 0, y + 0.05, 0, 0.08, h - 0.28, DOOR_HALF_WIDTH - 0.105);
  p.box(0xa5d4e2, 0, y + 0.4, 0, 0.085, 0.065, DOOR_HALF_WIDTH - 0.11);
  p.box(0xffbd26, 0, floor + 0.13, 0, 0.09, 0.095, DOOR_HALF_WIDTH - 0.04);
  return new THREE.Mesh(
    p.merge(),
    new THREE.MeshStandardMaterial({ vertexColors: true }),
  );
}

// Two detail levels share the same proportions. In map mode even the wheels
// are combined with the shell for one instanced draw per fleet type.
export function createBusModel(
  cfg: VehicleConfig,
  mapMode = false,
  headsign?: string,
  mapDoors?: { centers: readonly number[]; floor: number; openRoof?: boolean },
) {
  const root = new THREE.Group();
  root.name = "TJ-" + cfg.id;
  const mini = cfg.id === "mikrotrans",
    electric = cfg.id === "ev",
    articulated = cfg.id === "gandeng";
  const half = halfLength(cfg),
    base = cfg.bodyBottom,
    trim = cfg.stripe;
  const solid = new Parts(),
    lights = mapMode ? solid : new Parts();
  const body = solid.box.bind(solid);
  const lamp = lights.box.bind(lights);
  const sections = articulated
    ? [
        [-half, 0.55],
        [1.41, half],
      ]
    : [[-half, half]];
  for (const [start, end] of sections) {
    const z = (start + end) / 2,
      length = end - start;
    body(ink, 0, 0.46, z, 2.27, 0.29, length - 0.19, 0.08);
    if (mapDoors) {
      boardingShell(solid, cfg, half, mapDoors);
    } else {
      body(base, 0, 0.95, z, 2.48, 1.13, length - 0.02, 0.14);
      body(cfg.bodyTop, 0, 1.29, z, 2.49, 0.48, length - 0.015, 0.09);
      body(ink, 0, 2.13, z, 2.48, 1.46, length, 0.13);
    }
    if (mapDoors?.openRoof) {
      for (const s of sides) {
        body(trim, s * 1.21, 2.82, z, 0.1, 0.12, length);
        body(cfg.bodyTop, 0, 2.82, s * (half - 0.06), 2.42, 0.12, 0.12);
      }
      continue;
    }
    body(cfg.bodyTop, 0, 2.94, z, 2.47, 0.26, length - 0.025, 0.12);
    body(trim, 0, 2.82, z, 2.48, 0.067, length - 0.14);
    for (const side of sides) {
      if (mapDoors) continue;
      const panes = mini ? 3 : Math.max(2, Math.round((length - 0.3) / 1.32));
      const pitch = (length - 0.28) / panes;
      for (let j = 0; j < panes; j++) {
        body(
          glass,
          side * 1.24,
          2.12,
          start + 0.14 + pitch * (j + 0.5),
          0.024,
          1.19,
          pitch - 0.061,
        );
      }
      body(trim, side * 1.246, 0.87, z, 0.022, 0.082, length - 0.23);
      if (!mapMode) {
        body(chrome, side * 1.246, 0.51, z, 0.022, 0.038, length - 0.26);
        // Curved two-tone sweep below the belt line.
        const shape = new THREE.Shape();
        const span = length - 0.32;
        shape.moveTo(0, 0.6);
        shape.bezierCurveTo(span * 0.52, 0.41, span * 0.56, 1.56, span, 1.45);
        shape.lineTo(span, 1.02);
        shape.bezierCurveTo(span * 0.58, 1.1, span * 0.62, 0.19, 0, 0.51);
        const swoop = new THREE.ShapeGeometry(shape);
        if (side > 0) {
          swoop.scale(-1, 1, 1);
          const indices = swoop.getIndex()!;
          for (let i = 0; i < indices.count; i += 3) {
            const a = indices.getX(i);
            indices.setX(i, indices.getX(i + 2));
            indices.setX(i + 2, a);
          }
        }
        swoop.rotateY((side * Math.PI) / 2);
        solid.add(swoop, trim, side * 1.249, 0, start + 0.16);
        for (let j = 0; j < 3; j++)
          body(
            ink,
            side * 1.255,
            0.68 + j * 0.067,
            end - 0.48,
            0.018,
            0.032,
            0.57,
          );
      }
    }
    // Twin roof fans and vents are identifiable from the overhead camera.
    const acZ = z + (mini ? 0.64 : 0.28);
    const acLength = mini ? 1.45 : 3.05;
    body(chrome, 0, 3.1, acZ, 1.77, 0.13, acLength + 0.14, 0.06);
    body(white, 0, 3.2, acZ, 1.69, 0.19, acLength, 0.09);
    for (const offset of mini ? [0] : [-0.61, 0.61]) {
      solid.disc(
        ink,
        0,
        3.3,
        acZ + offset,
        0.47,
        0.035,
        true,
        mapMode ? 10 : 24,
      );
      if (!mapMode) {
        solid.disc(chrome, 0, 3.33, acZ + offset, 0.135, 0.035, true);
        for (let k = 0; k < 6; k++) {
          const angle = (k * Math.PI) / 3;
          const blade = new THREE.BoxGeometry(0.3, 0.022, 0.091).rotateY(
            angle + 0.35,
          );
          solid.add(
            blade,
            0x567187,
            Math.cos(angle) * 0.28,
            3.327,
            acZ + offset - Math.sin(angle) * 0.28,
          );
        }
      }
    }
    if (!mapMode)
      for (const s of sides)
        for (let i = 0; i < 10; i++)
          body(
            0x8199ac,
            s * 0.65,
            3.299,
            acZ + (i - 4.5) * acLength * 0.08,
            0.19,
            0.016,
            0.046,
          );
    body(base, 0, 3.063, start + 0.62, 2.31, 0.042, 0.74);
    if (mini) {
      body(0x0747a6, 0, 3.22, start + 1.02, 1.26, 0.36, 0.62, 0.1);
      lamp(0x78e1ff, 0, 3.25, start + 0.7, 0.98, 0.16, 0.04);
    }
    if (electric)
      for (const s of sides)
        body(trim, 0, 3.15, z + s * 3.03, 1.8, 0.24, 2.5, 0.09);
  }
  if (articulated) {
    body(ink, 0, 1.72, 0.98, 2.16, 2.54, 1.1);
    for (let i = 0; i < 8; i++)
      body(0x607289, 0, 1.74, 0.605 + i * 0.107, 2.31, 2.63, 0.054);
  }

  // Windshield, destination board, protective bumpers and LED clusters.
  for (const s of sides) {
    body(glass, 0, 1.93, s * half, 2.19, 0.82, 0.018);
    body(ink, 0, 0.63, s * half, 2.26, 0.31, 0.1, 0.047);
    body(ink, 0, 2.54, s * half, 1.96, 0.41, 0.022);
    lamp(0xffb324, 0, 2.55, s * (half + 0.013), 1.04, 0.14, 0.008);
    body(ink, s * 1.35, 2.41, -half + 0.32, 0.19, 0.44, 0.16, 0.065);
    body(ink, s * 1.25, 2.62, -half + 0.32, 0.33, 0.07, 0.08);
    lamp(0xfffce1, s * 0.86, 0.9, -half, 0.52, 0.155, 0.058, 0.025);
    lamp(0xf42234, s * 1.005, 1.016, half, 0.21, 0.79, 0.06, 0.028);
    if (!mapMode) {
      lamp(0xffbe2e, s * 1.005, 1.03, half + 0.038, 0.21, 0.12, 0.024);
      lamp(white, s * 1.005, 0.786, half + 0.038, 0.21, 0.081, 0.024);
      body(ink, s * 0.5, 1.6, -half - 0.025, 0.79, 0.039, 0.03);
      solid.add(
        new THREE.BoxGeometry(0.055, 0.76, 0.03).rotateZ(-0.37),
        ink,
        s * 0.51,
        1.84,
        -half - 0.028,
      );
      body(chrome, s * 1.35, 2.405, -half + 0.407, 0.15, 0.33, 0.025);
      for (const doorZ of mini
        ? [0.84]
        : articulated
          ? [-half + 0.88, -1.38, 2.49]
          : [-half + 0.85, 0.93]) {
        if (mini && s === 1) {
          body(ink, s * 1.26, 1.26, -1.69, 0.041, 0.078, 0.4);
          continue;
        }
        const low = mini || cfg.id === "metrotrans";
        body(
          ink,
          s * 1.264,
          low ? 1.61 : 1.86,
          doorZ,
          0.043,
          low ? 2.22 : 1.72,
          mini ? 0.89 : 1.03,
        );
        for (const dz of [-0.23, 0.23]) {
          body(
            glass,
            s * 1.292,
            low ? 1.65 : 1.87,
            doorZ + dz,
            0.022,
            low ? 1.92 : 1.52,
            mini ? 0.33 : 0.38,
          );
        }
        body(0xffb22e, s * 1.3, low ? 0.53 : 1.036, doorZ, 0.04, 0.061, 0.99);
      }
    }
  }
  lamp(0xff2528, 0, 2.776, half, 1.2, 0.054, 0.037);
  if (!mapMode) {
    body(ink, 0, 0.87, half, 1.38, 0.25, 0.036);
    for (let i = 0; i < 3; i++)
      body(chrome, 0, 0.79 + i * 0.077, half + 0.021, 1.31, 0.019, 0.012);
    body(ink, 0, 0.89, -half, 1.05, 0.16, 0.03);
    body(chrome, 0, 0.89, -half - 0.02, 0.67, 0.034, 0.03);
    if (typeof document !== "undefined")
      root.add(lettering(cfg, half, mini, headsign));
    root.add(
      new THREE.Mesh(
        lights.merge(),
        new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      ),
    );
  }

  const paint = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.39,
    metalness: 0.12,
  });
  const axles = articulated
    ? [-half + 2.02, -0.68, half - 1.95]
    : mini
      ? [-1.88, 1.86]
      : [-half + 2.03, half - 1.88];
  for (const z of axles) {
    const wheels = mapMode ? solid : new Parts();
    const origin = mapMode ? z : 0;
    const y = mapMode ? 0.51 : 0;
    for (const s of sides) {
      wheels.disc(
        0x101525,
        1.17 * s,
        y,
        origin,
        0.51,
        0.31,
        false,
        mapMode ? 10 : 24,
      );
      wheels.disc(chrome, 1.335 * s, y, origin, 0.32, 0.03);
      if (!mapMode) {
        wheels.disc(0x3a475f, 1.359 * s, y, 0, 0.21, 0.023);
        wheels.disc(white, 1.38 * s, y, 0, 0.1, 0.035);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          wheels.disc(
            chrome,
            s * 1.379,
            Math.sin(a) * 0.158,
            Math.cos(a) * 0.158,
            0.031,
            0.023,
            false,
            6,
          );
        }
      }
    }
    if (!mapMode) {
      const axle = new THREE.Mesh(wheels.merge(), paint);
      axle.name = "axle";
      axle.castShadow = true;
      axle.position.set(0, 0.51, z);
      root.add(axle);
    }
  }
  const hull = new THREE.Mesh(solid.merge(), paint);
  hull.name = "coachwork";
  hull.castShadow = !mapMode;
  hull.receiveShadow = !mapMode;
  root.add(hull);
  if (mini) {
    // Make the van hood project beyond its sloped windscreen. Deform the
    // connected trim, glass and lettering together, leaving the axles fixed.
    for (const part of root.children) {
      if (!(part instanceof THREE.Mesh) || part.name === "axle") continue;
      const g = part.geometry;
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i),
          y = pos.getY(i);
        const slope = THREE.MathUtils.clamp((y - 1.22) / 1.56, 0, 1);
        const front = THREE.MathUtils.clamp((-z - half + 2.2) / 1.85, 0, 1);
        pos.setZ(i, z + front * (0.78 * slope));
        pos.setX(i, pos.getX(i) * (1 - 0.052 * slope));
      }
      g.computeVertexNormals();
    }
  }
  if (!mapMode) {
    root.scale.set(cfg.halfW / 1.24, mini ? 0.478 : 0.622, cfg.halfL / half);
    resources.set(root, [...root.children]);
  }
  return root;
}

export function driveBus(bus: THREE.Group, distance: number) {
  for (const child of bus.children) {
    if (child.name === "axle")
      child.rotation.x =
        (child.rotation.x - distance / (0.51 * bus.scale.y)) % (Math.PI * 2);
  }
}

export function disposeBus(bus: THREE.Group) {
  const parts = resources.get(bus);
  if (!parts) return;
  resources.delete(bus);
  const paints = new Set<
    THREE.MeshStandardMaterial | THREE.MeshBasicMaterial
  >();
  for (const child of parts) {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      paints.add(child.material);
    }
  }
  for (const paint of paints) {
    paint.map?.dispose();
    paint.dispose();
  }
}
