/**
 * Polished Object-Pooled 3D Jakarta 5-Lane World Builder for TJ WEAVE 3D
 * - True vertical gradient sky textures per Jakarta map (Pagi, Siang, Senja Twilight-Gold, Hujan, Malam Neon)
 * - Grounded distant Jakarta skyline + Tugu Monas (extends cleanly below horizon, zero floating silhouettes)
 * - Textured asphalt grain, painted "BUSWAY" stencil, & Jakarta kanstin (black-white curb) sidewalks
 * - Dedicated 2-Story Indonesian Ruko (Pasar Minggu) vs Glass Skyscrapers (Sudirman / Malam Neon)
 * - Rich Koridor 13 Elevated Skyway: deep city floor below the viaduct, sunset-lit towers rising from below
 *   along both sides, steel bridge handrails + chevron reflectors, and iconic curved CSW skybridge arches!
 */

import * as THREE from "three";
import { StreetScenery } from "./streetScenery";
import {
  LANE_WIDTH,
  hasBusway,
  BUSWAY_LANE,
  ROAD_WIDTH,
  WEAVE_MAPS,
  buildStageConfig,
  type MapThemeId,
  type RouteMapConfig,
  type StageConfig,
} from "./gameConfig";
import {
  createFinishGateMesh,
  createLowPolyTreeMesh,
  createMiniHalteMesh,
} from "./assetFactory";

const SEGMENT_LENGTH = 22;
const POOL_SIZE = 13;
const RAIN_COUNT = 600;
const STAR_COUNT = 190;

export interface WorldLights {
  hemiLight: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
}

interface PooledSegment {
  busLane: THREE.Group;
  normalDivider: THREE.Group;
  group: THREE.Group;
  sidewalkMeshes: THREE.Mesh[];
  grassVergeMeshes: THREE.Mesh[];
  skyscraperGroups: THREE.Group[];
  rukoGroups: THREE.Group[];
  neonTrims: THREE.Mesh[];
  skywayWalls: THREE.Mesh[];
  skywayRails: THREE.Group[];
  tollGlassPanels: THREE.Mesh[];
  belowCityTowers: THREE.Group[];
  treeGroups: THREE.Group[];
  halteGroup: THREE.Group | null;
  jpoGroup: THREE.Group | null;
  gantryGroup: THREE.Group | null;
  billboardMesh: THREE.Mesh | null;
}

// ==================== PROCEDURAL CANVAS TEXTURES ====================

function createSkyGradientTexture(
  topHex: string,
  midHex: string,
  horizonHex: string,
  bottomHex: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, topHex);
  grad.addColorStop(0.20, midHex);
  grad.addColorStop(0.385, horizonHex);
  grad.addColorStop(1.0, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#2F3542";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139 + Math.floor(i / 256) * 29) % 256;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.07)";
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
  for (const bx of [24, 78, 130, 184, 228]) {
    ctx.fillRect(bx, 0, 14, 256);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = 4;
  return tex;
}

function createSidewalkKanstinTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#E5E7EB";
  ctx.fillRect(0, 0, 256, 512);

  ctx.strokeStyle = "rgba(100, 116, 139, 0.25)";
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  ctx.fillStyle = "#FACC15";
  ctx.fillRect(42, 0, 14, 512);

  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? "#18181B" : "#FFFFFF";
    ctx.fillRect(0, y, 18, 64);
    ctx.fillRect(238, y, 18, 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createBuswayStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#883135";
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.fillRect(44, 0, 38, 512);
  ctx.fillRect(174, 0, 38, 512);

  ctx.fillStyle = "#FFD395";
  ctx.fillRect(0, 0, 9, 512);
  ctx.fillStyle = "#F58220";
  ctx.fillRect(242, 0, 14, 512);

  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
  ctx.font = "900 42px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("BUSWAY", 128, 170);

  ctx.beginPath();
  ctx.moveTo(128, 295);
  ctx.lineTo(164, 345);
  ctx.lineTo(142, 345);
  ctx.lineTo(142, 415);
  ctx.lineTo(114, 415);
  ctx.lineTo(114, 345);
  ctx.lineTo(92, 345);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createRukoFacadeTexture(variant: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const themes = [
    { wall: "#FEF3C7", trim: "#D97706", signBg: "#0E3C8C", signText: "WARUNG KOPI JKT" },
    { wall: "#F1F5F9", trim: "#0284C7", signBg: "#16A34A", signText: "APOTEK PASAR MINGGU" },
    { wall: "#FFEDD5", trim: "#EA580C", signBg: "#DC2626", signText: "BAKMI & SOTO BETAWI" },
    { wall: "#ECFDF5", trim: "#059669", signBg: "#0284C7", signText: "MINIMARKET 24 JAM" },
  ];
  const t = themes[variant % themes.length];

  ctx.fillStyle = t.wall;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = t.trim;
  ctx.fillRect(0, 118, 512, 12);

  for (let i = 0; i < 3; i++) {
    const wx = 34 + i * 160;
    ctx.fillStyle = "#334155";
    ctx.fillRect(wx, 26, 120, 74);
    ctx.fillStyle = "#93C5FD";
    ctx.fillRect(wx + 6, 32, 51, 62);
    ctx.fillRect(wx + 63, 32, 51, 62);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fillRect(wx + 12, 38, 12, 46);
    ctx.fillRect(wx + 69, 38, 12, 46);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(wx - 4, 98, 128, 7);
  }

  ctx.fillStyle = t.signBg;
  ctx.fillRect(26, 134, 460, 34);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 20px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(t.signText, 256, 151);

  ctx.fillStyle = "#1E293B";
  ctx.fillRect(30, 174, 145, 82);
  ctx.fillStyle = "#BAE6FD";
  ctx.fillRect(36, 180, 133, 68);
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(46, 224, 110, 20);

  ctx.fillStyle = "#0F172A";
  ctx.fillRect(195, 174, 115, 82);
  ctx.fillStyle = "#38BDF8";
  ctx.fillRect(203, 182, 46, 70);
  ctx.fillRect(255, 182, 46, 70);

  ctx.fillStyle = "#94A3B8";
  ctx.fillRect(330, 174, 152, 82);
  ctx.fillStyle = "#64748B";
  for (let ry = 180; ry < 252; ry += 8) {
    ctx.fillRect(334, ry, 144, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function createWindowFacadeTexture(
  mode: "day" | "dusk" | "night"
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle =
    mode === "night" ? "#0F172A" : mode === "dusk" ? "#2E2438" : "#334155";
  ctx.fillRect(0, 0, 256, 512);

  const cols = mode === "night" ? 10 : 7;
  const rows = mode === "night" ? 20 : 16;
  const padX = 5;
  const padY = 8;
  const w = (256 - padX * (cols + 1)) / cols;
  const h = (512 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle =
      mode === "night" ? "#1E293B" : mode === "dusk" ? "#47354E" : "#CBD5E1";
    ctx.fillRect(0, padY + r * (h + padY) - 4, 256, 4);

    for (let col = 0; col < cols; col++) {
      const seed = (r * 31 + col * 17 + col*r*13 + r*r) % 11;
      if (mode === "night") {
        if (seed < 2) ctx.fillStyle = "#ffcf86";
        else if (seed === 5) ctx.fillStyle = "#38BDF8";
        else if (seed === 6) ctx.fillStyle = "#FDBA74";
        else ctx.fillStyle = "#121f3d";
      } else if (mode === "dusk") {
        // Warm sunset reflection + golden lit office windows!
        if (seed < 3) ctx.fillStyle = "#FDE047";
        else if (seed < 6) ctx.fillStyle = "#FB923C";
        else ctx.fillStyle = "#4C3B5C";
      } else {
        ctx.fillStyle =
          seed % 3 === 0 ? "#7DD3FC" : seed % 3 === 1 ? "#BAE6FD" : "#60A5FA";
      }
      ctx.fillRect(padX + col * (w + padX), padY + r * (h + padY), w, h);
    }
  }

  if (mode !== "night") {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, mode === "day" ? "#c8eeff96" : "#ffb87666");
    sky.addColorStop(0.55, "#c1e9ff18");
    sky.addColorStop(1, "#09213bad");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = "#effcff26";
    ctx.beginPath();
    ctx.moveTo(62, 0);
    ctx.lineTo(173, 0);
    ctx.lineTo(0, 374);
    ctx.lineTo(0, 173);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  if(mode!=="day")tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createBelowCityFloorTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  // Deep Jakarta city blocks & glowing evening street grid beneath Koridor 13!
  ctx.fillStyle = "#1E1B2E";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(251, 146, 60, 0.35)";
  ctx.lineWidth = 6;
  for (let i = 0; i < 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Tiny warm streetlights below
  ctx.fillStyle = "#FDE047";
  for (let i = 0; i < 40; i++) {
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 3, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function createRadialSunTexture(innerHex: string, midHex: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.27, midHex);
  grad.addColorStop(0.29, "rgba(255,210,103,0.5)");
  grad.addColorStop(0.6, "rgba(253, 224, 71, 0.16)");
  grad.addColorStop(1, "rgba(253, 224, 71, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  return new THREE.CanvasTexture(c);
}

function createGantrySignTexture(line1: string, line2: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#065F46";
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = "#0E3C8C";
  ctx.fillRect(22, 24, 78, 80);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 32px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("TJ", 61, 64);

  ctx.textAlign = "left";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 30px sans-serif";
  ctx.fillText(line1, 118, 48);
  ctx.fillStyle = "#FDE047";
  ctx.font = "700 22px sans-serif";
  ctx.fillText(line2, 118, 88);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function createBillboardTexture(variant: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const palettes = [
    { bg: "#0E3C8C", accent: "#F58220", title: "TRANSJAKARTA", sub: "JAKLINGKO · RP3.500" },
    { bg: "#111827", accent: "#38BDF8", title: "TJ PULSE 3D", sub: "JAKARTA SMART MOBILITY" },
    { bg: "#7C2D12", accent: "#FACC15", title: "NAIK TJ YUK!", sub: "BEBAS MACET · JALUR STERIL" },
  ];
  const p = palettes[variant % palettes.length];
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = p.accent;
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 112, 256, 16);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 24px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(p.title, 128, 52);
  ctx.fillStyle = p.accent;
  ctx.font = "700 13px sans-serif";
  ctx.fillText(p.sub, 128, 84);

  return new THREE.CanvasTexture(c);
}

export class WorldBuilder {
  private scene: THREE.Scene;
  private lights: WorldLights;
  private segments: PooledSegment[] = [];
  private lampBulbs: THREE.MeshStandardMaterial[] = [];
  private neonMatCyan: THREE.MeshStandardMaterial;
  private neonMatOrange: THREE.MeshStandardMaterial;
  private jpoGlowMat: THREE.MeshStandardMaterial;
  private sidewalkMat: THREE.MeshStandardMaterial;
  private grassVergeMat: THREE.MeshStandardMaterial;
  private asphaltMat: THREE.MeshStandardMaterial;
  private buswayMat: THREE.MeshStandardMaterial;
  private dayFacadeMat: THREE.MeshStandardMaterial;
  private duskFacadeMat: THREE.MeshStandardMaterial;
  private nightFacadeMat: THREE.MeshStandardMaterial;
  private rukoFacadeMats: THREE.MeshStandardMaterial[] = [];
  private skyTextures: Partial<Record<MapThemeId, THREE.CanvasTexture>> = {};
  private finishGate: THREE.Group | null = null;

  // Deep City Floor under Elevated Skyway (Koridor 13)
  private belowCityFloor!: THREE.Mesh;

  // Horizon & Sky Props
  private streets = new StreetScenery();
  private endlessPhase = -1;
  private horizonGroup = new THREE.Group();
  private sunSprite!: THREE.Sprite;
  private skylineMat!: THREE.MeshBasicMaterial;
  private monasGroup!: THREE.Group;
  private monasFlameMat!: THREE.MeshStandardMaterial;
  private cloudGroups: THREE.Group[] = [];
  private starPoints: THREE.Points | null = null;

  // 3D Rain Particles for Tol Becakayu Hujan
  private rainPoints: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  private rainEnabled = false;

  private activeStage: StageConfig = buildStageConfig("pasar_minggu", 1);
  private fogColor = new THREE.Color(WEAVE_MAPS[0].fogHex);
  private targetFog = new THREE.Color();
  private targetSun = new THREE.Color();
  private targetHemiSky = new THREE.Color();
  private targetHemiGround = new THREE.Color();

  constructor(scene: THREE.Scene, lights: WorldLights) {
    this.scene = scene;
    this.lights = lights;

    // Prebuild smooth vertical sky gradient textures for every map theme!
    const tPagi = createSkyGradientTexture("#398cd8", "#8ad8f6", "#fff0c4", "#ffcba1");
    const tSiang = createSkyGradientTexture("#1661bf", "#54baf3", "#d5f5ff", "#b4d5ef");
    const tSenja = createSkyGradientTexture("#342666", "#d46589", "#ffb45c", "#f97a45");
    const tHujan = createSkyGradientTexture("#101e38", "#425d82", "#9db1c7", "#182645");
    const tMalam = createSkyGradientTexture("#050b29", "#1e2060", "#772c74", "#090d20");
    if (tPagi) this.skyTextures.pasar_minggu = tPagi;
    if (tSiang) {
      this.skyTextures.sudirman = tSiang;
      this.skyTextures.endless = tSiang;
    }
    if (tSenja) this.skyTextures.skyway = tSenja;
    if (tHujan) this.skyTextures.becakayu_rain = tHujan;
    if (tMalam) this.skyTextures.night_neon = tMalam;

    const asphaltTex = createAsphaltTexture();
    const sidewalkTex = createSidewalkKanstinTexture();
    const buswayTex = createBuswayStencilTexture();
    const dayWinTex = createWindowFacadeTexture("day");
    const duskWinTex = createWindowFacadeTexture("dusk");
    const nightWinTex = createWindowFacadeTexture("night");

    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sidewalkTex ?? undefined,
      roughness: 0.8,
    });
    this.grassVergeMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      roughness: 0.9,
    });
    this.asphaltMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      map: asphaltTex ?? undefined,
      roughness: 0.72,
    });
    this.buswayMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: buswayTex ?? undefined,
      roughness: 0.62,
    });
    this.dayFacadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dayWinTex ?? undefined,
      roughness: 0.32,
      metalness: 0.2,
    });
    this.duskFacadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: duskWinTex ?? undefined,
      emissive: 0xf59e0b,
      emissiveMap: duskWinTex ?? undefined,
      emissiveIntensity: 0.42,
      roughness: 0.35,
    });
    this.nightFacadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: nightWinTex ?? undefined,
      emissive: 0xfff9ff,
      emissiveMap: nightWinTex ?? undefined,
      emissiveIntensity: 0.9,
      roughness: 0.28,
    });

    for (let v = 0; v < 4; v++) {
      const rTex = createRukoFacadeTexture(v);
      this.rukoFacadeMats.push(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: rTex ?? undefined,
          roughness: 0.65,
        })
      );
    }

    this.neonMatCyan = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0,
    });
    this.neonMatOrange = new THREE.MeshStandardMaterial({
      color: 0xf58220,
      emissive: 0xf97316,
      emissiveIntensity: 0,
    });
    this.jpoGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      roughness: 0.22,
    });

    // Deep city ground floor visible below Koridor 13 Elevated Viaduct (y = -13)
    const belowFloorTex = createBelowCityFloorTexture();
    this.belowCityFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 320),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: belowFloorTex ?? undefined,
        roughness: 0.9,
      })
    );
    this.belowCityFloor.rotation.x = -Math.PI / 2;
    this.belowCityFloor.position.set(0, -13, -110);
    this.belowCityFloor.visible = false;
    this.scene.add(this.belowCityFloor);

    this._buildHorizonBackdrop();
    this._buildPool();
    this._buildRainSystem();
    this.applyMapTheme(buildStageConfig("pasar_minggu", 1), true);
  }

  private _buildHorizonBackdrop() {
    this.horizonGroup.position.set(0, 0, -170);

    // Soft Radial-Gradient Sun / Moon Sprite BEHIND skyline (z = -24)
    const sunTex = createRadialSunTexture("#FFFFFF", "#FEF08A");
    const spriteMat = new THREE.SpriteMaterial({
      map: sunTex ?? undefined,
      color: 0xfef08a,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.sunSprite = new THREE.Sprite(spriteMat);
    this.sunSprite.position.set(28, 44, -24);
    this.sunSprite.scale.set(42, 42, 1);
    this.horizonGroup.add(this.sunSprite);

    // Opaque Grounded Distant Jakarta Skyline — extends deeply to y = -45 so it NEVER floats!
    this.skylineMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      fog: false,
    });
    const baseHorizonStrip = new THREE.Mesh(
      new THREE.BoxGeometry(280, 42, 4),
      this.skylineMat
    );
    baseHorizonStrip.position.set(0, -23, -6);
    this.horizonGroup.add(baseHorizonStrip);

    const towerSpecs = [
      [-95, 32, 14], [-80, 44, 12], [-66, 30, 12], [-52, 48, 13], [-38, 36, 11], [-25, 42, 11],
      [25, 40, 11], [38, 52, 13], [52, 34, 11], [66, 46, 13], [80, 32, 12], [95, 40, 14],
    ];
    for (const [tx, th, tw] of towerSpecs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(tw, th + 20, 4), this.skylineMat);
      m.position.set(tx, (th - 20) / 2, -6);
      this.horizonGroup.add(m);
    }

    // Iconic TUGU MONAS (Monumen Nasional Jakarta) grounded solidly on base strip
    this.monasGroup = new THREE.Group();
    const monasStoneMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, fog: false });
    const monasCupMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, fog: false });
    this.monasFlameMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      fog: false,
    });

    const baseCup = new THREE.Mesh(new THREE.BoxGeometry(13, 6, 4.5), monasCupMat);
    baseCup.position.y = 1;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.0, 30, 8), monasStoneMat);
    shaft.position.y = 18;
    const topDeck = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.0, 4.5), monasCupMat);
    topDeck.position.y = 34;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(1.55, 4.8, 8), this.monasFlameMat);
    flame.position.y = 37.6;

    this.monasGroup.add(baseCup, shaft, topDeck, flame);
    this.monasGroup.position.set(-8, -2, -4);
    this.horizonGroup.add(this.monasGroup);

    // Soft Rounded Drifting Clouds
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      fog: false,
    });
    const cloudCoords = [
      [-62, 46, -16], [-18, 54, -18], [30, 50, -16], [68, 42, -14],
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const cg = new THREE.Group();
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(4.6, 10, 8), cloudMat);
      s1.scale.set(1.8, 0.72, 0.8);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(3.8, 10, 8), cloudMat);
      s2.position.set(-5.2, -0.5, 0.2);
      s2.scale.set(1.3, 0.65, 0.8);
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(3.6, 10, 8), cloudMat);
      s3.position.set(5.4, -0.6, -0.2);
      s3.scale.set(1.3, 0.65, 0.8);
      cg.add(s1, s2, s3);
      cg.position.set(cx, cy, cz);
      this.horizonGroup.add(cg);
      this.cloudGroups.push(cg);
    }

    // Night Sky Starfield
    const starPos = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 240;
      starPos[i * 3 + 1] = 18 + Math.random() * 72;
      starPos[i * 3 + 2] = -28;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xfef9c3,
      size: 0.9,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.starPoints.visible = false;
    this.horizonGroup.add(this.starPoints);

    this.scene.add(this.horizonGroup);
  }

  private _createJpoBridge(): THREE.Group {
    const jpo = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.55,
      roughness: 0.35,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.38,
      roughness: 0.15,
    });
    const spanW = ROAD_WIDTH + 3.4;

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.0, 1.4), steelMat);
      pillar.position.set(side * (spanW / 2), 3.0, 0);
      pillar.castShadow = true;
      jpo.add(pillar);
    }

    const deck = new THREE.Mesh(new THREE.BoxGeometry(spanW + 1, 0.55, 2.6), steelMat);
    deck.position.set(0, 5.7, 0);
    deck.castShadow = true;
    jpo.add(deck);

    for (const sz of [-1.25, 1.25]) {
      const glassWall = new THREE.Mesh(new THREE.BoxGeometry(spanW, 1.15, 0.08), glassMat);
      glassWall.position.set(0, 6.5, sz);
      jpo.add(glassWall);

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(spanW * 0.5, 0.18, 8, 28, Math.PI),
        this.jpoGlowMat
      );
      arch.scale.set(1, 0.42, 1);
      arch.position.set(0, 5.85, sz);
      jpo.add(arch);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.16, 0.12), this.jpoGlowMat);
      rail.position.set(0, 6.02, sz);
      jpo.add(rail);
    }

    // Tension rods connect both arch ribs to the deck in one draw call.
    const cables = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.036,0.036,1,6),steelMat,22);
    const rod = new THREE.Matrix4();
    let index=0;
    for(const z of [-1.25,1.25]){
      for(let i=-5;i<=5;i++){
        const x=i*spanW/12;
        const length=0.42*Math.sqrt((spanW/2)**2-x*x)-0.17;
        rod.makeScale(1,length,1).setPosition(x,6.02+length/2,z);
        cables.setMatrixAt(index++,rod);
      }
    }
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(spanW,0.12,2.67),this.jpoGlowMat);
    fascia.position.y=5.49;
    jpo.add(cables,fascia);
    return jpo;
  }

  private signs = new Map<MapThemeId, THREE.CanvasTexture | null>();

  private _setGantrySign(group: THREE.Group, theme: MapThemeId) {
    const labels: Record<MapThemeId, [string, string]> = {
      skyway: ["CSW  •  TENDEAN", "KORIDOR 13  /  LAYANG"],
      sudirman: ["SUDIRMAN  •  MONAS", "JALUR KHUSUS BUSWAY"],
      becakayu_rain: ["CAWANG  •  BEKASI", "TOL BECAKAYU  /  B25"],
      night_neon: ["THAMRIN  •  KOTA", "AMARI  /  JAKARTA MALAM"],
      pasar_minggu: ["PASAR MINGGU", "RAGUNAN"],
      endless: ["JAKARTA", "TJ WEAVE  /  24 JAM"],
    };
    if (!this.signs.has(theme)) this.signs.set(theme,createGantrySignTexture(...labels[theme]));
    const board = group.getObjectByName("direction-board") as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
    board.material.map = this.signs.get(theme) ?? null;
    board.material.needsUpdate = true;
  }

  private _createOverheadGantry(): THREE.Group {
    const gantry = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.6,
      roughness: 0.35,
    });
    const spanW = ROAD_WIDTH + 2.6;

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.4, 8), poleMat);
      post.position.set(side * (spanW / 2), 3.2, 0);
      gantry.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.6, 0.28, 0.28), poleMat);
    bar.position.set(0, 6.2, 0);
    gantry.add(bar);

    const signMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x064e3b,
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(8.0, 1.95, 0.16), signMat);
    board.position.set(0, 6.0, 0.18);
    board.name = "direction-board";
    gantry.add(board);

    return gantry;
  }

  private _createIndonesianRuko(
    side: -1 | 1,
    variant: number,
    roofMat: THREE.Material,
    awningMat: THREE.Material
  ): THREE.Group {
    const ruko = new THREE.Group();
    const rw = 5.4;
    const rh = 6.0;
    const rd = 10.6;

    const facadeMat = this.rukoFacadeMats[variant % this.rukoFacadeMats.length];
    const sideWallMat = new THREE.MeshStandardMaterial({
      color: variant % 2 === 0 ? 0xfef3c7 : 0xf1f5f9,
      roughness: 0.72,
    });

    const roadFaceIdx = side > 0 ? 1 : 0;
    const mats: THREE.Material[] = [
      sideWallMat,
      sideWallMat,
      sideWallMat,
      sideWallMat,
      sideWallMat,
      sideWallMat,
    ];
    mats[roadFaceIdx] = facadeMat;

    const body = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), mats);
    body.position.y = rh / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    ruko.add(body);

    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 4.4, 2.2, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(0.95, 1, 1.65);
    roof.position.y = rh + 1.1;
    roof.castShadow = true;
    ruko.add(roof);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.18, rd * 0.84), awningMat);
    awning.position.set(-side * (rw / 2 + 0.58), 2.95, 0);
    awning.rotation.z = side * 0.28;
    awning.castShadow = true;
    ruko.add(awning);

    return ruko;
  }

  private _buildPool() {
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const sepYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38 });
    const sepBlack = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55 });
    const bridgeWallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 });
    const bridgeRailMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.65,
      roughness: 0.3,
    });
    const reflectorMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
    });
    const tollGlassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.36,
      roughness: 0.15,
      metalness: 0.25,
    });
    const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.62 });
    const awningMats = [0x16a34a, 0x0284c7, 0xea580c, 0xdc2626].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 })
    );

    const buswayX = BUSWAY_LANE * LANE_WIDTH;
    const sepX = buswayX - LANE_WIDTH/2;

    for (let i = 0; i < POOL_SIZE; i++) {
      const group = new THREE.Group();
      const sidewalkMeshes: THREE.Mesh[] = [];
      const grassVergeMeshes: THREE.Mesh[] = [];
      const skyscraperGroups: THREE.Group[] = [];
      const rukoGroups: THREE.Group[] = [];
      const neonTrims: THREE.Mesh[] = [];
      const skywayWalls: THREE.Mesh[] = [];
      const skywayRails: THREE.Group[] = [];
      const tollGlassPanels: THREE.Mesh[] = [];
      const belowCityTowers: THREE.Group[] = [];
      const treeGroups: THREE.Group[] = [];
      let halteGroup: THREE.Group | null = null;
      let jpoGroup: THREE.Group | null = null;
      let gantryGroup: THREE.Group | null = null;
      let billboardMesh: THREE.Mesh | null = null;

      // 5-Lane Textured Asphalt Road Surface
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(ROAD_WIDTH, 0.22, SEGMENT_LENGTH),
        this.asphaltMat
      );
      road.position.set(0, -0.11, 0);
      road.receiveShadow = true;
      group.add(road);

      const busLane = new THREE.Group();
      const normalDivider = new THREE.Group();
      group.add(busLane, normalDivider);
      const buswayStrip = new THREE.Mesh(
        new THREE.BoxGeometry(LANE_WIDTH - 0.12, 0.24, SEGMENT_LENGTH),
        this.buswayMat
      );
      buswayStrip.position.set(buswayX, -0.1, 0);
      buswayStrip.receiveShadow = true;
      busLane.add(buswayStrip);

      // Dashed Yellow-Black MCB Busway Separator
      for (let d = -8; d <= 8; d += 4) {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.28, 1.9),
          Math.abs(Math.round(d / 4)) % 2 === 1 ? sepYellow : sepBlack
        );
        curb.position.set(sepX, 0.14, d);
        curb.castShadow = true;
        busLane.add(curb);
      }

      // White Lane Dashes + Outer Shoulder Line
      for (let lIdx = 1; lIdx <= 4; lIdx++) {
        const lx = -ROAD_WIDTH / 2 + lIdx * LANE_WIDTH;
        for (const dz of [-5.5, 5.5]) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 3.8), dashMat);
          dash.position.set(lx, 0.015, dz);
          (lIdx === 4 ? normalDivider : group).add(dash);
        }
      }
      const rightEdgeLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.03, SEGMENT_LENGTH),
        dashMat
      );
      rightEdgeLine.position.set(ROAD_WIDTH / 2 - 0.16, 0.015, 0);
      group.add(rightEdgeLine);

      for (const side of [-1, 1] as const) {
        // Paved Jakarta Trotoar with Kanstin Black-White Curbstone
        const sw = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 0.36, SEGMENT_LENGTH),
          this.sidewalkMat
        );
        sw.position.set(side * (ROAD_WIDTH / 2 + 1.9), 0.08, 0);
        sw.receiveShadow = true;
        group.add(sw);
        sidewalkMeshes.push(sw);

        // Outer landscaped green lawn / urban plaza strip
        const grass = new THREE.Mesh(
          new THREE.BoxGeometry(9.0, 0.32, SEGMENT_LENGTH),
          this.grassVergeMat
        );
        grass.position.set(side * (ROAD_WIDTH / 2 + 8.3), 0.06, 0);
        grass.receiveShadow = true;
        group.add(grass);
        grassVergeMeshes.push(grass);

        // Elevated Skyway / Toll Concrete Barrier Wall + Deck Fascia Girder
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(0.6, 1.3, SEGMENT_LENGTH),
          bridgeWallMat
        );
        wall.position.set(side * (ROAD_WIDTH / 2 + 0.45), 0.52, 0);
        wall.castShadow = true;
        wall.visible = false;
        group.add(wall);
        skywayWalls.push(wall);

        // Sleek Steel Handrail + Glowing Amber Reflector Posts on Koridor 13 Skyway!
        const railGroup = new THREE.Group();
        const railBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.12, SEGMENT_LENGTH),
          bridgeRailMat
        );
        railBar.position.set(side * (ROAD_WIDTH / 2 + 0.45), 1.62, 0);
        railGroup.add(railBar);

        for (const rz of [-7, 0, 7]) {
          const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), bridgeRailMat);
          rPost.position.set(side * (ROAD_WIDTH / 2 + 0.45), 1.38, rz);
          const refl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), reflectorMat);
          refl.position.set(side * (ROAD_WIDTH / 2 + 0.14), 0.95, rz);
          railGroup.add(rPost, refl);
        }
        railGroup.visible = false;
        group.add(railGroup);
        skywayRails.push(railGroup);

        // Translucent Blue Toll Sound Barrier Panel (Tol Becakayu)
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 1.65, SEGMENT_LENGTH - 0.6),
          tollGlassMat
        );
        glass.position.set(side * (ROAD_WIDTH / 2 + 0.45), 2.05, 0);
        glass.visible = false;
        group.add(glass);
        tollGlassPanels.push(glass);

        // RICH DUSK JAKARTA TOWERS RISING FROM BELOW THE ELEVATED SKYWAY (Koridor 13!)
        // Positioned well outside the flyover deck (x = ±15..22), rising from y = -13 up past the flyover!
        const belowGroup = new THREE.Group();
        const lowH = 11 + ((i * 5 + (side > 0 ? 3 : 1)) % 14); // tops between y=-2 and y=+12!
        const lowW = 6.2 + ((i * 3) % 4);
        const lowD = 9.5 + ((i * 4) % 5);
        const lowTower = new THREE.Mesh(
          new THREE.BoxGeometry(lowW, lowH, lowD),
          this.duskFacadeMat
        );
        lowTower.position.set(
          side * (ROAD_WIDTH / 2 + 9.2 + ((i * 3) % 5)),
          -13 + lowH / 2,
          (i % 2 === 0 ? -3 : 3)
        );
        belowGroup.add(lowTower);

        // Secondary taller skyline tower further back from the viaduct for deep parallax!
        const farH = 20 + ((i * 7 + (side > 0 ? 6 : 2)) % 14);
        const farTower = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, farH, 11),
          this.duskFacadeMat
        );
        farTower.position.set(
          side * (ROAD_WIDTH / 2 + 19.5 + ((i * 5) % 6)),
          -13 + farH / 2,
          (i % 2 === 0 ? 5 : -5)
        );
        belowGroup.add(farTower);

        belowGroup.visible = false;
        group.add(belowGroup);
        belowCityTowers.push(belowGroup);

        // Modern PJU Streetlamp
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.12, 5.5, 6),
          poleMat
        );
        pole.position.set(side * (ROAD_WIDTH / 2 + 0.72), 2.75, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.1), poleMat);
        arm.position.set(side * (ROAD_WIDTH / 2 + 0.15), 5.45, 0);
        const bulbMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 0,
        });
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.28), bulbMat);
        bulb.position.set(side * (ROAD_WIDTH / 2 - 0.3), 5.36, 0);
        this.lampBulbs.push(bulbMat);
        group.add(pole, arm, bulb);

        // Lush Layered Tropical Trees in Planter Pots
        const tree1 = createLowPolyTreeMesh();
        tree1.position.set(side * (ROAD_WIDTH / 2 + 2.35), 0.24, -6.5);
        group.add(tree1);
        treeGroups.push(tree1);

        if (i % 2 === 0) {
          const tree2 = createLowPolyTreeMesh();
          tree2.position.set(side * (ROAD_WIDTH / 2 + 2.35), 0.24, 5.8);
          group.add(tree2);
          treeGroups.push(tree2);
        }

        // DEDICATED 2-STORY INDONESIAN RUKO (Pasar Minggu)
        const ruko = this._createIndonesianRuko(
          side,
          i + (side > 0 ? 1 : 0),
          roofTileMat,
          awningMats[(i + (side > 0 ? 2 : 0)) % awningMats.length]
        );
        ruko.position.set(side * (ROAD_WIDTH / 2 + 7.2), 0.2, 1.0);
        group.add(ruko);
        rukoGroups.push(ruko);

        // DEDICATED GLASS SKYSCRAPER TOWER (Sudirman / Tol / Malam Neon)
        const tower = new THREE.Group();
        const bh = 11 + ((i * 7 + (side > 0 ? 5 : 2)) % 15);
        const bw = 5.2 + ((i * 2) % 3);
        const bd = 9.2 + ((i * 5) % 6);

        const body = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), this.dayFacadeMat);
        body.position.y = bh / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        body.userData.isFacadeBody = true;
        tower.add(body);

        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(bw * 0.62, 1.8, bd * 0.62),
          poleMat
        );
        crown.position.y = bh + 0.9;
        tower.add(crown);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(bw + 0.18, 0.4, bd + 0.18),
          (i + (side > 0 ? 1 : 0)) % 2 === 0 ? this.neonMatCyan : this.neonMatOrange
        );
        trim.position.y = bh - 0.25;
        tower.add(trim);
        neonTrims.push(trim);

        tower.position.set(side * (ROAD_WIDTH / 2 + 7.4 + bw * 0.25), 0.2, 1.5);
        tower.visible = false;
        group.add(tower);
        skyscraperGroups.push(tower);

        // Glowing Videotron Billboard on right-side skyscrapers every 3rd segment
        if (side === 1 && i % 3 === 1) {
          const bbTex = createBillboardTexture(Math.floor(i/3));
          const bbMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: bbTex ?? undefined,
            emissive: 0xffffff,
            emissiveMap: bbTex ?? undefined,
            emissiveIntensity: 0.55,
            roughness: 0.2,
          });
          const bb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.0, 6.2), bbMat);
          bb.position.set(ROAD_WIDTH / 2 + 7.4 + bw * 0.25 - bw / 2 - 0.16, 6.5, 1.5);
          bb.visible = false;
          group.add(bb);
          billboardMesh = bb;
        }
      }

      // The platform faces the reserved lane on city segments.
      if (i % 4 === 2) {
        halteGroup = createMiniHalteMesh();
        halteGroup.rotation.y = Math.PI;
        halteGroup.position.set(ROAD_WIDTH / 2 + 1.84, 0.26, 0);
        group.add(halteGroup);
      }

      // Iconic Curved Jakarta JPO / CSW Skybridge Arch every 6th segment!
      if (i % 6 === 3) {
        jpoGroup = this._createJpoBridge();
        jpoGroup.position.set(0, 0, 0);
        group.add(jpoGroup);
      }

      // Green Indonesian Highway Gantry Signboard every 6th segment
      if (i % 6 === 0 && i > 0) {
        gantryGroup = this._createOverheadGantry();
        gantryGroup.position.set(0, 0, 0);
        group.add(gantryGroup);
      }

      this.streets.add(group, i);
      group.position.z = 22 - i * SEGMENT_LENGTH;
      this.scene.add(group);
      this.segments.push({
        group,
        busLane,
        normalDivider,
        sidewalkMeshes,
        grassVergeMeshes,
        skyscraperGroups,
        rukoGroups,
        neonTrims,
        skywayWalls,
        skywayRails,
        tollGlassPanels,
        belowCityTowers,
        treeGroups,
        halteGroup,
        jpoGroup,
        gantryGroup,
        billboardMesh,
      });
    }

    this.finishGate = createFinishGateMesh(ROAD_WIDTH);
    this.finishGate.visible = false;
    this.scene.add(this.finishGate);
  }

  private _buildRainSystem() {
    const positions = new Float32Array(RAIN_COUNT * 6);
    for (let i = 0; i < RAIN_COUNT; i++) {
      const k = i * 6;
      positions[k] = (Math.random() - 0.5) * 28;
      positions[k+1] = Math.random() * 18;
      positions[k+2] = -Math.random() * 68 + 14;
      positions[k+3] = positions[k] + 0.04;
      positions[k+4] = positions[k+1] + 0.54;
      positions[k+5] = positions[k+2] - 0.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      color: 0xc3e9ff, transparent:true, opacity:0.41, depthWrite:false,
    }));
    points.frustumCulled = false;
    points.visible = false;
    this.scene.add(points);
    this.rainPoints = points;
    this.rainPositions = positions;
  }

  applyMapTheme(stage: StageConfig, instant = false) {
    this.activeStage = stage;
    this.endlessPhase = -1;
    this.streets.setTheme(stage.id);
    const theme: MapThemeId = stage.id;
    this.rainEnabled = Boolean(stage.hasRain);
    if (this.rainPoints) this.rainPoints.visible = this.rainEnabled;

    const isSkyway = theme === "skyway";
    const isToll = theme === "becakayu_rain";
    const isSuburb = theme === "pasar_minggu";
    const isNight = theme === "night_neon";

    // Set rich multi-stop vertical gradient sky texture as scene background!
    const skyTex = this.skyTextures[theme];
    if (skyTex) {
      this.scene.background = skyTex;
    }

    // Show deep Jakarta city floor beneath the elevated viaduct in Koridor 13 Skyway!
    this.belowCityFloor.visible = isSkyway;

    // Road & Verge Material Styling
    if (isSuburb) {
      this.grassVergeMat.color.setHex(0x22c55e);
      this.asphaltMat.color.setHex(0xd4d4d8);
      this.asphaltMat.roughness = 0.76;
      this.skylineMat.color.setHex(0x93c5fd);
    } else if (isSkyway) {
      this.grassVergeMat.color.setHex(0x78716c);
      this.asphaltMat.color.setHex(0xcbd5e1);
      this.asphaltMat.roughness = 0.6;
      this.skylineMat.color.setHex(0x581c3a); // deep twilight purple-burgundy skyline silhouette!
    } else if (isToll) {
      this.grassVergeMat.color.setHex(0x334155);
      this.asphaltMat.color.setHex(0x71717a);
      this.asphaltMat.roughness = 0.14;
      this.skylineMat.color.setHex(0x334155);
    } else if (isNight) {
      this.grassVergeMat.color.setHex(0x0f172a);
      this.asphaltMat.color.setHex(0x71717a);
      this.asphaltMat.roughness = 0.34;
      this.skylineMat.color.setHex(0x0f172a);
    } else {
      this.grassVergeMat.color.setHex(0x64748b);
      this.asphaltMat.color.setHex(0xcbd5e1);
      this.asphaltMat.roughness = 0.68;
      this.skylineMat.color.setHex(0x94a3b8);
    }

    // Horizon Sun / Moon / Monas / Clouds / Stars
    if (this.starPoints) this.starPoints.visible = isNight;
    this.monasGroup.visible = !isSuburb && !isToll;

    const spriteMat = this.sunSprite.material as THREE.SpriteMaterial;
    if (isSkyway) {
      this.sunSprite.visible = true;
      this.sunSprite.position.set(9, 25, -24);
      this.sunSprite.scale.set(86, 86, 1);
      spriteMat.color.setHex(0xfde047);
      spriteMat.opacity = 0.95;
    } else if (isNight) {
      this.sunSprite.visible = true;
      this.sunSprite.position.set(12, 51, -24);
      this.sunSprite.scale.set(22, 22, 1);
      spriteMat.color.setHex(0xe0f2fe);
      spriteMat.opacity = 0.85;
    } else if (isToll) {
      this.sunSprite.visible = false;
    } else {
      this.sunSprite.visible = true;
      this.sunSprite.position.set(12, 51, -24);
      this.sunSprite.scale.set(38, 38, 1);
      spriteMat.color.setHex(0xfef08a);
      spriteMat.opacity = 0.9;
    }

    for (const cg of this.cloudGroups) {
      cg.visible = !isNight;
      cg.children.forEach((c) => {
        const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.color.setHex(isToll ? 0x64748b : isSkyway ? 0xfdba74 : 0xffffff);
        m.opacity = isToll ? 0.65 : 0.85;
      });
    }

    this.neonMatCyan.emissiveIntensity = isNight ? 1.8 : isSkyway ? 0.8 : 0.1;
    this.neonMatOrange.emissiveIntensity = isNight ? 1.8 : isSkyway ? 1.0 : 0.1;
    this.jpoGlowMat.emissiveIntensity = isNight ? 1.5 : isSkyway ? 1.1 : 0.2;
    this.jpoGlowMat.emissive.setHex(isSkyway ? 0xf59e0b : 0x38bdf8);
    this.monasFlameMat.emissiveIntensity = isNight ? 2.2 : 1.3;

    // Configure every pooled segment
    for (const seg of this.segments) {
      seg.busLane.visible = hasBusway(theme);
      seg.normalDivider.visible = !seg.busLane.visible;
      for (const wall of seg.skywayWalls) wall.visible = isSkyway || isToll;
      for (const rail of seg.skywayRails) rail.visible = isSkyway;
      for (const glass of seg.tollGlassPanels) glass.visible = isToll;
      for (const below of seg.belowCityTowers) below.visible = isSkyway;
      for (const sw of seg.sidewalkMeshes) sw.visible = !isSkyway;
      for (const gr of seg.grassVergeMeshes) gr.visible = !isSkyway;

      for (const tree of seg.treeGroups) {
        tree.visible = !isSkyway && !isToll && (isSuburb || tree.position.z < 0);
      }

      for (const ruko of seg.rukoGroups) {
        ruko.visible = isSuburb;
      }

      for (const tower of seg.skyscraperGroups) {
        tower.visible = !isSuburb && !isSkyway;
        tower.scale.y = isToll ? 0.62 : 1.0;
        tower.children.forEach((child) => {
          if (child.userData.isFacadeBody) {
            (child as THREE.Mesh).material = isNight
              ? this.nightFacadeMat
              : this.dayFacadeMat;
          }
        });
      }

      for (const trim of seg.neonTrims) trim.visible = !isSuburb && !isSkyway;
      if (seg.halteGroup) seg.halteGroup.visible = !isToll && !isSkyway;
      // The elevated route has a separate covered station on its own supports.
      if (seg.jpoGroup) seg.jpoGroup.visible = !isToll && !isSkyway;
      if (seg.gantryGroup) {
        seg.gantryGroup.visible = !isSuburb;
        if (seg.gantryGroup.visible) this._setGantrySign(seg.gantryGroup,theme);
      }
      if (seg.billboardMesh) seg.billboardMesh.visible = !isSuburb && !isSkyway;
    }

    this._syncLighting(stage, instant ? 1 : 0.28);
  }

  reset(stage: StageConfig) {
    this.segments.forEach((seg, i) => {
      seg.group.position.z = 22 - i * SEGMENT_LENGTH;
    });
    if (this.finishGate) this.finishGate.visible = false;
    this.applyMapTheme(stage, true);
  }

  update(dt: number, speedMps: number, totalDistanceM: number) {
    const moveZ = speedMps * dt;
    let farthestZ = 0;
    for (const seg of this.segments) {
      seg.group.position.z += moveZ;
      if (seg.group.position.z < farthestZ) farthestZ = seg.group.position.z;
    }

    for (const seg of this.segments) {
      if (seg.group.position.z > 34) {
        seg.group.position.z = farthestZ - SEGMENT_LENGTH;
        farthestZ = seg.group.position.z;
      }
    }

    // Gentle cloud drift
    for (let i = 0; i < this.cloudGroups.length; i++) {
      const cg = this.cloudGroups[i];
      if (!cg.visible) continue;
      cg.position.x += (1.1 + i * 0.3) * dt;
      if (cg.position.x > 92) cg.position.x = -92;
    }

    // Scroll city floor grid smoothly underneath the Koridor 13 Skyway!
    if (this.belowCityFloor.visible) {
      const mat = this.belowCityFloor.material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.y = (mat.map.offset.y - moveZ * 0.015) % 1;
      }
    }

    // Slanted 3D Falling Rain in Tol Becakayu Hujan
    if (this.rainEnabled && this.rainPoints && this.rainPositions) {
      const pos = this.rainPositions;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const k = i * 6;
        pos[k] -= 2.2 * dt;
        pos[k+1] -= 30 * dt;
        pos[k+2] += moveZ * 0.45;
        if (pos[k+1] < 0) {
          pos[k] = (Math.random() - 0.5) * 28;
          pos[k+1] = 16 + Math.random() * 4;
          pos[k+2] = -Math.random() * 64 + 12;
        }
        pos[k+3] = pos[k] + 0.04;
        pos[k+4] = pos[k+1] + 0.54;
        pos[k+5] = pos[k+2] - speedMps * 0.008;
      }
      (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate =
        true;
    }

    // Finish Gate
    if (this.finishGate && !this.activeStage.isEndless && this.activeStage.targetDistanceM > 0) {
      const distToFinish = this.activeStage.targetDistanceM - totalDistanceM;
      if (distToFinish <= 200 && distToFinish >= -25) {
        this.finishGate.visible = true;
        this.finishGate.position.z = -distToFinish;
      } else if (this.finishGate.visible) {
        this.finishGate.visible = false;
      }
    }

    // Endless 24H smooth cycle across Siang -> Senja -> Malam
    if (this.activeStage.isEndless) {
      const cycleIdx = Math.floor(totalDistanceM / 1800) % 3;
      const cycleRef =
        cycleIdx === 0
          ? WEAVE_MAPS[1]
          : cycleIdx === 1
            ? WEAVE_MAPS[2]
            : WEAVE_MAPS[4];
      const texKey: MapThemeId =
        cycleIdx === 0 ? "sudirman" : cycleIdx === 1 ? "skyway" : "night_neon";
      if (this.skyTextures[texKey] && this.scene.background !== this.skyTextures[texKey]) {
        this.scene.background = this.skyTextures[texKey]!;
      }
      this._syncLighting(cycleRef, dt * 1.2);
      if (cycleIdx === this.endlessPhase) return;
      this.endlessPhase = cycleIdx;
      this.streets.setTheme(texKey === "skyway" ? "endless" : texKey);
      this.sunSprite.position.set(cycleIdx === 1 ? 9 : 12, cycleIdx === 1 ? 25 : 51, -24);
      const diameter = [38, 86, 22][cycleIdx];
      this.sunSprite.scale.set(diameter, diameter, 1);
      (this.sunSprite.material as THREE.SpriteMaterial).color.setHex([0xfef08a, 0xfde047, 0xe0f2fe][cycleIdx]);
      for (const cloud of this.cloudGroups) cloud.visible = cycleIdx !== 2;
      const nightActive = cycleIdx === 2;
      if (this.starPoints) this.starPoints.visible = nightActive;
      this.neonMatCyan.emissiveIntensity = nightActive ? 1.8 : 0.2;
      this.neonMatOrange.emissiveIntensity = nightActive ? 1.8 : 0.2;
      this.jpoGlowMat.emissiveIntensity = nightActive ? 1.5 : 0.3;
      this.skylineMat.color.setHex(
        cycleIdx === 0 ? 0x94a3b8 : cycleIdx === 1 ? 0x581c3a : 0x0f172a
      );
      for (const seg of this.segments) {
        for (const tower of seg.skyscraperGroups) {
          tower.children.forEach((child) => {
            if (child.userData.isFacadeBody) {
              (child as THREE.Mesh).material = nightActive
                ? this.nightFacadeMat
                : cycleIdx === 1
                  ? this.duskFacadeMat
                  : this.dayFacadeMat;
            }
          });
        }
      }
    } else {
      this._syncLighting(this.activeStage, dt * 2.0);
    }
  }

  private _syncLighting(cfg: RouteMapConfig, lerpStep: number) {
    const alpha = Math.min(1, lerpStep);
    this.targetFog.setHex(cfg.fogHex);
    this.targetSun.setHex(cfg.sunColor);
    this.targetHemiSky.setHex(cfg.hemiSky);
    this.targetHemiGround.setHex(cfg.hemiGround);

    this.fogColor.lerp(this.targetFog, alpha);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.fogColor);
      // Slightly gentler fog on skyway so the towers & sunset glow pop crisply
      const targetDensity = cfg.id === "skyway" ? 0.0055 : cfg.fogDensity;
      this.scene.fog.density += (targetDensity - this.scene.fog.density) * alpha;
    }

    this.lights.dirLight.color.lerp(this.targetSun, alpha);
    this.lights.dirLight.intensity +=
      (cfg.sunIntensity - this.lights.dirLight.intensity) * alpha;
    this.lights.hemiLight.color.lerp(this.targetHemiSky, alpha);
    this.lights.hemiLight.groundColor.lerp(this.targetHemiGround, alpha);

    const targetGlow = cfg.lampGlow * 1.9;
    for (const mat of this.lampBulbs) {
      mat.emissiveIntensity += (targetGlow - mat.emissiveIntensity) * alpha;
    }
  }
}
