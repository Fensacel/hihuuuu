/**
 * TJ WEAVE 3D — Main Three.js Portrait-First Arcade Controller
 * Portrait-Adaptive 3D Camera Rig (shows all 5 lanes cleanly on 9:16 portrait phones!),
 * Drag/Swipe + Tap + Keyboard controls, Near-Miss Combo, Boost Mode & Clean Pause/Resume.
 */

import * as THREE from "three";
import {
  BOOST_MIN_ACTIVATION,
  BUSWAY_LANE,
  COMBO_WINDOW_SEC,
  FINISH_DISTANCE_M,
  GAME_MODES,
  LANE_WIDTH,
  getZoneAtDistance,
  saveRunProgress,
} from "./gameConfig.js";
import {
  createPlayerBusMesh,
  preloadOptionalGlbModels,
} from "./assetFactory.js";
import { WorldBuilder } from "./worldBuilder.js";
import { TrafficManager } from "./trafficManager.js";
import { WeaveAudioEngine } from "./audioEngine.js";
import { WeaveGameHud } from "./gameHud.js";

const MAX_X = 2 * LANE_WIDTH;

export class TjWeaveGame {
  constructor({ mountEl, hudRootEl, popupsEl, speedLinesEl, onExitToMap }) {
    this.mountEl = mountEl;
    this.hudRootEl = hudRootEl;
    this.popupsEl = popupsEl;
    this.speedLinesEl = speedLinesEl;
    this.onExitToMap = onExitToMap;

    this.mounted = false;
    this.running = false;
    this.rafId = null;
    this.lastTs = 0;

    this.screen = "title"; // "title" | "playing" | "paused" | "finish" | "gameover"
    this.modeCfg = GAME_MODES.santai;
    this.liveryId = "classic";

    this.state = this._createFreshState();
    this.keys = new Set();
    this.dragActive = false;
    this.dragStartX = 0;
    this.dragOriginBusX = 0;

    this.audio = new WeaveAudioEngine();
    this.hud = new WeaveGameHud(hudRootEl, popupsEl, {
      onExitToMap: () => this.exitToMap(),
      onStartRun: (modeId, liveryId) => this.startRun(modeId, liveryId),
      onPreviewLivery: (liveryId) => this.swapPlayerLivery(liveryId),
      onTogglePause: () => this.togglePause(),
      onToggleMute: () => {
        const next = !this.audio.muted;
        this.audio.setMuted(next);
        if (!next && this.screen === "playing") this.audio.startEngine();
        return next;
      },
      onNudgeLane: (dir) => this.nudgeLane(dir),
      onTriggerBoost: () => this.activateBoost(),
      onContinueEndless: () => {
        this.state.endless = true;
        this.screen = "playing";
        this.hud.setScreen("playing");
      },
      onFinishAndSave: () => this._endRun(),
    });
  }

  _createFreshState() {
    return {
      x: 0,
      targetX: 0,
      speed: 32,
      distanceM: 0,
      score: 0,
      multiplier: 1,
      comboTimer: 0,
      boostEnergy: 30,
      boosting: false,
      lives: 5,
      nearMissCount: 0,
      recoveryTimer: 0,
      shakeTimer: 0,
      endless: false,
      finishPrompted: false,
      inBusway: false,
    };
  }

  async start() {
    if (!this.mounted) {
      this._initThree();
      this._bindInputs();
      this.mounted = true;
      preloadOptionalGlbModels();
    }
    this.running = true;
    this.screen = "title";
    this.hud.setScreen("title");
    this._onResize();
    this._startLoop();
  }

  pause() {
    this.running = false;
    this.audio.stopEngine();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  exitToMap() {
    this.pause();
    this.onExitToMap?.();
  }

  _initThree() {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.0085);

    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.1, 240);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.mountEl.innerHTML = "";
    this.mountEl.appendChild(this.renderer.domElement);

    // Bright miniature die-cast lighting rig
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 0.95);
    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
    dirLight.position.set(14, 24, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 90;
    dirLight.shadow.camera.left = -22;
    dirLight.shadow.camera.right = 22;
    dirLight.shadow.camera.top = 28;
    dirLight.shadow.camera.bottom = -16;
    this.scene.add(hemiLight, dirLight);

    this.lights = { hemiLight, dirLight };
    this.world = new WorldBuilder(this.scene, this.lights);
    this.traffic = new TrafficManager(this.scene);

    this.liveryId = this.hud.selectedLivery;
    this.playerMesh = createPlayerBusMesh(this.liveryId);
    this.scene.add(this.playerMesh);

    this._onResize = this._onResize.bind(this);
    window.addEventListener("resize", this._onResize);
    this._updateCameraRig(0);
  }

  swapPlayerLivery(liveryId) {
    this.liveryId = liveryId;
    if (!this.scene) return;
    if (this.playerMesh) this.scene.remove(this.playerMesh);
    this.playerMesh = createPlayerBusMesh(liveryId);
    this.playerMesh.position.set(this.state.x, 0, 0);
    this.scene.add(this.playerMesh);
  }

  _onResize() {
    if (!this.renderer || !this.camera || !this.mountEl) return;
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.renderer.setSize(w, h);
    this._updateCameraRig(0);
  }

  /**
   * Portrait-Adaptive 3D Camera Rig:
   * On portrait mobile (aspect < 1), dynamically widens FOV & pulls camera higher/back
   * so ALL 5 lanes + left/right sidewalks are 100% visible without clipping!
   */
  _updateCameraRig(dt) {
    if (!this.camera) return;
    const aspect = this.camera.aspect || 1;
    const isPortrait = aspect < 1;

    const baseFov = isPortrait
      ? Math.min(82, 54 / Math.max(aspect, 0.56))
      : 54;
    const targetFov = baseFov + (this.state.boosting ? 8 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * (dt > 0 ? Math.min(1, dt * 8) : 1);
    this.camera.updateProjectionMatrix();

    const shakeX =
      this.state.shakeTimer > 0 ? (Math.random() - 0.5) * 0.55 : 0;
    const shakeY =
      this.state.shakeTimer > 0 ? (Math.random() - 0.5) * 0.4 : 0;

    if (isPortrait) {
      this.camera.position.set(
        this.state.x * 0.25 + shakeX,
        8.4 + shakeY,
        16.4
      );
      this.camera.lookAt(this.state.x * 0.35, 0.8, -14);
    } else {
      this.camera.position.set(
        this.state.x * 0.42 + shakeX,
        5.1 + shakeY,
        9.4
      );
      this.camera.lookAt(this.state.x * 0.42, 1.1, -12);
    }
  }

  _bindInputs() {
    window.addEventListener("keydown", (e) => {
      if (!this.running) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (this.screen === "playing") {
        if (k === " " || e.code === "Space") {
          e.preventDefault();
          this.activateBoost();
        } else if (k === "h") {
          this.audio.playAirhorn();
        } else if (k === "escape") {
          this.togglePause();
        }
      } else if (this.screen === "paused" && k === "escape") {
        this.togglePause();
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    // Full lower-canvas finger drag / swipe steering (Portrait-First Thumb Ergonomics!)
    this.mountEl.addEventListener("pointerdown", (e) => {
      if (!this.running || this.screen !== "playing") return;
      this.dragActive = true;
      this.dragStartX = e.clientX;
      this.dragOriginBusX = this.state.targetX;
      this.mountEl.setPointerCapture?.(e.pointerId);
    });

    this.mountEl.addEventListener("pointermove", (e) => {
      if (!this.dragActive || this.screen !== "playing") return;
      const w = this.mountEl.clientWidth || 390;
      const dxNorm = (e.clientX - this.dragStartX) / Math.max(220, w * 0.72);
      const nextX = this.dragOriginBusX + dxNorm * (MAX_X * 2);
      this.state.targetX = Math.max(-MAX_X, Math.min(MAX_X, nextX));
    });

    const endDrag = () => {
      this.dragActive = false;
    };
    this.mountEl.addEventListener("pointerup", endDrag);
    this.mountEl.addEventListener("pointercancel", endDrag);
  }

  nudgeLane(dir) {
    if (this.screen !== "playing") return;
    const curLane = Math.round(this.state.targetX / LANE_WIDTH);
    const nextLane = Math.max(-2, Math.min(2, curLane + dir));
    this.state.targetX = nextLane * LANE_WIDTH;
  }

  activateBoost() {
    if (this.screen !== "playing" || this.state.boosting) return;
    if (this.state.boostEnergy < BOOST_MIN_ACTIVATION) return;
    this.state.boosting = true;
    this.audio.playBoostSurge();
    this.hud.spawnPopup("⚡ 2X BOOST SURGE!", "bg-orange-500 text-white");
  }

  togglePause() {
    if (this.screen === "playing") {
      this.screen = "paused";
      this.audio.stopEngine();
      this.hud.setScreen("paused");
    } else if (this.screen === "paused") {
      this.screen = "playing";
      this.audio.startEngine();
      this.hud.setScreen("playing");
    }
  }

  startRun(modeId, liveryId) {
    this.modeCfg = GAME_MODES[modeId] || GAME_MODES.santai;
    this.swapPlayerLivery(liveryId);
    this.state = this._createFreshState();
    this.state.lives = this.modeCfg.lives;
    this.state.speed = this.modeCfg.baseSpeed;
    this.world.reset();
    this.traffic.reset();
    this.screen = "playing";
    this.hud.setScreen("playing");
    this.audio.ensureContext();
    this.audio.startEngine();
  }

  _endRun() {
    this.screen = "gameover";
    this.audio.stopEngine();
    if (this.speedLinesEl) this.speedLinesEl.style.opacity = "0";
    const saved = saveRunProgress(this.state.score, this.liveryId);
    this.hud.showGameOver({
      score: this.state.score,
      distanceM: this.state.distanceM,
      nearMissCount: this.state.nearMissCount,
      bestScore: saved.bestScore,
      totalScore: saved.totalScore,
    });
  }

  _startLoop() {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();

    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min((now - this.lastTs) / 1000, 0.05);
      this.lastTs = now;

      this._step(dt);
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _step(dt) {
    // Gentle scenic highway cruise while on Title Screen
    if (this.screen === "title") {
      this.state.distanceM += 12 * dt;
      this.world.update(dt, 18, this.state.distanceM);
      if (this.playerMesh) {
        this.playerMesh.position.set(Math.sin(performance.now() * 0.001) * 0.6, 0, 0);
        this.playerMesh.rotation.z = 0;
      }
      this._updateCameraRig(dt);
      return;
    }

    if (this.screen !== "playing") return;

    const s = this.state;

    // Keyboard lateral steering (Desktop)
    const steerSpeed = 12.5;
    if (this.keys.has("a") || this.keys.has("arrowleft")) {
      s.targetX = Math.max(-MAX_X, s.targetX - steerSpeed * dt);
    }
    if (this.keys.has("d") || this.keys.has("arrowright")) {
      s.targetX = Math.min(MAX_X, s.targetX + steerSpeed * dt);
    }

    // Smooth bus X motion + slight die-cast body roll when weaving
    const prevX = s.x;
    s.x += (s.targetX - s.x) * Math.min(1, dt * 13);
    const vx = (s.x - prevX) / Math.max(0.001, dt);

    // Speed progression + W/S fine speed control + Boost Mode
    let targetSpeed = Math.min(
      this.modeCfg.maxSpeed,
      this.modeCfg.baseSpeed + (s.distanceM / 5000) * 18
    );
    if (this.keys.has("w") || this.keys.has("arrowup")) targetSpeed += 6;
    if (this.keys.has("s") || this.keys.has("arrowdown")) targetSpeed -= 10;

    if (s.boosting) {
      targetSpeed += this.modeCfg.boostSpeedAdd;
      s.boostEnergy = Math.max(0, s.boostEnergy - 24 * dt);
      if (s.boostEnergy <= 0) s.boosting = false;
    } else {
      s.boostEnergy = Math.min(100, s.boostEnergy + 3.2 * dt);
    }

    s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 4.5);
    s.distanceM += s.speed * dt;

    // Lane -2 Busway Steril bonus (x1.2)
    s.inBusway = Math.round(s.x / LANE_WIDTH) === BUSWAY_LANE;

    // Timers
    if (s.comboTimer > 0) {
      s.comboTimer -= dt;
      if (s.comboTimer <= 0) s.multiplier = 1;
    }
    if (s.recoveryTimer > 0) s.recoveryTimer = Math.max(0, s.recoveryTimer - dt);
    if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);

    // Continuous distance score
    const boostMult = s.boosting ? 2 : 1;
    const buswayMult = s.inBusway ? 1.2 : 1;
    s.score += s.speed * dt * 1.6 * s.multiplier * boostMult * buswayMult;

    // Update player die-cast mesh + recovery blink
    if (this.playerMesh) {
      this.playerMesh.position.set(s.x, 0, 0);
      this.playerMesh.rotation.z = THREE.MathUtils.clamp(-vx * 0.014, -0.14, 0.14);
      this.playerMesh.visible =
        s.recoveryTimer <= 0 || Math.floor(performance.now() / 80) % 2 === 0;
    }

    // Speed lines visual during Boost
    if (this.speedLinesEl) {
      this.speedLinesEl.style.opacity = s.boosting ? "1" : "0";
    }

    this.world.update(dt, s.speed, s.distanceM);

    this.traffic.update(dt, s, this.modeCfg, {
      onNearMiss: (superClose) => {
        s.nearMissCount++;
        s.comboTimer = COMBO_WINDOW_SEC;
        s.multiplier = Math.min(10, s.multiplier + 1);
        const pts = (superClose ? 300 : 150) * s.multiplier * (s.boosting ? 2 : 1);
        s.score += pts;
        s.boostEnergy = Math.min(100, s.boostEnergy + (superClose ? 16 : 10));
        this.audio.playNearMiss(superClose);
        this.hud.spawnPopup(
          superClose ? `SUPER CLOSE! +${pts}` : `NEAR MISS! +${pts}`,
          superClose ? "bg-orange-500 text-white" : "bg-amber-400 text-zinc-950"
        );
      },
      onComebackBoost: () => {
        s.boostEnergy = Math.min(100, s.boostEnergy + 15);
        this.audio.playNearMiss(true);
        this.hud.spawnPopup("COMEBACK BOOST +15%!", "bg-sky-400 text-zinc-950");
      },
      onCrash: () => {
        s.lives--;
        s.boosting = false;
        s.multiplier = 1;
        s.comboTimer = 0;
        s.recoveryTimer = 1.6;
        s.shakeTimer = 0.35;
        s.speed = Math.max(16, s.speed * 0.5);
        this.audio.playCrash();
        this.hud.spawnPopup("TABRAKAN! -1 NYAWA", "bg-red-600 text-white");
        if (s.lives <= 0) {
          this._endRun();
        }
      },
    });

    // Finish Gate ("Gerbang Halte Kota" at 5.000m)
    if (!s.endless && !s.finishPrompted && s.distanceM >= FINISH_DISTANCE_M) {
      s.finishPrompted = true;
      s.score += 1500;
      this.screen = "finish";
      this.audio.stopEngine();
      this.hud.setScreen("finish");
      return;
    }

    this.audio.updateEngine((s.speed - 20) / 60, s.boosting);
    this._updateCameraRig(dt);

    const zone = getZoneAtDistance(s.distanceM);
    this.hud.updatePlayHud({
      score: s.score,
      multiplier: s.multiplier,
      boosting: s.boosting,
      boostEnergy: s.boostEnergy,
      distanceM: s.distanceM,
      zoneName: zone.name,
      inBusway: s.inBusway,
      lives: s.lives,
      endless: s.endless,
    });
  }
}
