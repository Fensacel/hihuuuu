/**
 * Jakarta Traffic System, Horn Panic AI, Halte Checkpoints, Detour Gates & Rain Events
 * Memory-leak free: cleans up all entities once z < 0.
 */

import { LANE_CENTERS } from "../data/routesData.js";
import { MAX_Z } from "./roadProjector.js";

const CAR_COLORS = ["#475569", "#64748B", "#7C2D12", "#1E3A8A", "#374151"];
const MOTO_COLORS = ["#B91C1C", "#1D4ED8", "#334155", "#0F766E"];

export class TrafficSystem {
  constructor() {
    this.reset(null);
  }

  reset(route) {
    this.route = route;
    this.obstacles = [];
    this.haltes = [];
    this.detourGates = [];
    this.spawnTimer = 0.9;
    this.nextHalteDist = route ? route.halteIntervalMeters : 600;
    this.halteIndex = 0;
    this.nextDetourDist = route ? route.detourAtMeters : 1500;
    this.detourAnnouncedDist = -1;
    this.rainTimer = 24; // first rain starts ~24s into shift
    this.rainDurationLeft = 0;
    this.nextId = 1;
  }

  getNextHalteInfo(distanceMeters) {
    if (!this.route) return { name: "Blok M", distMeters: 600, progress: 0 };
    const name = this.route.haltes[this.halteIndex % this.route.haltes.length];
    const distMeters = Math.max(0, this.nextHalteDist - distanceMeters);
    const interval = this.route.halteIntervalMeters;
    const progress = Math.max(0, Math.min(1, 1 - distMeters / interval));
    return { name, distMeters, progress };
  }

  /**
   * Horn Panic AI: motor penerobos in Lane 0 (or encroaching into Lane 0)
   * panic immediately, blink right signal, and swerve out to Lane 1/2!
   */
  triggerHornPanic() {
    let chasedCount = 0;
    for (const obs of this.obstacles) {
      if (
        obs.type === "moto" &&
        !obs.panicking &&
        obs.z >= 1.5 &&
        obs.z <= 44 &&
        obs.worldX < -0.65
      ) {
        obs.panicking = true;
        obs.targetLane = Math.random() < 0.65 ? 1 : 2;
        obs.targetWorldX = LANE_CENTERS[obs.targetLane];
        obs.speedKmh += 12;
        chasedCount++;
      }
    }
    return chasedCount;
  }

  update(dt, state, callbacks) {
    const { speedKmh, distanceMeters, playerX, playerLane, braking } = state;
    const route = this.route;
    if (!route) return;

    // 1. Periodic Jakarta Rain Event (15-20 seconds)
    if (this.rainDurationLeft > 0) {
      this.rainDurationLeft -= dt;
      state.rainIntensity = Math.min(1, state.rainIntensity + dt * 0.7);
      if (this.rainDurationLeft <= 0) {
        this.rainTimer = 28 + Math.random() * 14;
      }
    } else {
      state.rainIntensity = Math.max(0, state.rainIntensity - dt * 0.5);
      this.rainTimer -= dt;
      if (this.rainTimer <= 0) {
        this.rainDurationLeft = 15 + Math.random() * 5;
        callbacks.onToast("HUJAN JAKARTA! WIPER AKTIF · HATI-HATI LICIN", "warning", 3.2);
      }
    }

    // 2. Spawn Halte TransJakarta Checkpoint when approaching within ~130m (z = 56)
    const metersToHalte = this.nextHalteDist - distanceMeters;
    const hasActiveHalte = this.haltes.some((h) => !h.passed);
    if (!hasActiveHalte && metersToHalte <= 120) {
      const halteName = route.haltes[this.halteIndex % route.haltes.length];
      this.haltes.push({
        id: this.nextId++,
        name: halteName,
        z: MAX_Z - 4,
        served: false,
        passed: false,
      });
    }

    // 3. Detour Event Warning & Gate Spawn
    const metersToDetour = this.nextDetourDist - distanceMeters;
    if (metersToDetour <= 260 && this.detourAnnouncedDist !== this.nextDetourDist) {
      this.detourAnnouncedDist = this.nextDetourDist;
      state.detourWarningTimer = 5.2;
      callbacks.onDetourWarning(route.detourWarningText);
    }
    if (metersToDetour <= 118 && !this.detourGates.some((g) => g.markerDist === this.nextDetourDist)) {
      this.detourGates.push({
        id: this.nextId++,
        markerDist: this.nextDetourDist,
        z: MAX_Z - 2,
        cleared: false,
        hit: false,
      });
      // Clear conflicting obstacles near the detour gate
      this.obstacles = this.obstacles.filter((o) => o.z < MAX_Z - 14);
    }

    // 4. Spawn Jakarta Traffic Obstacles
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && speedKmh > 12) {
      const speedFactor = Math.max(0.65, 65 / Math.max(35, speedKmh));
      this.spawnTimer = route.spawnIntervalSec * speedFactor * (0.78 + Math.random() * 0.45);
      this.spawnObstacle(route);
    }

    // 5. Advance & Evaluate Obstacles (z-motion relative to player bus speed)
    const busUnitsPerSec = (speedKmh / 3.6) * 0.48;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      const obsUnitsPerSec = (obs.speedKmh / 3.6) * 0.48;
      obs.z -= (busUnitsPerSec - obsUnitsPerSec) * dt;

      // Moto suddenly cutting into Lane 0 from Lane 1!
      if (obs.type === "moto" && obs.sneakIntoBusway && !obs.panicking && obs.z < 30 && obs.z > 10) {
        obs.sneakIntoBusway = false;
        obs.targetLane = 0;
        obs.targetWorldX = LANE_CENTERS[0];
      }

      // Angkot ngetem: randomly stops abruptly with hazard lights!
      if (obs.type === "angkot" && !obs.hazardOn && obs.z < 32 && obs.z > 12 && obs.willStopSuddenly) {
        obs.hazardOn = true;
        obs.speedKmh = 6;
      }

      // Smooth lateral movement for swerving/panicking motos
      if (obs.targetWorldX !== undefined) {
        const lerpRate = obs.panicking ? 6.5 : 2.8;
        obs.worldX += (obs.targetWorldX - obs.worldX) * Math.min(1, dt * lerpRate);
      }

      // Forgiving Collision Check (narrower hitbox than visual sprite!)
      if (
        !obs.hit &&
        state.invulnTimer <= 0 &&
        obs.z <= 2.05 &&
        obs.z >= 0.85 &&
        Math.abs(obs.worldX - playerX) < obs.hitboxHalfW
      ) {
        obs.hit = true;
        callbacks.onCrash(obs);
      }

      // Clean up passed entities (zero memory leaks!)
      if (obs.z < 0 || obs.z > MAX_Z + 12) {
        this.obstacles.splice(i, 1);
      }
    }

    // 6. Advance & Evaluate Halte TransJakarta Checkpoints
    for (let i = this.haltes.length - 1; i >= 0; i--) {
      const halte = this.haltes[i];
      halte.z -= busUnitsPerSec * dt;

      // Pick-Up Check: in Lane 0 inside the glowing stop zone & slowed down safely!
      if (
        !halte.served &&
        !halte.passed &&
        halte.z <= 5.8 &&
        halte.z >= 0.8 &&
        playerLane === 0 &&
        (speedKmh <= 48 || (braking && speedKmh <= 56))
      ) {
        halte.served = true;
        halte.passed = true;
        this.halteIndex++;
        this.nextHalteDist = distanceMeters + route.halteIntervalMeters;
        callbacks.onHalteServed(halte.name);
      }

      // Missed Halte ("bablas")
      if (!halte.served && !halte.passed && halte.z < 0.75) {
        halte.passed = true;
        this.halteIndex++;
        this.nextHalteDist = distanceMeters + route.halteIntervalMeters;
        callbacks.onHalteMissed(halte.name);
      }

      if (halte.z < -4) {
        this.haltes.splice(i, 1);
      }
    }

    // 7. Advance & Evaluate Detour Gates (blocking Lanes 0 & 1)
    for (let i = this.detourGates.length - 1; i >= 0; i--) {
      const gate = this.detourGates[i];
      gate.z -= busUnitsPerSec * dt;

      if (!gate.cleared && !gate.hit && gate.z <= 2.0 && gate.z >= 0.85) {
        if (playerX < 0.05) {
          // Hit the Lanes 0-1 detour barricade!
          gate.hit = true;
          this.nextDetourDist = distanceMeters + 1700;
          callbacks.onCrash({ type: "detour_barricade", label: "Barikade Detour" });
        } else {
          // Cleanly took the open right Detour lanes (Lanes 2-3)!
          gate.cleared = true;
          this.nextDetourDist = distanceMeters + 1700;
          callbacks.onDetourCleared();
        }
      }

      if (gate.z < -2) {
        if (!gate.cleared && !gate.hit) {
          this.nextDetourDist = distanceMeters + 1700;
        }
        this.detourGates.splice(i, 1);
      }
    }
  }

  spawnObstacle(route) {
    // Avoid blocking right on top of a halte or detour gate
    const nearSpecial =
      this.haltes.some((h) => h.z > MAX_Z - 16) ||
      this.detourGates.some((g) => g.z > MAX_Z - 18);
    if (nearSpecial) return;

    const roll = Math.random();
    let obs;

    if (roll < route.motoIntruderChance) {
      // Motor Penerobos Busway (either directly in Lane 0 or sneaking from Lane 1 -> 0!)
      const startInLane1 = Math.random() < 0.42;
      const lane = startInLane1 ? 1 : 0;
      obs = {
        id: this.nextId++,
        type: "moto",
        label: "Motor Penerobos",
        worldX: LANE_CENTERS[lane],
        targetWorldX: LANE_CENTERS[lane],
        z: MAX_Z,
        speedKmh: 28 + Math.random() * 14,
        hitboxHalfW: 0.34,
        panicking: false,
        sneakIntoBusway: startInLane1,
        color: MOTO_COLORS[Math.floor(Math.random() * MOTO_COLORS.length)],
        riderColor: Math.random() < 0.55 ? "#166534" : "#1E293B",
        hit: false,
      };
    } else if (roll < route.motoIntruderChance + 0.14) {
      // Lane 0 Complete Blocker: Stalled TJ Bus or Orange Roadwork Cones
      const isBus = Math.random() < 0.55;
      obs = {
        id: this.nextId++,
        type: isBus ? "stalled_bus" : "roadwork",
        label: isBus ? "Bus TJ Mogok" : "Proyek Galian",
        worldX: LANE_CENTERS[0],
        z: MAX_Z,
        speedKmh: 0,
        hitboxHalfW: 0.44,
        hit: false,
      };
    } else if (roll < route.motoIntruderChance + 0.14 + route.angkotHazardChance) {
      // Angkot Ngetem in Lanes 1..3
      const lane = 1 + Math.floor(Math.random() * 3);
      obs = {
        id: this.nextId++,
        type: "angkot",
        label: "Angkot Ngetem",
        worldX: LANE_CENTERS[lane],
        z: MAX_Z,
        speedKmh: 22 + Math.random() * 14,
        hitboxHalfW: 0.42,
        hazardOn: Math.random() < 0.35,
        willStopSuddenly: Math.random() < 0.55,
        hit: false,
      };
    } else {
      // Mobil Pribadi in Lanes 1..3
      const lane = 1 + Math.floor(Math.random() * 3);
      obs = {
        id: this.nextId++,
        type: "car",
        label: "Mobil Pribadi",
        worldX: LANE_CENTERS[lane],
        z: MAX_Z,
        speedKmh: 30 + Math.random() * 18,
        hitboxHalfW: 0.42,
        color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
        hit: false,
      };
    }

    // Never spawn directly overlapping another vehicle in the same lane at MAX_Z
    const crowded = this.obstacles.some(
      (o) => o.z > MAX_Z - 10 && Math.abs(o.worldX - obs.worldX) < 0.75
    );
    if (!crowded) {
      this.obstacles.push(obs);
    }
  }
}
