/**
 * Object-Pooled 3D Jakarta 5-Lane Highway, Busway Separator, Miniature Halte,
 * Low-Poly Trees, City Skyscrapers, Glowing Night PJU Streetlamps & Dynamic Zone Sky/Fog.
 */

import * as THREE from "three";
import {
  FINISH_DISTANCE_M,
  LANE_WIDTH,
  ROAD_WIDTH,
  ZONES,
} from "./gameConfig.js";
import {
  createFinishGateMesh,
  createLowPolyTreeMesh,
  createMiniHalteMesh,
} from "./assetFactory.js";

const SEGMENT_LENGTH = 20;
const POOL_SIZE = 14;

export class WorldBuilder {
  constructor(scene, lights) {
    this.scene = scene;
    this.lights = lights;
    this.segments = [];
    this.lampBulbs = [];
    this.finishGate = null;
    this.finishGateActive = false;

    this._skyColor = new THREE.Color(ZONES[0].skyHex);
    this._fogColor = new THREE.Color(ZONES[0].fogHex);
    this._targetSky = new THREE.Color();
    this._targetFog = new THREE.Color();
    this._targetSun = new THREE.Color();

    this._buildPool();
  }

  _buildPool() {
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.72,
    });
    const buswayMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.62,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.85,
    });
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const sepYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const sepBlack = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5 });

    const bldgColors = [0xf8fafc, 0xe2e8f0, 0xdbeafe, 0xfef3c7, 0xf1f5f9];
    const bldgMats = bldgColors.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 })
    );

    const buswayX = -ROAD_WIDTH / 2 + LANE_WIDTH / 2;
    const sepX = -ROAD_WIDTH / 2 + LANE_WIDTH;

    for (let i = 0; i < POOL_SIZE; i++) {
      const seg = new THREE.Group();

      // Main 5-lane road slab
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(ROAD_WIDTH, 0.2, SEGMENT_LENGTH),
        asphaltMat
      );
      road.position.set(0, -0.1, 0);
      road.receiveShadow = true;
      seg.add(road);

      // Leftmost Lane (-2) Jalur Khusus Busway highlight surface
      const buswayStrip = new THREE.Mesh(
        new THREE.BoxGeometry(LANE_WIDTH - 0.14, 0.22, SEGMENT_LENGTH),
        buswayMat
      );
      buswayStrip.position.set(buswayX, -0.095, 0);
      buswayStrip.receiveShadow = true;
      seg.add(buswayStrip);

      // Dashed Yellow-Black Busway Separator Curbs along x = sepX
      for (let d = -7.5; d <= 7.5; d += 5) {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.26, 2.2),
          Math.abs(Math.round(d)) % 2 === 1 ? sepYellow : sepBlack
        );
        curb.position.set(sepX, 0.13, d);
        curb.castShadow = true;
        seg.add(curb);
      }

      // White dashed lane markings for regular lanes
      for (let lIdx = 2; lIdx <= 4; lIdx++) {
        const lx = -ROAD_WIDTH / 2 + lIdx * LANE_WIDTH;
        for (const dz of [-5, 5]) {
          const dash = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.03, 3.6),
            dashMat
          );
          dash.position.set(lx, 0.015, dz);
          seg.add(dash);
        }
      }

      // Left & Right Sidewalks
      for (const side of [-1, 1]) {
        const sw = new THREE.Mesh(
          new THREE.BoxGeometry(6.5, 0.36, SEGMENT_LENGTH),
          sidewalkMat
        );
        sw.position.set(side * (ROAD_WIDTH / 2 + 3.25), 0.08, 0);
        sw.receiveShadow = true;
        seg.add(sw);

        // PJU Streetlamp Pole + Glowing Bulb (activates in Senja / Malam!)
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6),
          poleMat
        );
        pole.position.set(side * (ROAD_WIDTH / 2 + 0.75), 2.6, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.1), poleMat);
        arm.position.set(side * (ROAD_WIDTH / 2 + 0.2), 5.15, 0);
        const bulbMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 0,
        });
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.24), bulbMat);
        bulb.position.set(side * (ROAD_WIDTH / 2 - 0.25), 5.08, 0);
        this.lampBulbs.push(bulbMat);
        seg.add(pole, arm, bulb);

        // Low-poly Jakarta roadside tree
        if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
          const tree = createLowPolyTreeMesh();
          tree.position.set(side * (ROAD_WIDTH / 2 + 1.8), 0.24, -6);
          seg.add(tree);
        }

        // Miniature Jakarta Skyscraper / Building
        const bh = 6 + ((i * 7 + (side > 0 ? 5 : 2)) % 14);
        const bw = 4.2 + ((i * 3) % 3);
        const bd = 7.5 + ((i * 5) % 6);
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, bd),
          bldgMats[(i + (side > 0 ? 2 : 0)) % bldgMats.length]
        );
        bldg.position.set(side * (ROAD_WIDTH / 2 + 4.4 + bw * 0.35), bh / 2, 2);
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        seg.add(bldg);
      }

      // Every 4th segment: Miniature Halte TransJakarta on Left Sidewalk!
      if (i % 4 === 2) {
        const halte = createMiniHalteMesh();
        halte.position.set(-ROAD_WIDTH / 2 - 1.5, 0.24, 0);
        seg.add(halte);
      }

      seg.position.z = 20 - i * SEGMENT_LENGTH;
      this.scene.add(seg);
      this.segments.push(seg);
    }

    // Finish Gate ("Gerbang Halte Kota" at 5.000m)
    this.finishGate = createFinishGateMesh(ROAD_WIDTH);
    this.finishGate.visible = false;
    this.scene.add(this.finishGate);
  }

  reset() {
    this.segments.forEach((seg, i) => {
      seg.position.z = 20 - i * SEGMENT_LENGTH;
    });
    if (this.finishGate) {
      this.finishGate.visible = false;
      this.finishGateActive = false;
    }
    this._applyZoneAtmosphere(0, 1);
  }

  update(dt, speedMps, totalDistanceM) {
    const moveZ = speedMps * dt;
    let farthestZ = 0;
    for (const seg of this.segments) {
      seg.position.z += moveZ;
      if (seg.position.z < farthestZ) farthestZ = seg.position.z;
    }

    // Recycle segments that pass behind camera back to far horizon
    for (const seg of this.segments) {
      if (seg.position.z > 32) {
        seg.position.z = farthestZ - SEGMENT_LENGTH;
        farthestZ = seg.position.z;
      }
    }

    // Spawn & move Finish Gate at 5.000m
    const distToFinish = FINISH_DISTANCE_M - totalDistanceM;
    if (distToFinish <= 200 && distToFinish >= -25) {
      this.finishGate.visible = true;
      this.finishGate.position.z = -distToFinish;
    } else if (this.finishGate.visible) {
      this.finishGate.visible = false;
    }

    this._applyZoneAtmosphere(totalDistanceM, dt * 1.4);
  }

  _applyZoneAtmosphere(distanceM, lerpStep) {
    const d = distanceM % FINISH_DISTANCE_M;
    let zone = ZONES[0];
    if (d >= ZONES[2].startM) zone = ZONES[2];
    else if (d >= ZONES[1].startM) zone = ZONES[1];

    const alpha = Math.min(1, lerpStep);
    this._targetSky.setHex(zone.skyHex);
    this._targetFog.setHex(zone.fogHex);
    this._targetSun.setHex(zone.sunColor);

    this._skyColor.lerp(this._targetSky, alpha);
    this._fogColor.lerp(this._targetFog, alpha);

    this.scene.background = this._skyColor;
    if (this.scene.fog) {
      this.scene.fog.color.copy(this._fogColor);
      this.scene.fog.density += (zone.fogDensity - this.scene.fog.density) * alpha;
    }

    if (this.lights.dirLight) {
      this.lights.dirLight.color.lerp(this._targetSun, alpha);
      this.lights.dirLight.intensity +=
        (zone.sunIntensity - this.lights.dirLight.intensity) * alpha;
    }
    if (this.lights.hemiLight) {
      this.lights.hemiLight.color.lerp(new THREE.Color(zone.hemiSky), alpha);
      this.lights.hemiLight.groundColor.lerp(new THREE.Color(zone.hemiGround), alpha);
    }

    // Glow PJU streetlamp bulbs during Senja & Malam!
    const targetGlow = zone.lampGlow * 1.8;
    for (const mat of this.lampBulbs) {
      mat.emissiveIntensity += (targetGlow - mat.emissiveIntensity) * alpha;
    }
  }
}
