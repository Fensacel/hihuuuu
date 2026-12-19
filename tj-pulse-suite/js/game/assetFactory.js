/**
 * Hybrid Die-Cast 3D Asset Factory (Three.js MeshPhysicalMaterial clearcoat: 0.9)
 * Includes GLTFLoader CUSTOM_GLB_MAP override hook for optional Meshy AI .glb models
 * in ./assets/models/ with automatic seamless procedural fallback.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BUS_LIVERIES } from "./gameConfig.js";

// Drop Meshy AI .glb files into ./assets/models/ and set their paths here to override procedural meshes:
export const CUSTOM_GLB_MAP = {
  playerBus: null, // e.g. "./assets/models/tj-bus.glb"
  ojol: null,      // e.g. "./assets/models/ojol.glb"
  bajaj: null,     // e.g. "./assets/models/bajaj.glb"
  angkot: null,    // e.g. "./assets/models/angkot.glb"
  car: null,       // e.g. "./assets/models/lcgc.glb"
  truck: null,     // e.g. "./assets/models/truck.glb"
  slowBus: null,   // e.g. "./assets/models/slow-bus.glb"
};

const gltfLoader = new GLTFLoader();
const glbTemplateCache = new Map();

function makeDieCastMat(color, metalness = 0.12) {
  return new THREE.MeshPhysicalMaterial({
    color,
    clearcoat: 0.9,
    clearcoatRoughness: 0.15,
    roughness: 0.25,
    metalness,
  });
}

const MAT_TIRE = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
const MAT_HUB = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.65, roughness: 0.25 });
const MAT_GLASS = new THREE.MeshPhysicalMaterial({
  color: 0x0f172a,
  clearcoat: 1.0,
  roughness: 0.08,
  metalness: 0.35,
});
const MAT_HEADLIGHT = new THREE.MeshStandardMaterial({
  color: 0xfef08a,
  emissive: 0xfde047,
  emissiveIntensity: 1.4,
});
const MAT_TAILLIGHT = new THREE.MeshStandardMaterial({
  color: 0xef4444,
  emissive: 0xdc2626,
  emissiveIntensity: 1.3,
});

function addWheels(group, positions, radius = 0.38, width = 0.28) {
  const wheelGeo = new THREE.CylinderGeometry(radius, radius, width, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.04, 10);
  hubGeo.rotateZ(Math.PI / 2);

  for (const [wx, wy, wz] of positions) {
    const tire = new THREE.Mesh(wheelGeo, MAT_TIRE);
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, MAT_HUB);
    hub.position.set(wx, wy, wz);
    group.add(tire, hub);
  }
}

export async function preloadOptionalGlbModels() {
  const entries = Object.entries(CUSTOM_GLB_MAP).filter(([, url]) => Boolean(url));
  await Promise.all(
    entries.map(
      ([key, url]) =>
        new Promise((resolve) => {
          gltfLoader.load(
            url,
            (gltf) => {
              gltf.scene.traverse((obj) => {
                if (obj.isMesh) {
                  obj.castShadow = true;
                  obj.receiveShadow = true;
                }
              });
              glbTemplateCache.set(key, gltf.scene);
              resolve();
            },
            undefined,
            () => resolve() // Silent fallback to procedural die-cast mesh
          );
        })
    )
  );
}

/**
 * Glossy Die-Cast Player Bus TransJakarta (supports 4 unlockable liveries)
 */
export function createPlayerBusMesh(liveryId = "classic") {
  if (glbTemplateCache.has("playerBus")) {
    return glbTemplateCache.get("playerBus").clone();
  }

  const livery = BUS_LIVERIES.find((l) => l.id === liveryId) || BUS_LIVERIES[0];
  const group = new THREE.Group();

  // Lower glossy painted chassis
  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.92, 4.9),
    makeDieCastMat(livery.bodyBottom)
  );
  lower.position.set(0, 0.78, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // Upper glossy white/cream cabin
  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(1.88, 1.02, 4.82),
    makeDieCastMat(livery.bodyTop)
  );
  upper.position.set(0, 1.72, 0);
  upper.castShadow = true;
  group.add(upper);

  // Corridor accent speed stripe
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.96, 0.16, 4.86),
    makeDieCastMat(livery.stripe, 0.25)
  );
  stripe.position.set(0, 1.24, 0);
  group.add(stripe);

  // Wraparound dark glossy windows (front, rear, sides)
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.72, 0.08), MAT_GLASS);
  frontGlass.position.set(0, 1.72, -2.41);
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 0.08), MAT_GLASS);
  rearGlass.position.set(0, 1.72, 2.41);
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.91, 0.64, 3.9), MAT_GLASS);
  sideGlass.position.set(0, 1.74, 0.05);
  group.add(frontGlass, rearGlass, sideGlass);

  // Rooftop AC pod
  const acPod = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.24, 2.3),
    makeDieCastMat(0xe2e8f0)
  );
  acPod.position.set(0, 2.34, 0.1);
  acPod.castShadow = true;
  group.add(acPod);

  // Headlights (front z = -2.46) & glowing taillights (rear z = +2.46)
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), MAT_HEADLIGHT);
    hl.position.set(sx, 0.68, -2.46);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.08), MAT_TAILLIGHT);
    tl.position.set(sx, 0.74, 2.46);
    group.add(hl, tl);
  }

  addWheels(
    group,
    [
      [-0.95, 0.4, -1.55],
      [0.95, 0.4, -1.55],
      [-0.95, 0.4, 1.55],
      [0.95, 0.4, 1.55],
    ],
    0.4,
    0.3
  );

  return group;
}

/**
 * 6 Jakarta Traffic Die-Cast Models: ojol, bajaj, angkot, car, truck, slowBus
 */
export function createTrafficVehicleMesh(type, colorVariant = 0) {
  if (glbTemplateCache.has(type)) {
    return glbTemplateCache.get(type).clone();
  }

  const group = new THREE.Group();

  if (type === "ojol") {
    // Motor Ojol + Rider wearing bright green jacket & helmet
    const bike = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.65, 1.65),
      makeDieCastMat(0x1f2937)
    );
    bike.position.set(0, 0.52, 0);
    bike.castShadow = true;
    const rider = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.72, 0.55),
      makeDieCastMat(0x16a34a) // iconic ojol green jacket!
    );
    rider.position.set(0, 1.15, 0.08);
    rider.castShadow = true;
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      makeDieCastMat(0x22c55e)
    );
    helmet.position.set(0, 1.72, 0.04);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), MAT_TAILLIGHT);
    tl.position.set(0, 0.68, 0.84);
    group.add(bike, rider, helmet, tl);
    addWheels(
      group,
      [
        [0, 0.28, -0.58],
        [0, 0.28, 0.58],
      ],
      0.28,
      0.18
    );
    return group;
  }

  if (type === "bajaj") {
    // Iconic Orange Jakarta 3-Wheeler Bajaj!
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.85, 2.0),
      makeDieCastMat(0xf97316)
    );
    body.position.set(0, 0.68, 0);
    body.castShadow = true;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.72, 1.65),
      makeDieCastMat(0x1e293b)
    );
    canopy.position.set(0, 1.42, 0.1);
    canopy.castShadow = true;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.45, 0.08), MAT_GLASS);
    wind.position.set(0, 1.38, -0.74);
    for (const sx of [-0.4, 0.4]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.08), MAT_TAILLIGHT);
      tl.position.set(sx, 0.62, 1.02);
      group.add(tl);
    }
    group.add(body, canopy, wind);
    addWheels(
      group,
      [
        [0, 0.26, -0.78],
        [-0.6, 0.26, 0.62],
        [0.6, 0.26, 0.62],
      ],
      0.26,
      0.2
    );
    return group;
  }

  if (type === "angkot") {
    // Blue Jakarta Mikrolet / Angkot Minivan
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 1.38, 3.2),
      makeDieCastMat(0x0284c7)
    );
    body.position.set(0, 0.98, 0);
    body.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.24, 3.12),
      makeDieCastMat(0xfacc15)
    );
    roof.position.set(0, 1.76, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.56, 2.4), MAT_GLASS);
    glass.position.set(0, 1.34, 0.05);
    for (const sx of [-0.52, 0.52]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.08), MAT_TAILLIGHT);
      tl.position.set(sx, 0.68, 1.62);
      group.add(tl);
    }
    group.add(body, roof, glass);
    addWheels(
      group,
      [
        [-0.76, 0.32, -0.95],
        [0.76, 0.32, -0.95],
        [-0.76, 0.32, 0.95],
        [0.76, 0.32, 0.95],
      ],
      0.32,
      0.22
    );
    return group;
  }

  if (type === "truck") {
    // Glossy White Cargo Box Truck + Blue Cab
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 1.55, 1.45),
      makeDieCastMat(0x2563eb)
    );
    cab.position.set(0, 1.12, -1.65);
    cab.castShadow = true;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 2.15, 3.55),
      makeDieCastMat(0xf8fafc)
    );
    box.position.set(0, 1.55, 0.78);
    box.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.94, 0.22, 3.56),
      makeDieCastMat(0xf59e0b)
    );
    stripe.position.set(0, 1.25, 0.78);
    for (const sx of [-0.65, 0.65]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), MAT_TAILLIGHT);
      tl.position.set(sx, 0.7, 2.57);
      group.add(tl);
    }
    group.add(cab, box, stripe);
    addWheels(
      group,
      [
        [-0.92, 0.4, -1.55],
        [0.92, 0.4, -1.55],
        [-0.92, 0.4, 1.65],
        [0.92, 0.4, 1.65],
      ],
      0.4,
      0.3
    );
    return group;
  }

  if (type === "slowBus") {
    // Slower TransJakarta Bus in traffic
    return createPlayerBusMesh("retro");
  }

  // Default: Pastel Glossy LCGC / SUV
  const pastelColors = [0x38bdf8, 0xfb7185, 0xfbbf24, 0x34d399, 0xa78bfa, 0xf1f5f9];
  const paint = pastelColors[colorVariant % pastelColors.length];
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.72, 3.3),
    makeDieCastMat(paint)
  );
  chassis.position.set(0, 0.66, 0);
  chassis.castShadow = true;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.62, 1.85),
    makeDieCastMat(paint)
  );
  cabin.position.set(0, 1.28, 0.12);
  cabin.castShadow = true;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.46, 1.55), MAT_GLASS);
  glass.position.set(0, 1.28, 0.12);
  for (const sx of [-0.54, 0.54]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), MAT_TAILLIGHT);
    tl.position.set(sx, 0.68, 1.67);
    group.add(tl);
  }
  group.add(chassis, cabin, glass);
  addWheels(
    group,
    [
      [-0.82, 0.32, -1.0],
      [0.82, 0.32, -1.0],
      [-0.82, 0.32, 1.0],
      [0.82, 0.32, 1.0],
    ],
    0.32,
    0.24
  );
  return group;
}

/**
 * Miniature Halte TransJakarta Prop along Left Sidewalk
 */
export function createMiniHalteMesh() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.85, 9.0),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 })
  );
  base.position.set(0, 0.42, 0);
  base.receiveShadow = true;

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 0.45, 9.4),
    makeDieCastMat(0x1d4ed8)
  );
  roof.position.set(0.2, 3.1, 0);
  roof.castShadow = true;

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(3.06, 0.18, 9.44),
    makeDieCastMat(0xf59e0b)
  );
  stripe.position.set(0.2, 2.86, 0);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 8.2), MAT_GLASS);
  glass.position.set(1.1, 1.85, 0);

  g.add(base, roof, stripe, glass);
  return g;
}

/**
 * Low-Poly Miniature Jakarta Tree
 */
export function createLowPolyTreeMesh() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 1.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
  );
  trunk.position.y = 0.7;
  const foliage = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.05, 0),
    makeDieCastMat(0x16a34a, 0.05)
  );
  foliage.position.y = 2.1;
  foliage.castShadow = true;
  g.add(trunk, foliage);
  return g;
}

/**
 * Finish Line Arch — "GERBANG HALTE KOTA" at 5.000m
 */
export function createFinishGateMesh(roadWidth) {
  const g = new THREE.Group();
  const pillarGeo = new THREE.BoxGeometry(0.9, 6.2, 0.9);
  const matBlue = makeDieCastMat(0x1d4ed8);
  const matOrange = makeDieCastMat(0xf59e0b);
  const matWhite = makeDieCastMat(0xffffff);

  const leftPillar = new THREE.Mesh(pillarGeo, matBlue);
  leftPillar.position.set(-roadWidth / 2 - 1.1, 3.1, 0);
  const rightPillar = new THREE.Mesh(pillarGeo, matBlue);
  rightPillar.position.set(roadWidth / 2 + 1.1, 3.1, 0);

  const arch = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 3.2, 1.5, 1.1), matBlue);
  arch.position.set(0, 5.8, 0);
  const band = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 3.26, 0.3, 1.16), matOrange);
  band.position.set(0, 5.05, 0);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(roadWidth * 0.72, 0.72, 1.18), matWhite);
  sign.position.set(0, 5.9, 0);

  g.add(leftPillar, rightPillar, arch, band, sign);
  return g;
}
