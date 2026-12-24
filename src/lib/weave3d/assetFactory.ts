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

import { createBusModel } from "../vehicles/tjBus";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getVehicleConfig, type VehicleId } from "./gameConfig";

import {streetVehicle} from "../vehicles/streetVehicles";
import type { TrafficVehicleType } from "./trafficFlow";
export type { TrafficVehicleType } from "./trafficFlow";

export const CUSTOM_GLB_MAP: Partial<Record<VehicleId | TrafficVehicleType, string | null>> = {
  mikrotrans: null,
  metrotrans: null,
  classic: null,
  pink: null,
  ev: null,
  gandeng: null,
  ojol: null,
  motor: null,
  taxi: null,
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
export function createPlayerVehicleMesh(vehicleId: VehicleId = "mikrotrans", headsign?:string): THREE.Group {
  if (glbTemplateCache.has(vehicleId)) {
    return glbTemplateCache.get(vehicleId)!.clone();
  }

  return createBusModel(getVehicleConfig(vehicleId), false, headsign);
}

export function createTrafficVehicleMesh(
  type: TrafficVehicleType,
  colorVariant = 0,
  headsign?:string
): THREE.Group {
  if (glbTemplateCache.has(type)) {
    return glbTemplateCache.get(type)!.clone();
  }

  if(type==="slowBus"){
    return createPlayerVehicleMesh((["classic","ev","pink"] as const)[colorVariant%3],headsign);
  }
  return streetVehicle(type,colorVariant);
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

  // Platform seats, front pylon and a backlit route diagram.
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.18, 3.8), stripe.material);
  bench.position.set(-0.34, 1.22, -0.55);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.57, 3.8), roof.material);
  back.position.set(-0.59, 1.54, -0.55);
  const feet = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.48, 0.12), pillarMat, 2);
  feet.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-0.34, 0.94, -2.05));
  feet.setMatrixAt(1, new THREE.Matrix4().makeTranslation(-0.34, 0.94, 0.95));
  const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.31, 0.19), roof.material);
  pylon.position.set(0.35, 1.87, 4.15);
  const sign = document.createElement("canvas");
  sign.width = 128;
  sign.height = 256;
  const ctx = sign.getContext("2d")!;
  ctx.fillStyle = "#064594";
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = "#fff";
  ctx.font = "900 53px Arial";
  ctx.textAlign = "center";
  ctx.fillText("TJ", 64, 59);
  ctx.fillRect(8, 76, 112, 172);
  ctx.fillStyle = "#f58220";
  ctx.fillRect(28, 93, 7, 134);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = "#094ba6";
    ctx.beginPath();
    ctx.arc(31, 96 + i * 32, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(49, 92 + i * 32, 58 - (i % 3) * 9, 8);
  }
  const diagram = new THREE.CanvasTexture(sign);
  diagram.colorSpace = THREE.SRGBColorSpace;
  const info = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.22), new THREE.MeshBasicMaterial({ map: diagram }));
  info.position.set(0.35, 1.87, 4.25);
  g.add(bench, back, feet, pylon, info);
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
