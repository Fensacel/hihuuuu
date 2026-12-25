import * as THREE from "three";
import { Parts } from "./vehicleParts";

// The boarding edge faces local -X. One vertex-coloured mesh per type
// keeps the whole line renderable in two instanced draws.
export function createShelter(brt: boolean, cutaway = false) {
  const p = new Parts();
  const canopy = cutaway ? new Parts() : p;
  const halfWidth = brt ? 2.25 : 1.45;
  const half = brt ? 8 : 4.4;
  const deck = brt ? 1.04 : 0.21;
  const roof = deck + (brt ? 3.06 : 2.74);
  const blue = 0x0653a4,
    navy = 0x102f56,
    aqua = 0x00b8d2;
  const white = 0xf5fbff,
    yellow = 0xffc21d,
    steel = 0x6986a1;
  const back = halfWidth - 0.32,
    front = -halfWidth + 0.34;
  const length = half * 2,
    bays = brt ? 6 : 4,
    bay = (length - 1) / bays;
  p.box(0x475c74, 0, deck / 2, 0, halfWidth * 2 - 0.27, deck, length - 0.1);
  p.box(0xd7e3ed, 0, deck - 0.07, 0, halfWidth * 2, 0.14, length);
  p.box(yellow, -halfWidth + 0.17, deck + 0.015, 0, 0.21, 0.03, length - 0.1);
  if (brt) p.box(blue, 0, 0.67, 0, halfWidth * 2 - 0.12, 0.26, length - 0.06);

  for (let i = 0; i <= bays; i++) {
    const z = -half + 0.5 + i * bay;
    const h = roof - deck;
    p.box(navy, back, deck + h / 2, z, 0.17, h, 0.17);
    if (brt || i === 0 || i === bays)
      p.box(blue, front, deck + h / 2, z, 0.16, h, 0.16);
    canopy.box(steel, 0, roof - 0.2, z, halfWidth * 2 - 0.25, 0.14, 0.13);
    if (i === bays) continue;
    const mid = z + bay / 2;
    // Frosted back panels, sight stripe, bench and boarding gates.
    canopy.box(
      i % 2 ? 0x8ecbe1 : 0xa9ddee,
      back,
      deck + h * 0.47,
      mid,
      0.075,
      h * 0.86,
      bay - 0.09,
    );
    p.box(white, back, deck + 1.28, mid, 0.1, 0.16, bay);
    p.box(blue, back, deck + 0.4, mid, 0.12, 0.67, bay);
    if (i % 2 === 0) {
      p.box(navy, back - 0.35, deck + 0.36, mid, 0.49, 0.62, bay - 0.55);
      p.box(aqua, back - 0.36, deck + 0.71, mid, 0.6, 0.1, bay - 0.47);
    }
    if (brt && i % 3 !== 1) {
      p.box(0x528faf, front, deck + 0.59, mid, 0.09, 1.14, bay);
      p.box(white, front, deck + 1.19, mid, 0.15, 0.09, bay);
    }
    if (brt && i % 3 === 1) {
      p.box(navy, front, roof - 0.52, mid, 0.26, 0.4, bay - 0.1);
      p.box(yellow, front - 0.14, roof - 0.52, mid, 0.04, 0.12, 1.5);
    }
  }
  // Two shallow pitched roof wings flank a continuous blue skylight.
  const wing = halfWidth * 0.82;
  for (const side of [-1, 1]) {
    canopy.add(
      new THREE.BoxGeometry(wing, 0.18, length + 0.16).rotateZ(-side * 0.13),
      white,
      side * (halfWidth - wing / 2),
      roof + 0.17,
      0,
    );
    canopy.box(
      blue,
      side * (halfWidth - 0.08),
      roof - 0.09,
      0,
      0.19,
      0.42,
      length + 0.16,
    );
    canopy.box(
      aqua,
      side * (halfWidth - 0.08),
      roof - 0.28,
      0,
      0.22,
      0.1,
      length + 0.18,
    );
    canopy.box(
      blue,
      0,
      roof - 0.08,
      side * (half + 0.05),
      halfWidth * 2,
      0.4,
      0.17,
    );
  }
  canopy.box(0x2186be, 0, roof + 0.21, 0, halfWidth * 0.38, 0.18, length);
  for (let i = 0; i <= bays; i++)
    canopy.box(
      white,
      0,
      roof + 0.31,
      -half + 0.5 + i * bay,
      halfWidth * 0.4,
      0.09,
      0.1,
    );

  // Wayfinding pylon with a white H on both faces.
  const x = front + 0.46,
    z = half - 0.32;
  p.box(navy, x, deck + 1.9, z, 0.3, 3.8, 0.27);
  p.box(blue, x, roof + 0.61, z, 1.35, 1.52, 0.32, 0.09);
  p.box(yellow, x, roof - 0.08, z, 1.33, 0.15, 0.36);
  for (const dx of [-0.32, 0.32])
    p.box(white, x + dx, roof + 0.67, z, 0.19, 0.94, 0.35);
  p.box(white, x, roof + 0.67, z, 0.6, 0.17, 0.35);
  const mesh = new THREE.Mesh(
    p.merge(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
    }),
  );
  mesh.name = brt ? "Peron-BRT" : "Halte-tepi-jalan";
  const cover = cutaway
    ? new THREE.Mesh(
        canopy.merge(),
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        }),
      )
    : null;
  return { mesh, halfWidth, cover };
}
