/**
 * TJ WEAVE 3D — Career Controller (Levels, Multi-Map Themes, Coin Rewards & 6 Vehicles)
 */

import * as THREE from "three";
import {
  BOOST_MIN_ACTIVATION,
  BUSWAY_LANE,
  COMBO_WINDOW_SEC,
  GAME_MODES,
  LANE_WIDTH,
  MAX_LEVEL_PER_MAP,
  buildStageConfig,
  getVehicleConfig,
  loadCareerState,
  saveCareerState,
  type MapThemeId,
  type StageConfig,
  type VehicleConfig,
  type VehicleId,
  type WeaveCareerState,
  type WeaveModeConfig,
  type WeaveModeId,
} from "./gameConfig";
import { createPlayerVehicleMesh, preloadOptionalGlbModels } from "./assetFactory";
import { WorldBuilder } from "./worldBuilder";
import { TrafficManager } from "./trafficManager";
import { WeaveAudioEngine } from "./audioEngine";

const MAX_X = 2 * LANE_WIDTH;

export type WeaveScreen = "title" | "playing" | "paused" | "level_clear" | "gameover";

export interface WeaveHudSnapshot {
  score: number;
  runCoins: number;
  multiplier: number;
  boosting: boolean;
  boostEnergy: number;
  distanceM: number;
  targetDistanceM: number;
  mapId: MapThemeId;
  mapShortName: string;
  levelNumber: number;
  difficultyLabel: string;
  themeBadge: string;
  inBusway: boolean;
  buswayViolation: boolean;
  lives: number;
  isEndless: boolean;
}

export interface RunResultSummary {
  cleared: boolean;
  mapId: MapThemeId;
  mapTitle: string;
  levelNumber: number;
  difficultyLabel: string;
  score: number;
  distanceM: number;
  nearMissCount: number;
  baseRewardCoins: number;
  firstClearBonusCoins: number;
  nearMissCoins: number;
  totalEarnedCoins: number;
  newBalanceCoins: number;
  unlockedNextLevel: number | null;
  bestScore: number;
  career: WeaveCareerState;
}

interface WeaveCallbacks {
  onScreenChange: (screen: WeaveScreen) => void;
  onHudUpdate: (snap: WeaveHudSnapshot) => void;
  onPopup: (text: string, colorClass: string) => void;
  onBoostVisual: (boosting: boolean) => void;
  onRunEnded: (summary: RunResultSummary) => void;
  onAudioReady?: (playing: boolean) => void;
}

export class TjWeaveController {
  private mountEl: HTMLElement;
  private callbacks: WeaveCallbacks;

  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private world!: WorldBuilder;
  private traffic!: TrafficManager;
  private playerMesh: THREE.Group | null = null;
  private audio = new WeaveAudioEngine();

  private rafId: number | null = null;
  private lastTs = 0;
  private lastHudSyncTs = 0;
  private screen: WeaveScreen = "title";
  private modeCfg: WeaveModeConfig = GAME_MODES.santai;
  private vehicleCfg: VehicleConfig = getVehicleConfig("mikrotrans");
  private stageCfg: StageConfig = buildStageConfig("pasar_minggu", 1);
  private keys = new Set<string>();
  private dragActive = false;
  private dragStartX = 0;
  private dragOriginBusX = 0;

  private state = this._freshState();

  constructor(
    mountEl: HTMLElement,
    initialVehicle: VehicleId,
    initialMapId: MapThemeId,
    initialLevel: number,
    callbacks: WeaveCallbacks
  ) {
    this.mountEl = mountEl;
    this.vehicleCfg = getVehicleConfig(initialVehicle);
    this.stageCfg = buildStageConfig(initialMapId, initialLevel);
    this.callbacks = callbacks;

    this._initThree();
    this._bindEvents();
    preloadOptionalGlbModels();
    this._startLoop();
    this._tryStartLobbyBgm();
  }

  private _onFirstGesture = () => {
    if (this.audio.muted) return;
    const ctx = this.audio.ensureContext();
    if (!ctx) return;
    const targetTrack = this.screen === "playing" ? "drive" : "lobby";
    this.audio.startBgm(targetTrack);
    if (ctx.state === "running") {
      this.callbacks.onAudioReady?.(true);
      this._removeGestureListeners();
    } else {
      ctx
        .resume()
        .then(() => {
          this.audio.startBgm(this.screen === "playing" ? "drive" : "lobby");
          this.callbacks.onAudioReady?.(true);
          this._removeGestureListeners();
        })
        .catch(() => {});
    }
  };

  private _removeGestureListeners() {
    window.removeEventListener("pointerdown", this._onFirstGesture, true);
    window.removeEventListener("keydown", this._onFirstGesture, true);
  }

  private _tryStartLobbyBgm() {
    const ctx = this.audio.ensureContext();
    this.audio.startBgm("lobby");
    if (ctx && ctx.state === "running") {
      this.callbacks.onAudioReady?.(true);
    } else {
      this.callbacks.onAudioReady?.(false);
      window.addEventListener("pointerdown", this._onFirstGesture, true);
      window.addEventListener("keydown", this._onFirstGesture, true);
    }
  }

  private _freshState() {
    return {
      x: 0,
      targetX: 0,
      speed: 28,
      distanceM: 0,
      score: 0,
      nearMissCoins: 0,
      multiplier: 1,
      comboTimer: 0,
      boostEnergy: 30,
      boosting: false,
      lives: 4,
      nearMissCount: 0,
      recoveryTimer: 0,
      shakeTimer: 0,
      inBusway: false,
      wasBuswayViolation: false,
      buswayWarnCooldown: 0,
    };
  }

  private _initThree() {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.stageCfg.skyHex);
    this.scene.fog = new THREE.FogExp2(this.stageCfg.fogHex, this.stageCfg.fogDensity);

    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.1, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.mountEl.innerHTML = "";
    this.mountEl.appendChild(this.renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(
      this.stageCfg.hemiSky,
      this.stageCfg.hemiGround,
      0.95
    );
    const dirLight = new THREE.DirectionalLight(
      this.stageCfg.sunColor,
      this.stageCfg.sunIntensity
    );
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

    this.world = new WorldBuilder(this.scene, { hemiLight, dirLight });
    this.world.applyMapTheme(this.stageCfg, true);
    this.traffic = new TrafficManager(this.scene);

    this.playerMesh = createPlayerVehicleMesh(this.vehicleCfg.id);
    this.scene.add(this.playerMesh);
    this._updateCameraRig(0);
  }

  private _onResize = () => {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.renderer.setSize(w, h);
    this._updateCameraRig(0);
  };

  private _onKeyDown = (e: KeyboardEvent) => {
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
  };

  private _onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private _onPointerDown = (e: PointerEvent) => {
    if (this.screen !== "playing") return;
    this.dragActive = true;
    this.dragStartX = e.clientX;
    this.dragOriginBusX = this.state.targetX;
    this.mountEl.setPointerCapture?.(e.pointerId);
  };

  private _onPointerMove = (e: PointerEvent) => {
    if (!this.dragActive || this.screen !== "playing") return;
    const w = this.mountEl.clientWidth || 390;
    const dxNorm = (e.clientX - this.dragStartX) / Math.max(220, w * 0.72);
    const nextX = this.dragOriginBusX + dxNorm * (MAX_X * 2);
    this.state.targetX = Math.max(-MAX_X, Math.min(MAX_X, nextX));
  };

  private _onPointerUp = () => {
    this.dragActive = false;
  };

  private _bindEvents() {
    window.addEventListener("resize", this._onResize);
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    this.mountEl.addEventListener("pointerdown", this._onPointerDown);
    this.mountEl.addEventListener("pointermove", this._onPointerMove);
    this.mountEl.addEventListener("pointerup", this._onPointerUp);
    this.mountEl.addEventListener("pointercancel", this._onPointerUp);
  }

  private _updateCameraRig(dt: number) {
    const aspect = this.camera.aspect || 1;
    const isPortrait = aspect < 1;

    const baseFov = isPortrait ? Math.min(82, 54 / Math.max(aspect, 0.56)) : 54;
    const targetFov = baseFov + (this.state.boosting ? 8 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * (dt > 0 ? Math.min(1, dt * 8) : 1);
    this.camera.updateProjectionMatrix();

    const shakeX = this.state.shakeTimer > 0 ? (Math.random() - 0.5) * 0.55 : 0;
    const shakeY = this.state.shakeTimer > 0 ? (Math.random() - 0.5) * 0.4 : 0;

    if (isPortrait) {
      this.camera.position.set(this.state.x * 0.25 + shakeX, 8.2 + shakeY, 16.8);
      this.camera.lookAt(this.state.x * 0.35, 1.1, -14);
    } else {
      this.camera.position.set(this.state.x * 0.42 + shakeX, 4.5 + shakeY, 11.4);
      this.camera.lookAt(this.state.x * 0.42, 1.35, -14);
    }
  }

  previewVehicle(vehicleId: VehicleId) {
    this.vehicleCfg = getVehicleConfig(vehicleId);
    if (this.playerMesh) this.scene.remove(this.playerMesh);
    this.playerMesh = createPlayerVehicleMesh(vehicleId);
    this.playerMesh.position.set(this.state.x, 0, 0);
    this.scene.add(this.playerMesh);
  }

  previewStage(mapId: MapThemeId, levelNumber: number) {
    this.stageCfg = buildStageConfig(mapId, levelNumber);
    this.world.applyMapTheme(this.stageCfg, false);
  }

  returnToMenu() {
    this.screen = "title";
    this.audio.stopEngine();
    this.audio.startBgm("lobby");
    this.callbacks.onBoostVisual(false);
    this.traffic.reset();
    this.callbacks.onScreenChange("title");
  }

  startStageRun(
    mapId: MapThemeId,
    levelNumber: number,
    modeId: WeaveModeId,
    vehicleId: VehicleId
  ) {
    this.stageCfg = buildStageConfig(mapId, levelNumber);
    this.modeCfg = GAME_MODES[modeId];
    this.previewVehicle(vehicleId);

    this.state = this._freshState();
    this.state.lives = this.vehicleCfg.baseLives + this.modeCfg.livesBonus;
    this.state.speed =
      (this.stageCfg.baseSpeed + this.vehicleCfg.speedBonus) * this.modeCfg.speedMult;

    this.world.reset(this.stageCfg);
    this.traffic.reset();

    this.screen = "playing";
    this.callbacks.onScreenChange("playing");
    this.callbacks.onBoostVisual(false);
    this.audio.ensureContext();
    this.audio.startBgm("drive");
    this.audio.startEngine();
    this.audio.playAirhorn();
    this.callbacks.onAudioReady?.(!this.audio.muted);
    this._emitHud();
  }

  nudgeLane(dir: -1 | 1) {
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
    this.callbacks.onBoostVisual(true);
    this.callbacks.onPopup("⚡ 2X BOOST SURGE!", "bg-orange-500 text-white");
  }

  togglePause() {
    if (this.screen === "playing") {
      this.screen = "paused";
      this.audio.stopEngine();
      this.audio.stopBgm();
      this.callbacks.onScreenChange("paused");
    } else if (this.screen === "paused") {
      this.screen = "playing";
      this.audio.startBgm("drive");
      this.audio.startEngine();
      this.callbacks.onScreenChange("playing");
    }
  }

  toggleMute(): boolean {
    const next = !this.audio.muted;
    this.audio.setMuted(next);
    if (!next) {
      this.audio.ensureContext();
      this.audio.startBgm(this.screen === "playing" ? "drive" : "lobby");
      if (this.screen === "playing") this.audio.startEngine();
      this.callbacks.onAudioReady?.(true);
    } else {
      this.callbacks.onAudioReady?.(false);
    }
    return next;
  }

  playUiClick() {
    this.audio.playUiClick();
  }

  playVehicleEquip() {
    this.audio.playVehicleEquip();
  }

  playCoinPurchase() {
    this.audio.playCoinPurchase();
  }

  playError() {
    this.audio.playError();
  }

  playAirhorn() {
    this.audio.playAirhorn();
  }

  private _finishRun(cleared: boolean) {
    this.screen = cleared ? "level_clear" : "gameover";
    this.audio.stopEngine();
    this.audio.startBgm("lobby");
    if (cleared) {
      this.audio.playLevelClear();
    }
    this.callbacks.onBoostVisual(false);

    const career = loadCareerState();
    const mapId = this.stageCfg.id;
    const currentMapProg = career.mapProgress[mapId] ?? {
      unlockedLevel: 1,
      clearedLevels: [],
    };
    const alreadyCleared = currentMapProg.clearedLevels.includes(this.stageCfg.levelNumber);

    let baseRewardCoins = 0;
    let firstClearBonusCoins = 0;

    if (cleared && !this.stageCfg.isEndless) {
      baseRewardCoins = Math.round(this.stageCfg.rewardCoins * this.modeCfg.coinMult);
      firstClearBonusCoins = alreadyCleared ? 0 : this.stageCfg.firstClearBonusCoins;
    } else if (this.stageCfg.isEndless) {
      baseRewardCoins = Math.round((this.state.score / 110) * this.modeCfg.coinMult);
    } else {
      // Modest consolation coins based on progress so players still earn a little per run
      const pct = Math.min(
        0.6,
        this.state.distanceM / Math.max(1, this.stageCfg.targetDistanceM)
      );
      baseRewardCoins = Math.max(
        5,
        Math.round(this.stageCfg.rewardCoins * pct * 0.28 * this.modeCfg.coinMult)
      );
    }

    const nearMissCoins = Math.round(this.state.nearMissCoins * this.modeCfg.coinMult);
    const totalEarnedCoins = baseRewardCoins + firstClearBonusCoins + nearMissCoins;

    let unlockedNextLevel: number | null = null;
    let nextUnlockedForMap = currentMapProg.unlockedLevel;
    const nextClearedForMap =
      cleared && !this.stageCfg.isEndless
        ? Array.from(new Set([...currentMapProg.clearedLevels, this.stageCfg.levelNumber]))
        : currentMapProg.clearedLevels;

    if (cleared && !this.stageCfg.isEndless && this.stageCfg.levelNumber < MAX_LEVEL_PER_MAP) {
      const candidate = this.stageCfg.levelNumber + 1;
      if (candidate > currentMapProg.unlockedLevel) {
        nextUnlockedForMap = candidate;
        unlockedNextLevel = candidate;
      }
    }

    const updatedCareer = saveCareerState({
      ...career,
      coins: career.coins + totalEarnedCoins,
      bestScore: Math.max(career.bestScore, Math.floor(this.state.score)),
      selectedMapId: mapId,
      mapProgress: {
        ...career.mapProgress,
        [mapId]: {
          unlockedLevel: nextUnlockedForMap,
          clearedLevels: nextClearedForMap,
        },
      },
    });

    this.callbacks.onScreenChange(this.screen);
    this.callbacks.onRunEnded({
      cleared,
      mapId,
      mapTitle: this.stageCfg.title,
      levelNumber: this.stageCfg.levelNumber,
      difficultyLabel: this.stageCfg.difficultyLabel,
      score: this.state.score,
      distanceM: this.state.distanceM,
      nearMissCount: this.state.nearMissCount,
      baseRewardCoins,
      firstClearBonusCoins,
      nearMissCoins,
      totalEarnedCoins,
      newBalanceCoins: updatedCareer.coins,
      unlockedNextLevel,
      bestScore: updatedCareer.bestScore,
      career: updatedCareer,
    });
  }

  private _emitHud() {
    const s = this.state;
    const liveEstCoins = this.stageCfg.isEndless
      ? Math.round(s.score / 110 + s.nearMissCoins)
      : Math.round(s.nearMissCoins);
    this.callbacks.onHudUpdate({
      score: s.score,
      runCoins: liveEstCoins,
      multiplier: s.multiplier,
      boosting: s.boosting,
      boostEnergy: s.boostEnergy,
      distanceM: s.distanceM,
      targetDistanceM: this.stageCfg.targetDistanceM,
      mapId: this.stageCfg.id,
      mapShortName: this.stageCfg.shortName,
      levelNumber: this.stageCfg.levelNumber,
      difficultyLabel: this.stageCfg.difficultyLabel,
      themeBadge: this.stageCfg.themeBadge,
      inBusway: s.inBusway,
      buswayViolation: s.inBusway && !this.vehicleCfg.isBrt,
      lives: s.lives,
      isEndless: Boolean(this.stageCfg.isEndless),
    });
  }

  private _startLoop() {
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - this.lastTs) / 1000, 0.05);
      this.lastTs = now;
      this._step(dt, now);
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private _step(dt: number, now: number) {
    if (this.screen === "title") {
      this.state.distanceM += 12 * dt;
      this.world.update(dt, 18, this.state.distanceM);
      if (this.playerMesh) {
        this.playerMesh.position.set(Math.sin(now * 0.001) * 0.65, 0, 0);
        this.playerMesh.rotation.z = 0;
      }
      this._updateCameraRig(dt);
      return;
    }

    if (this.screen !== "playing") return;

    const s = this.state;
    const steerSpeed = this.vehicleCfg.id === "mikrotrans" ? 14.5 : 12.5;
    if (this.keys.has("a") || this.keys.has("arrowleft")) {
      s.targetX = Math.max(-MAX_X, s.targetX - steerSpeed * dt);
    }
    if (this.keys.has("d") || this.keys.has("arrowright")) {
      s.targetX = Math.min(MAX_X, s.targetX + steerSpeed * dt);
    }

    const prevX = s.x;
    s.x += (s.targetX - s.x) * Math.min(1, dt * 13);
    const vx = (s.x - prevX) / Math.max(0.001, dt);

    const progressRatio = this.stageCfg.isEndless
      ? Math.min(1, s.distanceM / 6000)
      : Math.min(1, s.distanceM / Math.max(1, this.stageCfg.targetDistanceM));

    let targetSpeed =
      (this.stageCfg.baseSpeed +
        this.vehicleCfg.speedBonus +
        progressRatio * (this.stageCfg.maxSpeed - this.stageCfg.baseSpeed)) *
      this.modeCfg.speedMult;

    if (this.keys.has("w") || this.keys.has("arrowup")) targetSpeed += 6;
    if (this.keys.has("s") || this.keys.has("arrowdown")) targetSpeed -= 10;

    if (s.boosting) {
      targetSpeed += 24;
      s.boostEnergy = Math.max(0, s.boostEnergy - 24 * dt);
      if (s.boostEnergy <= 0) {
        s.boosting = false;
        this.callbacks.onBoostVisual(false);
      }
    } else {
      s.boostEnergy = Math.min(100, s.boostEnergy + 3.2 * this.vehicleCfg.boostChargeMult * dt);
    }

    s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 4.5);
    s.distanceM += s.speed * dt;
    s.inBusway = Math.round(s.x / LANE_WIDTH) === BUSWAY_LANE;

    const buswayViolation = s.inBusway && !this.vehicleCfg.isBrt;
    if (s.buswayWarnCooldown > 0) s.buswayWarnCooldown = Math.max(0, s.buswayWarnCooldown - dt);
    if (buswayViolation && !s.wasBuswayViolation && s.buswayWarnCooldown <= 0) {
      s.buswayWarnCooldown = 2.6;
      this.audio.playError();
      this.callbacks.onPopup("⚠ BUKAN BRT! POIN ×0.55", "bg-red-600 text-white");
    }
    s.wasBuswayViolation = buswayViolation;

    if (s.comboTimer > 0) {
      s.comboTimer -= dt;
      if (s.comboTimer <= 0) s.multiplier = 1;
    }
    if (s.recoveryTimer > 0) s.recoveryTimer = Math.max(0, s.recoveryTimer - dt);
    if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);

    const boostMult = s.boosting ? 2 : 1;
    const buswayMult = !s.inBusway ? 1 : this.vehicleCfg.isBrt ? 1.2 : 0.55;
    s.score +=
      s.speed * dt * 1.6 * this.vehicleCfg.scoreMult * s.multiplier * boostMult * buswayMult;

    if (this.playerMesh) {
      this.playerMesh.position.set(s.x, 0, 0);
      this.playerMesh.rotation.z = THREE.MathUtils.clamp(-vx * 0.014, -0.14, 0.14);
      this.playerMesh.visible =
        s.recoveryTimer <= 0 || Math.floor(now / 80) % 2 === 0;
    }

    this.world.update(dt, s.speed, s.distanceM);

    this.traffic.update(dt, s, this.vehicleCfg, this.stageCfg, this.modeCfg, {
      onNearMiss: (superClose, dodgedSwerve) => {
        s.nearMissCount++;
        s.comboTimer = COMBO_WINDOW_SEC;
        s.multiplier = Math.min(10, s.multiplier + 1);
        const pts = Math.round(
          (superClose ? 300 : 150) *
            this.vehicleCfg.scoreMult *
            s.multiplier *
            (s.boosting ? 2 : 1) *
            buswayMult
        );
        const rawCoin = superClose ? (dodgedSwerve ? 8 : 6) : dodgedSwerve ? 5 : 3;
        const coinBonus = buswayViolation ? Math.max(1, Math.floor(rawCoin * 0.5)) : rawCoin;
        s.score += pts;
        s.nearMissCoins += coinBonus;
        s.boostEnergy = Math.min(
          100,
          s.boostEnergy + (superClose ? 16 : 10) * this.vehicleCfg.boostChargeMult
        );
        this.audio.playNearMiss(superClose || dodgedSwerve);
        const label = dodgedSwerve
          ? `AWAS BELOK! +${pts} · +🪙${coinBonus}`
          : superClose
            ? `SUPER CLOSE! +${pts} · +🪙${coinBonus}`
            : `NEAR MISS! +${pts} · +🪙${coinBonus}`;
        this.callbacks.onPopup(
          label,
          dodgedSwerve
            ? "bg-purple-600 text-white"
            : superClose
              ? "bg-orange-500 text-white"
              : "bg-amber-400 text-zinc-950"
        );
      },
      onComebackBoost: () => {
        s.boostEnergy = Math.min(100, s.boostEnergy + 15);
        s.nearMissCoins += 4;
        this.audio.playNearMiss(true);
        this.callbacks.onPopup("COMEBACK +15% · +🪙4", "bg-sky-400 text-zinc-950");
      },
      onCrash: () => {
        s.lives--;
        s.boosting = false;
        s.multiplier = 1;
        s.comboTimer = 0;
        s.recoveryTimer = 1.6;
        s.shakeTimer = 0.35;
        s.speed = Math.max(16, s.speed * 0.5);
        this.callbacks.onBoostVisual(false);
        this.audio.playCrash();
        this.callbacks.onPopup("TABRAKAN! -1 NYAWA", "bg-red-600 text-white");
        if (s.lives <= 0) {
          this._finishRun(false);
        }
      },
    });

    // Level Clear check at Finish Gate!
    if (!this.stageCfg.isEndless && s.distanceM >= this.stageCfg.targetDistanceM) {
      this._finishRun(true);
      return;
    }

    this.audio.updateEngine((s.speed - 20) / 60, s.boosting);
    this._updateCameraRig(dt);

    if (now - this.lastHudSyncTs >= 50) {
      this.lastHudSyncTs = now;
      this._emitHud();
    }
  }

  destroy() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this._removeGestureListeners();
    this.audio.destroy();
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    this.mountEl.removeEventListener("pointerdown", this._onPointerDown);
    this.mountEl.removeEventListener("pointermove", this._onPointerMove);
    this.mountEl.removeEventListener("pointerup", this._onPointerUp);
    this.mountEl.removeEventListener("pointercancel", this._onPointerUp);
    this.renderer?.dispose();
  }
}
