/**
 * TJ PULSE: NIGHT DRIVER — Entry Point, Fixed-Timestep 60fps Game Loop & State Machine
 * Pure Vanilla ES Modules (Zero Framework, Zero Build Step)
 */

import { getRouteById, LANE_CENTERS } from "./data/routesData.js";
import {
  CANVAS_W,
  CANVAS_H,
  drawNightSkyAndSkyline,
  drawPseudo3DRoad,
  drawStreetLamps,
} from "./engine/roadProjector.js";
import {
  drawMotoSprite,
  drawCarSprite,
  drawAngkotSprite,
  drawStalledBusSprite,
  drawRoadworkSprite,
  drawDetourGateSprite,
  drawHalteCheckpointSprite,
  drawHornShockwave,
} from "./engine/pixelSprites.js";
import { drawRainAndWipers, drawCockpit } from "./engine/cockpitRenderer.js";
import { TrafficSystem } from "./engine/trafficSystem.js";
import { AudioSynth } from "./engine/audioSynth.js";
import { HudOverlay } from "./ui/hudOverlay.js";

const HORN_COOLDOWN_SEC = 5.0;
const FIXED_DT = 1 / 60;

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const traffic = new TrafficSystem();
const audio = new AudioSynth();

const state = {
  mode: "menu", // "menu" | "playing" | "gameover"
  route: getRouteById("K1"),
  timeSec: 0,
  distanceMeters: 0,
  speedKmh: 28,
  playerLane: 0,
  playerX: LANE_CENTERS[0],
  steerAngle: 0,
  braking: false,
  keyBrake: false,
  touchBrake: false,
  inBusway: true,
  headwaySec: 46,
  score: 0,
  combo: 1,
  health: 4,
  maxHealth: 4,
  invulnTimer: 0,
  hornCooldown: 0,
  hornVisualTimer: 0,
  detourWarningTimer: 0,
  rainIntensity: 0,
  shakeTimer: 0,
  shakeIntensity: 0,
  flashTimer: 0,
  flashColor: "",
  haltesServed: 0,
  honkedIntruders: 0,
  nextHalteDist: 600,
};

function startShift(routeId) {
  const route = getRouteById(routeId);
  state.mode = "playing";
  state.route = route;
  state.distanceMeters = 0;
  state.speedKmh = route.baseCruiseKmh * 0.65;
  state.playerLane = 0;
  state.playerX = LANE_CENTERS[0];
  state.steerAngle = 0;
  state.braking = false;
  state.keyBrake = false;
  state.touchBrake = false;
  state.inBusway = true;
  state.headwaySec = route.initialHeadwaySec;
  state.score = 0;
  state.combo = 1;
  state.health = state.maxHealth;
  state.invulnTimer = 0;
  state.hornCooldown = 0;
  state.hornVisualTimer = 0;
  state.detourWarningTimer = 0;
  state.rainIntensity = 0;
  state.shakeTimer = 0;
  state.shakeIntensity = 0;
  state.flashTimer = 0;
  state.haltesServed = 0;
  state.honkedIntruders = 0;
  state.nextHalteDist = route.halteIntervalMeters;

  traffic.reset(route);
  hud.setMode("playing", route);
  hud.showToast(`SHIFT ${route.code} DIMULAI · JAGA LAJUR 0 BUSWAY!`, "success", 2.4);

  audio.ensureContext();
  audio.startEngine();
}

function showMenu() {
  state.mode = "menu";
  state.braking = false;
  state.keyBrake = false;
  state.touchBrake = false;
  audio.stopEngine();
  audio.setBraking(false);
  hud.setMode("menu");
}

function endShift(reasonType, reasonText) {
  if (state.mode !== "playing") return;
  state.mode = "gameover";
  state.braking = false;
  state.keyBrake = false;
  state.touchBrake = false;
  audio.stopEngine();
  audio.setBraking(false);

  hud.showGameOver({
    reasonType,
    reasonText,
    score: state.score,
    distanceMeters: state.distanceMeters,
    haltesServed: state.haltesServed,
    honkedIntruders: state.honkedIntruders,
  });
}

function steerLane(delta) {
  if (state.mode !== "playing") return;
  const nextLane = Math.max(0, Math.min(3, state.playerLane + delta));
  if (nextLane !== state.playerLane) {
    state.playerLane = nextLane;
  }
}

function fireAirhorn() {
  if (state.mode !== "playing" || state.hornCooldown > 0) return;
  state.hornCooldown = HORN_COOLDOWN_SEC;
  state.hornVisualTimer = 0.55;
  audio.playAirhorn();

  const chased = traffic.triggerHornPanic();
  if (chased > 0) {
    state.honkedIntruders += chased;
    const bonus = chased * 75 * state.combo;
    state.score += bonus;
    audio.playAlertPing(true);
    hud.showToast(
      `KLAKSON! ${chased} PENEROBOS MINGGIR (+${bonus})`,
      "success",
      2.0
    );
  }
}

const hud = new HudOverlay({
  onSelectRoute: (routeId) => {
    state.route = getRouteById(routeId);
  },
  onStart: (routeId) => startShift(routeId),
  onShowMenu: () => showMenu(),
  onToggleMute: () => {
    const nextMuted = !audio.muted;
    audio.setMuted(nextMuted);
    if (!nextMuted && state.mode === "playing") {
      audio.startEngine();
    }
    return nextMuted;
  },
  onSteer: (delta) => steerLane(delta),
  onHorn: () => fireAirhorn(),
  onBrakeChange: (active) => {
    state.touchBrake = active;
  },
});

// === KEYBOARD CONTROLS ===
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (state.mode === "menu" && k === "enter") {
    e.preventDefault();
    startShift(hud.selectedRouteId);
    return;
  }
  if (state.mode === "gameover" && k === "enter") {
    e.preventDefault();
    startShift(hud.selectedRouteId);
    return;
  }
  if (k === "m") {
    const muted = !audio.muted;
    audio.setMuted(muted);
    if (!muted && state.mode === "playing") audio.startEngine();
    if (hud.elBtnMute) {
      hud.elBtnMute.textContent = muted ? "MUTE" : "SFX ON";
      hud.elBtnMute.classList.toggle("muted", muted);
    }
    return;
  }
  if (state.mode !== "playing") return;

  if (k === "a" || k === "arrowleft") {
    e.preventDefault();
    if (!e.repeat) steerLane(-1);
  } else if (k === "d" || k === "arrowright") {
    e.preventDefault();
    if (!e.repeat) steerLane(1);
  } else if (k === " " || e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) fireAirhorn();
  } else if (k === "s" || k === "arrowdown") {
    e.preventDefault();
    state.keyBrake = true;
  }
});

window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "s" || k === "arrowdown") {
    state.keyBrake = false;
  }
});

// === CANVAS TAP LEFT/RIGHT & SWIPE GESTURES FOR MOBILE ===
let pointerStartX = null;
let pointerStartY = null;

canvas.addEventListener("pointerdown", (e) => {
  if (state.mode !== "playing") return;
  pointerStartX = e.clientX;
  pointerStartY = e.clientY;
});

canvas.addEventListener("pointerup", (e) => {
  if (state.mode !== "playing" || pointerStartX === null) return;
  const dx = e.clientX - pointerStartX;
  const dy = e.clientY - pointerStartY;
  pointerStartX = null;
  pointerStartY = null;

  // Swipe left/right
  if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) {
    steerLane(dx < 0 ? -1 : 1);
    return;
  }
  // Quick tap left/right half of road canvas
  const rect = canvas.getBoundingClientRect();
  const relX = (e.clientX - rect.left) / rect.width;
  if (relX < 0.45) steerLane(-1);
  else if (relX > 0.55) steerLane(1);
});

// === FIXED-TIMESTEP SIMULATION UPDATE ===
function stepSimulation(dt) {
  state.timeSec += dt;

  // Idle atmospheric night Jakarta preview behind menu/gameover
  if (state.mode !== "playing") {
    state.distanceMeters += 7.5 * dt;
    state.speedKmh = 28;
    state.steerAngle = Math.sin(state.timeSec * 0.9) * 0.08;
    return;
  }

  state.braking = state.keyBrake || state.touchBrake;
  state.inBusway = state.playerLane === 0;

  // Timers
  if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  if (state.hornCooldown > 0) state.hornCooldown = Math.max(0, state.hornCooldown - dt);
  if (state.hornVisualTimer > 0) state.hornVisualTimer = Math.max(0, state.hornVisualTimer - dt);
  if (state.detourWarningTimer > 0) state.detourWarningTimer = Math.max(0, state.detourWarningTimer - dt);
  if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  if (state.flashTimer > 0) state.flashTimer = Math.max(0, state.flashTimer - dt);

  // Smooth lateral bus movement with subtle rain inertia
  const targetX = LANE_CENTERS[state.playerLane];
  const laneLerp = state.rainIntensity > 0.35 ? 6.2 : 9.4;
  const prevX = state.playerX;
  state.playerX += (targetX - state.playerX) * Math.min(1, dt * laneLerp);
  const lateralVel = (state.playerX - prevX) / dt;
  const targetSteer = Math.max(-0.78, Math.min(0.78, lateralVel * 0.24));
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, dt * 12);

  // Speed physics: Lane 0 gives Busway Speed Bonus, Brake slows rapidly for Halte Pick-Up
  const targetSpeed = state.braking
    ? 18
    : Math.min(
        state.route.maxKmh,
        state.route.baseCruiseKmh + (state.inBusway ? state.route.buswayBonusKmh : 0)
      );
  const accelRate = state.braking ? 68 : 26;
  if (state.speedKmh < targetSpeed) {
    state.speedKmh = Math.min(targetSpeed, state.speedKmh + accelRate * dt);
  } else {
    state.speedKmh = Math.max(targetSpeed, state.speedKmh - accelRate * dt);
  }

  // Slight vibration when hard air-braking from high speed
  if (state.braking && state.speedKmh > 42 && state.shakeTimer <= 0) {
    state.shakeTimer = 0.08;
    state.shakeIntensity = 1.2;
  }

  audio.setBraking(state.braking && state.speedKmh > 20);
  audio.updateEngine(state.speedKmh);

  // Advance distance & score (x1.5 Busway Steril Multiplier!)
  const metersStep = (state.speedKmh / 3.6) * dt;
  state.distanceMeters += metersStep;
  const buswayMult = state.inBusway ? 1.5 : 1.0;
  state.score += metersStep * 0.85 * buswayMult;

  // Headway countdown
  state.headwaySec -= dt;
  if (state.headwaySec <= 0) {
    state.headwaySec = 0;
    endShift("timeout", "Target headway antar-halte terlewat di jalur malam Jakarta.");
    return;
  }

  // Update traffic, checkpoints, detour gates & rain
  traffic.update(dt, state, {
    onToast: (msg, variant, dur) => hud.showToast(msg, variant, dur),
    onDetourWarning: (msg) => {
      audio.playAlertPing(false);
      hud.showToast(msg, "danger", 4.5);
    },
    onHalteServed: (halteName) => {
      const bonus = 250 * state.combo;
      state.score += bonus;
      state.combo = Math.min(8, state.combo + 1);
      state.headwaySec = Math.min(60, state.headwaySec + 12);
      state.health = Math.min(state.maxHealth, state.health + 0.4);
      state.haltesServed++;
      state.flashTimer = 0.28;
      state.flashColor = "rgba(74, 222, 128, 0.24)";
      audio.playHalteChime();
      hud.showToast(
        `HALTE ${halteName.toUpperCase()} OK! +12s · +${bonus} PTS`,
        "success",
        2.5
      );
    },
    onHalteMissed: (halteName) => {
      state.combo = 1;
      hud.showToast(`Halte ${halteName} terlewat! Combo reset`, "warning", 2.2);
    },
    onDetourCleared: () => {
      state.score += 300;
      state.flashTimer = 0.24;
      state.flashColor = "rgba(56, 189, 248, 0.22)";
      audio.playAlertPing(true);
      hud.showToast("DETOUR BERHASIL! +300 POIN BONUS", "success", 2.4);
    },
    onCrash: (obs) => {
      state.health = Math.max(0, state.health - 1);
      state.combo = 1;
      state.speedKmh = Math.max(22, state.speedKmh * 0.45);
      state.invulnTimer = 1.15;
      state.shakeTimer = 0.35;
      state.shakeIntensity = 5.5;
      state.flashTimer = 0.32;
      state.flashColor = "rgba(239, 68, 68, 0.42)";
      audio.playCrashThud();
      hud.showToast(`TABRAKAN: ${obs.label.toUpperCase()}! (-1 HP)`, "danger", 2.0);

      if (state.health <= 0) {
        endShift("crash", `Armada mengalami kerusakan setelah menabrak ${obs.label}.`);
      }
    },
  });

  const nextHalte = traffic.getNextHalteInfo(state.distanceMeters);
  state.nextHalteDist = nextHalte.distMeters;
  hud.updateHud(dt, state, nextHalte);
}

// === RENDER PIPELINE (480 x 270 CRISP PIXEL ART) ===
function renderFrame() {
  ctx.imageSmoothingEnabled = false;
  ctx.save();

  // Camera Screen Shake on impact or hard air-brake
  if (state.shakeTimer > 0) {
    const sx = Math.round((Math.random() - 0.5) * 2 * state.shakeIntensity);
    const sy = Math.round((Math.random() - 0.5) * 2 * state.shakeIntensity);
    ctx.translate(sx, sy);
  }

  // 1. Jakarta Night Sky & Parallax Sudirman/Monas Skyline
  drawNightSkyAndSkyline(ctx, state);

  // 2. Pseudo-3D 4-Lane Road, MCB Busway Separator & Bus Headlight Cones
  drawPseudo3DRoad(ctx, state);

  // 3. Roadside PJU Streetlamps with Warm Radial Glow
  drawStreetLamps(ctx, state);

  // 4. Z-Sorted World Objects (Far -> Near: Obstacles, Halte Checkpoints & Detour Gates)
  const renderables = [];
  for (const h of traffic.haltes) renderables.push({ kind: "halte", z: h.z, ref: h });
  for (const g of traffic.detourGates) renderables.push({ kind: "detour", z: g.z, ref: g });
  for (const o of traffic.obstacles) renderables.push({ kind: "obs", z: o.z, ref: o });
  renderables.sort((a, b) => b.z - a.z);

  for (const item of renderables) {
    if (item.kind === "halte") {
      drawHalteCheckpointSprite(ctx, item.ref, state.playerX, state.timeSec);
    } else if (item.kind === "detour") {
      drawDetourGateSprite(ctx, item.ref, state.playerX, state.timeSec);
    } else {
      const obs = item.ref;
      if (obs.type === "moto") drawMotoSprite(ctx, obs, state.playerX, state.timeSec);
      else if (obs.type === "car") drawCarSprite(ctx, obs, state.playerX);
      else if (obs.type === "angkot") drawAngkotSprite(ctx, obs, state.playerX, state.timeSec);
      else if (obs.type === "stalled_bus") drawStalledBusSprite(ctx, obs, state.playerX, state.timeSec);
      else if (obs.type === "roadwork") drawRoadworkSprite(ctx, obs, state.playerX, state.timeSec);
    }
  }

  // 5. Airhorn Soundwave Rings in front of windshield
  drawHornShockwave(ctx, state.hornVisualTimer);

  // 6. Jakarta Rain Streaks & Dual Animated Windshield Wipers
  drawRainAndWipers(ctx, state);

  // 7. POV TransJakarta Driver Cockpit (Steering Wheel, LED Dashboard, Mirror & Mini HP TJ PULSE)
  drawCockpit(ctx, state);

  ctx.restore();
}

// === FIXED-TIMESTEP 60FPS MAIN LOOP ===
let lastTs = performance.now();
let accumulator = 0;

function gameLoop(now) {
  const frameDt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  accumulator += frameDt;

  while (accumulator >= FIXED_DT) {
    stepSimulation(FIXED_DT);
    accumulator -= FIXED_DT;
  }

  renderFrame();
  window.requestAnimationFrame(gameLoop);
}

hud.setMode("menu");
window.requestAnimationFrame(gameLoop);
