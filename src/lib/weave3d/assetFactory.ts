/**
 * Hybrid Glossy Miniature Die-Cast 3D Asset Factory (Three.js MeshPhysicalMaterial)
 * 6 Distinct Playable TransJakarta Fleet Models:
 * 1. Mikrotrans JakLingko (starter angkot putih-biru AC)
 * 2. Metrotrans Low-Entry (bus sedang oranye-putih)
 * 3. BRT Klasik Biru-Putih
 * 4. Pink Bus Wanita
 * 5. Bus Listrik EV Monokrom (cyan neon accent)
 * 6. Bus Gandeng K1 (articulated 2-section coach with accordion bellows!)
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getVehicleConfig, type VehicleId } from "./gameConfig";

export type TrafficVehicleType =
  | "ojol"
  | "bajaj"
  | "angkot"
  | "car"
  | "truck"
  | "slowBus";

export const CUSTOM_GLB_MAP: Partial<Record<VehicleId | TrafficVehicleType, string | null>> = {
  mikrotrans: null,
  metrotrans: null,
  classic: null,
  pink: null,
  ev: null,
  gandeng: null,
  ojol: null,
  bajaj: null,
  angkot: null,
  car: null,
  truck: null,
  slowBus: null,
};

const gltfLoader = new GLTFLoader();
const glbTemplateCache = new Map<string, THREE.Group>();

function makeDieCastMat(color: number, metalness = 0.12) {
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
const MAT_CYAN_LED = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x0ea5e9,
  emissiveIntensity: 1.6,
});

function addWheels(
  group: THREE.Group,
  positions: Array<[number, number, number]>,
  radius = 0.38,
  width = 0.28
) {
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

export async function preloadOptionalGlbModels(): Promise<void> {
  const entries = Object.entries(CUSTOM_GLB_MAP).filter(([, url]) => Boolean(url));
  await Promise.all(
    entries.map(
      ([key, url]) =>
        new Promise<void>((resolve) => {
          if (!url) return resolve();
          gltfLoader.load(
            url,
            (gltf) => {
              gltf.scene.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  obj.castShadow = true;
                  obj.receiveShadow = true;
                }
              });
              glbTemplateCache.set(key, gltf.scene);
              resolve();
            },
            undefined,
            () => resolve()
          );
        })
    )
  );
}

/**
 * Builds the 6 Distinct Glossy Die-Cast Player TransJakarta Vehicles!
 */
export function createPlayerVehicleMesh(vehicleId: VehicleId = "mikrotrans"): THREE.Group {
  if (glbTemplateCache.has(vehicleId)) {
    return glbTemplateCache.get(vehicleId)!.clone();
  }

  const cfg = getVehicleConfig(vehicleId);
  const group = new THREE.Group();

  // 1. MIKROTRANS JAKLINGKO (Compact agile white-blue-orange AC minivan!)
  if (vehicleId === "mikrotrans") {
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(1.44, 0.68, 3.25),
      makeDieCastMat(cfg.bodyBottom)
    );
    lower.position.set(0, 0.62, 0);
    lower.castShadow = true;

    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.84, 3.1),
      makeDieCastMat(cfg.bodyTop)
    );
    upper.position.set(0, 1.36, 0.04);
    upper.castShadow = true;

    const orangeStripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.14, 3.22),
      makeDieCastMat(cfg.stripe)
    );
    orangeStripe.position.set(0, 0.98, 0);

    // Roof JakLingko mini sign pod
    const roofPod = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.22, 0.65),
      makeDieCastMat(0x0e3c8c)
    );
    roofPod.position.set(0, 1.88, -0.75);
    const roofLed = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.08), MAT_CYAN_LED);
    roofLed.position.set(0, 1.88, -1.09);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.54, 0.08), MAT_GLASS);
    frontGlass.position.set(0, 1.38, -1.52);
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.5, 0.08), MAT_GLASS);
    rearGlass.position.set(0, 1.38, 1.6);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.43, 0.48, 2.35), MAT_GLASS);
    sideGlass.position.set(0, 1.4, 0.06);

    for (const sx of [-0.46, 0.46]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.08), MAT_HEADLIGHT);
      hl.position.set(sx, 0.56, -1.64);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.08), MAT_TAILLIGHT);
      tl.position.set(sx, 0.58, 1.64);
      group.add(hl, tl);
    }

    group.add(lower, upper, orangeStripe, roofPod, roofLed, frontGlass, rearGlass, sideGlass);
    addWheels(
      group,
      [
        [-0.72, 0.3, -1.02],
        [0.72, 0.3, -1.02],
        [-0.72, 0.3, 1.02],
        [0.72, 0.3, 1.02],
      ],
      0.3,
      0.22
    );
    return group;
  }

  // 2. METROTRANS LOW-ENTRY (Medium orange-white low-floor bus)
  if (vehicleId === "metrotrans") {
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.85, 4.35),
      makeDieCastMat(cfg.bodyBottom)
    );
    lower.position.set(0, 0.72, 0);
    lower.castShadow = true;

    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(1.74, 0.94, 4.28),
      makeDieCastMat(cfg.bodyTop)
    );
    upper.position.set(0, 1.6, 0);
    upper.castShadow = true;

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 0.16, 4.32),
      makeDieCastMat(cfg.stripe)
    );
    stripe.position.set(0, 1.15, 0);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.66, 0.08), MAT_GLASS);
    frontGlass.position.set(0, 1.6, -2.15);
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.62, 0.08), MAT_GLASS);
    rearGlass.position.set(0, 1.6, 2.15);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.77, 0.58, 3.4), MAT_GLASS);
    sideGlass.position.set(0, 1.62, 0.05);

    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.9), makeDieCastMat(0xe2e8f0));
    acPod.position.set(0, 2.18, 0.1);

    for (const sx of [-0.6, 0.6]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), MAT_HEADLIGHT);
      hl.position.set(sx, 0.62, -2.19);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.08), MAT_TAILLIGHT);
      tl.position.set(sx, 0.66, 2.19);
      group.add(hl, tl);
    }

    group.add(lower, upper, stripe, frontGlass, rearGlass, sideGlass, acPod);
    addWheels(
      group,
      [
        [-0.88, 0.36, -1.35],
        [0.88, 0.36, -1.35],
        [-0.88, 0.36, 1.35],
        [0.88, 0.36, 1.35],
      ],
      0.36,
      0.26
    );
    return group;
  }

  // 6. BUS GANDENG K1 (Articulated 2-Section Orange-Red Coach with Accordion Joint!)
  if (vehicleId === "gandeng") {
    const matBot = makeDieCastMat(cfg.bodyBottom);
    const matTop = makeDieCastMat(cfg.bodyTop);
    const matStripe = makeDieCastMat(cfg.stripe, 0.2);
    const matAccordion = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });

    // Front section (z: -3.2 .. +0.1)
    const fLow = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.92, 3.3), matBot);
    fLow.position.set(0, 0.78, -1.55);
    fLow.castShadow = true;
    const fUp = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.02, 3.24), matTop);
    fUp.position.set(0, 1.72, -1.55);
    fUp.castShadow = true;
    const fStr = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 3.28), matStripe);
    fStr.position.set(0, 1.24, -1.55);
    const fSideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.91, 0.64, 2.75), MAT_GLASS);
    fSideGlass.position.set(0, 1.74, -1.55);

    // Accordion Bellows Joint (z: +0.1 .. +0.85)
    const bellows = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.82, 0.78), matAccordion);
    bellows.position.set(0, 1.28, 0.45);
    bellows.castShadow = true;

    // Rear articulated trailer section (z: +0.85 .. +3.2)
    const rLow = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.92, 2.35), matBot);
    rLow.position.set(0, 0.78, 2.02);
    rLow.castShadow = true;
    const rUp = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.02, 2.3), matTop);
    rUp.position.set(0, 1.72, 2.02);
    rUp.castShadow = true;
    const rStr = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 2.32), matStripe);
    rStr.position.set(0, 1.24, 2.02);
    const rSideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.91, 0.64, 1.9), MAT_GLASS);
    rSideGlass.position.set(0, 1.74, 2.02);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.72, 0.08), MAT_GLASS);
    frontGlass.position.set(0, 1.72, -3.19);
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 0.08), MAT_GLASS);
    rearGlass.position.set(0, 1.72, 3.19);

    const acPod1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 1.8), makeDieCastMat(0xe2e8f0));
    acPod1.position.set(0, 2.34, -1.5);
    const acPod2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 1.4), makeDieCastMat(0xe2e8f0));
    acPod2.position.set(0, 2.34, 2.0);

    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), MAT_HEADLIGHT);
      hl.position.set(sx, 0.68, -3.22);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.08), MAT_TAILLIGHT);
      tl.position.set(sx, 0.74, 3.22);
      group.add(hl, tl);
    }

    group.add(
      fLow, fUp, fStr, fSideGlass,
      bellows,
      rLow, rUp, rStr, rSideGlass,
      frontGlass, rearGlass, acPod1, acPod2
    );
    addWheels(
      group,
      [
        [-0.95, 0.4, -2.35],
        [0.95, 0.4, -2.35],
        [-0.95, 0.4, -0.45],
        [0.95, 0.4, -0.45],
        [-0.95, 0.4, 2.25],
        [0.95, 0.4, 2.25],
      ],
      0.4,
      0.3
    );
    return group;
  }

  // 3, 4, 5: FULL-SIZE BRT BUS (Classic, Pink Bus Wanita, EV Monokrom)
  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.92, 4.9),
    makeDieCastMat(cfg.bodyBottom)
  );
  lower.position.set(0, 0.78, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;

  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(1.88, 1.02, 4.82),
    makeDieCastMat(cfg.bodyTop)
  );
  upper.position.set(0, 1.72, 0);
  upper.castShadow = true;

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.96, 0.16, 4.86),
    vehicleId === "ev" ? MAT_CYAN_LED : makeDieCastMat(cfg.stripe, 0.25)
  );
  stripe.position.set(0, 1.24, 0);

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.72, 0.08), MAT_GLASS);
  frontGlass.position.set(0, 1.72, -2.41);
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 0.08), MAT_GLASS);
  rearGlass.position.set(0, 1.72, 2.41);
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.91, 0.64, 3.9), MAT_GLASS);
  sideGlass.position.set(0, 1.74, 0.05);

  const acPod = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.24, 2.3),
    makeDieCastMat(vehicleId === "ev" ? 0x18181b : 0xe2e8f0)
  );
  acPod.position.set(0, 2.34, 0.1);
  acPod.castShadow = true;

  if (vehicleId === "ev") {
    const evBar = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 2.34), MAT_CYAN_LED);
    evBar.position.set(0, 2.46, 0.1);
    group.add(evBar);
  }

  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), MAT_HEADLIGHT);
    hl.position.set(sx, 0.68, -2.46);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.08), MAT_TAILLIGHT);
    tl.position.set(sx, 0.74, 2.46);
    group.add(hl, tl);
  }

  group.add(lower, upper, stripe, frontGlass, rearGlass, sideGlass, acPod);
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

export function createTrafficVehicleMesh(
  type: TrafficVehicleType,
  colorVariant = 0
): THREE.Group {
  if (glbTemplateCache.has(type)) {
    return glbTemplateCache.get(type)!.clone();
  }

  const group = new THREE.Group();

  if (type === "ojol") {
    const bike = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 1.65), makeDieCastMat(0x1f2937));
    bike.position.set(0, 0.52, 0);
    bike.castShadow = true;
    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.55), makeDieCastMat(0x16a34a));
    rider.position.set(0, 1.15, 0.08);
    rider.castShadow = true;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), makeDieCastMat(0x22c55e));
    helmet.position.set(0, 1.72, 0.04);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), MAT_TAILLIGHT);
    tl.position.set(0, 0.68, 0.84);
    group.add(bike, rider, helmet, tl);
    addWheels(group, [[0, 0.28, -0.58], [0, 0.28, 0.58]], 0.28, 0.18);
    return group;
  }

  if (type === "bajaj") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.85, 2.0), makeDieCastMat(0xf97316));
    body.position.set(0, 0.68, 0);
    body.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 1.65), makeDieCastMat(0x1e293b));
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
    addWheels(group, [[0, 0.26, -0.78], [-0.6, 0.26, 0.62], [0.6, 0.26, 0.62]], 0.26, 0.2);
    return group;
  }

  if (type === "angkot") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.38, 3.2), makeDieCastMat(0x0284c7));
    body.position.set(0, 0.98, 0);
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 3.12), makeDieCastMat(0xfacc15));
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
      [[-0.76, 0.32, -0.95], [0.76, 0.32, -0.95], [-0.76, 0.32, 0.95], [0.76, 0.32, 0.95]],
      0.32,
      0.22
    );
    return group;
  }

  if (type === "truck") {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.55, 1.45), makeDieCastMat(0x2563eb));
    cab.position.set(0, 1.12, -1.65);
    cab.castShadow = true;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.15, 3.55), makeDieCastMat(0xf8fafc));
    box.position.set(0, 1.55, 0.78);
    box.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 3.56), makeDieCastMat(0xf59e0b));
    stripe.position.set(0, 1.25, 0.78);
    for (const sx of [-0.65, 0.65]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), MAT_TAILLIGHT);
      tl.position.set(sx, 0.7, 2.57);
      group.add(tl);
    }
    group.add(cab, box, stripe);
    addWheels(
      group,
      [[-0.92, 0.4, -1.55], [0.92, 0.4, -1.55], [-0.92, 0.4, 1.65], [0.92, 0.4, 1.65]],
      0.4,
      0.3
    );
    return group;
  }

  if (type === "slowBus") {
    return createPlayerVehicleMesh("classic");
  }

  const pastelColors = [0x38bdf8, 0xfb7185, 0xfbbf24, 0x34d399, 0xa78bfa, 0xf1f5f9];
  const paint = pastelColors[colorVariant % pastelColors.length];
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.72, 3.3), makeDieCastMat(paint));
  chassis.position.set(0, 0.66, 0);
  chassis.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 1.85), makeDieCastMat(paint));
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
    [[-0.82, 0.32, -1.0], [0.82, 0.32, -1.0], [-0.82, 0.32, 1.0], [0.82, 0.32, 1.0]],
    0.32,
    0.24
  );
  return group;
}

export function createMiniHalteMesh(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.72, 9.2),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 })
  );
  base.position.set(0, 0.36, 0);
  base.receiveShadow = true;

  // Yellow tactile safety line along platform edge
  const safetyLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.04, 9.1),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  safetyLine.position.set(1.12, 0.74, 0);

  // Sleek steel support pillars
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.35 });
  for (const pz of [-3.8, 0, 3.8]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.18), pillarMat);
    p.position.set(-0.95, 1.95, pz);
    g.add(p);
  }

  // Translucent blue-tinted glass screen & warm ceiling strip
  const shelterGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.9, 8.2),
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.42,
      roughness: 0.12,
      metalness: 0.3,
    })
  );
  shelterGlass.position.set(-0.92, 1.85, 0);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.38, 9.6), makeDieCastMat(0x0e3c8c));
  roof.position.set(0.2, 3.25, 0);
  roof.castShadow = true;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.16, 9.64), makeDieCastMat(0xf58220));
  stripe.position.set(0.2, 3.02, 0);

  const ceilingLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.06, 7.6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 0.9 })
  );
  ceilingLight.position.set(0.2, 2.98, 0);

  g.add(base, safetyLine, shelterGlass, roof, stripe, ceilingLight);
  return g;
}

export function createLowPolyTreeMesh(): THREE.Group {
  const g = new THREE.Group();

  // Concrete sidewalk planter pot
  const pot = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.34, 1.15),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 })
  );
  pot.position.y = 0.17;
  pot.receiveShadow = true;

  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.08, 0.92),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 })
  );
  soil.position.y = 0.35;

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 1.75, 7),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
  );
  trunk.position.y = 1.15;
  trunk.castShadow = true;

  // Layered lush tropical foliage canopy (3 varied green clusters)
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 });
  const leafMid = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.74 });
  const leafBright = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });

  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), leafDark);
  c1.position.set(-0.32, 2.25, 0.18);
  c1.castShadow = true;

  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), leafMid);
  c2.position.set(0.38, 2.38, -0.22);
  c2.castShadow = true;

  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.78, 1), leafBright);
  c3.position.set(0.02, 2.88, 0.05);
  c3.castShadow = true;

  g.add(pot, soil, trunk, c1, c2, c3);
  return g;
}

export function createFinishGateMesh(roadWidth: number): THREE.Group {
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
