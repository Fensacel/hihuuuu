"use client";

import React, { useEffect, useRef } from "react";
import type { NpcScenario } from "@/lib/pramusapaGameEngine";

export type CommuterArchetype = "office" | "student" | "ibu" | "ojol";

export interface WorldNpc {
  id: string;
  gx: number; // world X in virtual pixels (64..708)
  gy: number; // walkable ground Y in virtual pixels (GROUND_Y = 232)
  targetGx: number;
  targetGy: number;
  state: "entering" | "waiting" | "leaving_happy" | "leaving_sad";
  patience: number; // 0..100
  maxPatience: number;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  hasHijab: boolean;
  archetype?: CommuterArchetype;
  scenario: NpcScenario;
  walkPhase: number;
}

export interface FloatingFeedback {
  id: string;
  gx: number;
  gy: number;
  text: string;
  color: string;
  age: number;
}

export type NearbyTarget =
  | { type: "npc"; npc: WorldNpc }
  | { type: "coffee" }
  | { type: "cat"; catName: string; gx: number; gy: number }
  | { type: "door"; doorLabel: string }
  | null;

interface SideScrollPixelCanvasProps {
  paused: boolean;
  incidentActive: boolean;
  shiftProgress: number; // 0..1 (twilight dusk -> deep Jakarta night)
  energy: number;
  joystickVectorRef: React.MutableRefObject<{ x: number; y: number }>;
  npcsRef: React.MutableRefObject<WorldNpc[]>;
  feedbacksRef: React.MutableRefObject<FloatingFeedback[]>;
  playerPosRef: React.MutableRefObject<{ gx: number; gy: number; facing: number }>;
  playerAnchorRef?: React.MutableRefObject<{ xPct: number; yPct: number }>;
  onNearbyTargetChange: (target: NearbyTarget) => void;
  onDrainEnergy: (delta: number) => void;
  onNpcExpired: (npc: WorldNpc) => void;
  onTriggerActionKey: () => void;
}

interface SidePixelBus {
  x: number;
  speed: number;
  curSpeed: number;
  code: string;
  color: string;
  stopX: number;
  dwellTimer: number;
  hasStopped: boolean;
}

interface HalteCat {
  name: string;
  x: number;
  y: number;
  coat: string;
  patch: string;
  facing: number;
  sittingOnBench?: boolean;
}

// 480x270 16:9 Atmospheric 2D Side-Scrolling Virtual Pixel World
export const BASE_VIRTUAL_W = 480;
export const BASE_VIRTUAL_H = 270;
export const WORLD_WIDTH = 760;
export const WALK_MIN_X = 64;
export const WALK_MAX_X = 708;
export const GROUND_Y = 232;

export const COFFEE_DESK_POS = { gx: 668, gy: GROUND_Y };

export const PLATFORM_DOORS = [
  { label: "PINTU A · K1/6B", gx: 210, gy: GROUND_Y },
  { label: "PINTU B · K6A/13", gx: 382, gy: GROUND_Y },
  { label: "JPO TRANSIT · C", gx: 546, gy: GROUND_Y },
];

const LAMP_POSITIONS = [132, 296, 464, 636];

const HALTE_CATS: HalteCat[] = [
  { name: "Oyen Halte", x: 138, y: GROUND_Y, coat: "#E5984B", patch: "#FFF7ED", facing: 1 },
  { name: "Milo (Kucing Peron)", x: 462, y: 198, coat: "#E2E8F0", patch: "#64748B", facing: -1, sittingOnBench: true },
  { name: "Belang CSW", x: 604, y: GROUND_Y, coat: "#94A3B8", patch: "#334155", facing: -1 },
];

const BUS_PRESETS = [
  { code: "K1", color: "#D62126", stopX: 152 },
  { code: "6A", color: "#1BAC47", stopX: 324 },
  { code: "K9", color: "#45A49E", stopX: 488 },
  { code: "13", color: "#7A357B", stopX: 324 },
  { code: "B25", color: "#2563EB", stopX: 488 },
];

// Deterministic twinkling stars in Jakarta night sky
const NIGHT_STARS: Array<[number, number, number, number]> = [
  [18, 12, 1, 0.3], [46, 26, 2, 1.1], [78, 15, 1, 2.2], [112, 34, 1, 0.7],
  [144, 18, 2, 1.9], [176, 28, 1, 2.8], [212, 10, 1, 0.4], [248, 22, 2, 1.5],
  [284, 32, 1, 2.6], [318, 14, 1, 0.9], [354, 25, 2, 2.1], [388, 12, 1, 1.3],
  [422, 30, 1, 0.2], [456, 17, 2, 2.5], [492, 24, 1, 1.7], [528, 11, 1, 0.6],
  [564, 29, 2, 2.9], [602, 16, 1, 1.2], [638, 23, 1, 2.0], [674, 14, 2, 0.8],
  [32, 46, 1, 1.6], [96, 52, 1, 2.4], [162, 44, 1, 0.5], [234, 48, 1, 1.8],
  [304, 42, 1, 2.7], [372, 50, 1, 0.9], [442, 45, 1, 2.2], [516, 48, 1, 1.4],
];

// Dark tinted indigo outline (never pure #000 — warm indie pixel art style!)
const OUTLINE = "#131626";

interface SpriteEntry {
  img: HTMLImageElement;
  loaded: boolean;
  bottomPad: number;
  scale: number;
}

interface GameSpriteBank {
  bgNight: SpriteEntry;
  busTj: SpriteEntry;
  catHalte: SpriteEntry;
  pramusapaIdleFront: SpriteEntry;
  pramusapaIdleEast: SpriteEntry;
  pramusapaIdleWest: SpriteEntry;
  pramusapaWalk: SpriteEntry[];
  npcs: Record<CommuterArchetype, SpriteEntry>;
}

function loadSprite(src: string, bottomPad: number, scale = 1): SpriteEntry {
  const img = new Image();
  const entry: SpriteEntry = { img, loaded: false, bottomPad, scale };
  img.onload = () => {
    entry.loaded = true;
  };
  img.src = src;
  return entry;
}

function createGameSpriteBank(): GameSpriteBank {
  return {
    bgNight: loadSprite("/sprites/bg-jakarta-night.png", 0, 1),
    busTj: loadSprite("/sprites/bus-tj.png", 9, 1),
    catHalte: loadSprite("/sprites/cat-halte.png", 2, 0.78),
    pramusapaIdleFront: loadSprite("/sprites/pramusapa/idle-front.png", 1, 0.92),
    pramusapaIdleEast: loadSprite("/sprites/pramusapa/idle-east.png", 1, 0.92),
    pramusapaIdleWest: loadSprite("/sprites/pramusapa/idle-west.png", 1, 0.92),
    pramusapaWalk: Array.from({ length: 8 }, (_, i) =>
      loadSprite(`/sprites/pramusapa/walk-${i}.png`, 13, 0.92)
    ),
    npcs: {
      office: loadSprite("/sprites/npc-office.png", 7, 1.02),
      student: loadSprite("/sprites/npc-student.png", 3, 0.92),
      ibu: loadSprite("/sprites/npc-ibu.png", 3, 0.92),
      ojol: loadSprite("/sprites/npc-ojol.png", 2, 0.9),
    },
  };
}

/**
 * Draws a transparent PNG pixel sprite anchored strictly by its measured foot baseline (sy),
 * with optional horizontal mirroring and crisp nearest-neighbor pixel snapping.
 */
function drawGroundedSprite(
  ctx: CanvasRenderingContext2D,
  entry: SpriteEntry,
  cx: number,
  footY: number,
  flipX = false
): boolean {
  if (!entry.loaded || !entry.img.naturalWidth) return false;
  const dw = Math.round(entry.img.naturalWidth * entry.scale);
  const dh = Math.round(entry.img.naturalHeight * entry.scale);
  const padScaled = Math.round(entry.bottomPad * entry.scale);
  const dy = Math.round(footY - (dh - padScaled));
  const dx = Math.round(cx - dw / 2);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (flipX) {
    ctx.translate(Math.round(cx), 0);
    ctx.scale(-1, 1);
    ctx.drawImage(entry.img, Math.round(-dw / 2), dy, dw, dh);
  } else {
    ctx.drawImage(entry.img, dx, dy, dw, dh);
  }
  ctx.restore();
  return true;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawVolumetricGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  innerColor: string,
  midColor: string
) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, midColor);
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function getNpcArchetype(npc: WorldNpc): CommuterArchetype {
  if (npc.archetype) return npc.archetype;
  if (npc.hasHijab) return "ibu";
  let hash = 0;
  for (let i = 0; i < npc.id.length; i++) {
    hash = (hash * 31 + npc.id.charCodeAt(i)) | 0;
  }
  const pool: CommuterArchetype[] = ["office", "student", "ojol", "ibu"];
  return pool[Math.abs(hash) % pool.length];
}

/**
 * Layer 1 (Parallax 0.15): Deep Jakarta Night / Dusk Dithered Sky,
 * Twinkling Pixel Stars, Crescent Moon, Golden City Haze & Lit Skyscraper Silhouette + MONAS.
 */
function drawNightSkyAndSkyline(
  ctx: CanvasRenderingContext2D,
  vw: number,
  yShift: number,
  camX: number,
  timeSec: number,
  shiftProgress: number,
  incidentActive: boolean,
  bgSprite?: SpriteEntry
) {
  const skyH = 165 + yShift;
  const bands = incidentActive
    ? ["#0D0818", "#1C0F24", "#2E152D", "#451C32", "#5D2A36", "#7A433E"]
    : shiftProgress < 0.45
      ? ["#090D1C", "#0F162D", "#161E38", "#1E2644", "#242B4A", "#38354E"]
      : ["#070A16", "#0D1328", "#131A34", "#1A2240", "#222946", "#332F48"];

  const bandH = Math.ceil(skyH / bands.length);
  for (let i = 0; i < bands.length; i++) {
    const y0 = i * bandH;
    px(ctx, 0, y0, vw, bandH + 1, bands[i]);
    if (i < bands.length - 1) {
      const nextColor = bands[i + 1];
      const seamY = y0 + bandH - 4;
      ctx.fillStyle = nextColor;
      for (let x = 0; x < vw; x += 4) {
        ctx.fillRect(x, seamY, 2, 1);
        ctx.fillRect(x + 2, seamY + 2, 2, 1);
        ctx.fillRect(x, seamY + 3, 2, 1);
      }
    }
  }

  // Real PixelLab Jakarta Night Skyline + MONAS Panorama Sprite (parallax 0.15)!
  if (bgSprite && bgSprite.loaded && bgSprite.img.naturalWidth > 0) {
    const bgW = bgSprite.img.naturalWidth; // 384
    const bgH = bgSprite.img.naturalHeight; // 160
    const bgY = Math.round(yShift + 2);
    const sxOff = -Math.round((camX * 0.15) % bgW);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // Tile cleanly across wide/ultrawide screens with alternating seamless edge
    for (let drawX = sxOff - bgW; drawX < vw + bgW; drawX += bgW) {
      ctx.drawImage(bgSprite.img, drawX, bgY, bgW, bgH);
    }
    // Subtle crimson atmosphere wash when Level 3 Mode Darurat is active
    if (incidentActive) {
      ctx.fillStyle = "rgba(153, 27, 27, 0.28)";
      ctx.fillRect(0, 0, vw, skyH);
    }
    ctx.restore();

    // Soft golden city horizon light bloom over panorama
    drawVolumetricGlow(
      ctx,
      vw * 0.5,
      148 + yShift,
      12,
      Math.max(150, vw * 0.55),
      incidentActive ? "rgba(239, 68, 68, 0.22)" : "rgba(245, 179, 66, 0.14)",
      incidentActive ? "rgba(185, 28, 28, 0.08)" : "rgba(217, 119, 6, 0.05)"
    );
    return;
  }

  // Soft golden city horizon light bloom (warm Jakarta night glow)
  const horizonY = 148 + yShift;
  drawVolumetricGlow(
    ctx,
    vw * 0.5,
    horizonY,
    12,
    Math.max(150, vw * 0.55),
    incidentActive ? "rgba(239, 68, 68, 0.20)" : "rgba(245, 179, 66, 0.16)",
    incidentActive ? "rgba(185, 28, 28, 0.08)" : "rgba(217, 119, 6, 0.06)"
  );

  // Twinkling pixel stars (parallax 0.08)
  const starOff = -Math.round(camX * 0.08);
  for (const [sx, sy, size, phase] of NIGHT_STARS) {
    const twinkle = Math.sin(timeSec * 2.4 + phase);
    if (twinkle < -0.55) continue;
    const drawX = ((sx + starOff) % (vw + 60) + (vw + 60)) % (vw + 60) - 20;
    const drawY = sy + Math.round(yShift * 0.25);
    const col = twinkle > 0.4 ? "#FEF3C7" : "#94A3B8";
    px(ctx, drawX, drawY, size, size, col);
  }

  // Warm pixel crescent moon in upper right sky
  const moonX = Math.round(vw * 0.78 - camX * 0.05);
  const moonY = 24 + Math.round(yShift * 0.22);
  drawVolumetricGlow(
    ctx,
    moonX + 6,
    moonY + 6,
    2,
    28,
    "rgba(254, 240, 138, 0.16)",
    "rgba(148, 163, 184, 0.05)"
  );
  px(ctx, moonX, moonY, 11, 11, "#FEF08A");
  px(ctx, moonX + 1, moonY - 1, 9, 13, "#FEF08A");
  px(ctx, moonX + 4, moonY - 1, 9, 11, bands[0]); // crescent cutout

  // Distant low clouds drifting slowly across night sky (parallax 0.12)
  const cloudOff = Math.round((timeSec * 2.2) % (vw + 180));
  const cloudCol = incidentActive ? "#3A1E32" : "#1C2442";
  for (const [cx, cy, cw, ch] of [
    [30, 56, 86, 12],
    [220, 44, 108, 14],
    [410, 62, 78, 11],
  ]) {
    const x = ((cx + cloudOff) % (vw + 180)) - 100 - Math.round(camX * 0.12);
    const y = cy + Math.round(yShift * 0.45);
    px(ctx, x, y, cw, ch, cloudCol);
    px(ctx, x + 14, y - 5, cw * 0.55, 6, cloudCol);
  }

  // Far Jakarta Skyscraper Skyline + MONAS (parallax 0.15)
  const sxOff = -Math.round(camX * 0.15);
  const baseLine = 160 + yShift;
  const farBuildings: Array<[number, number, number, number]> = [
    [8, 66, 26, 94],
    [38, 84, 22, 76],
    [64, 58, 30, 102],
    [98, 76, 24, 84],
    [126, 90, 20, 70],
    [152, 62, 28, 98],
    [228, 54, 32, 106],
    [264, 72, 24, 88],
    [292, 48, 34, 112],
    [330, 68, 26, 92],
    [362, 56, 30, 104],
    [396, 78, 24, 82],
    [426, 62, 32, 98],
    [464, 74, 28, 86],
    [498, 58, 30, 102],
    [534, 80, 26, 80],
  ];

  for (const [bx, topY, bw, bh] of farBuildings) {
    const drawX = bx + sxOff;
    const drawY = topY + yShift;
    px(ctx, drawX, drawY, bw, bh, "#12182D");
    px(ctx, drawX, drawY, 2, bh, "#1B2340"); // rim edge
    // Random-looking deterministic warm yellow/amber office windows
    for (let wy = drawY + 5; wy < baseLine - 16; wy += 5) {
      for (let wx = drawX + 4; wx < drawX + bw - 4; wx += 4) {
        const seed = (wx * 13 + wy * 7) % 11;
        if (seed === 0 || seed === 3 || seed === 7) {
          px(ctx, wx, wy, 2, 2, seed === 0 ? "#FEF08A" : "#F59E0B");
        } else if (seed === 5) {
          px(ctx, wx, wy, 2, 2, "#38BDF8");
        }
      }
    }
    // Red aviation warning beacon on tallest towers
    if (bh >= 100 && Math.floor(timeSec * 2 + bx) % 2 === 0) {
      px(ctx, drawX + Math.floor(bw / 2), drawY - 3, 2, 3, "#EF4444");
    }
  }

  // Iconic MONAS Monument silhouette with glowing golden flame at x=198
  const monasX = 200 + sxOff;
  const mBase = baseLine;
  px(ctx, monasX - 12, mBase - 14, 24, 14, "#161D36");
  px(ctx, monasX - 8, mBase - 21, 16, 7, "#161D36");
  px(ctx, monasX - 3, mBase - 76, 6, 55, "#1E2747");
  px(ctx, monasX - 6, mBase - 81, 12, 5, "#1E2747");
  // Golden Monas flame + warm volumetric glow!
  px(ctx, monasX - 2, mBase - 90, 4, 9, "#F59E0B");
  px(ctx, monasX - 1, mBase - 93, 2, 4, "#FEF08A");
  drawVolumetricGlow(
    ctx,
    monasX,
    mBase - 87,
    2,
    22,
    "rgba(250, 204, 21, 0.35)",
    "rgba(245, 158, 11, 0.12)"
  );
}

/**
 * Layer 2 (Parallax 0.45 / Busway): Night TransJakarta Bus with Blue-White Livery,
 * Glowing Warm Volumetric Headlights, Corridor LED Sign & Lit Commuter Windows.
 */
function drawNightPixelBus(
  ctx: CanvasRenderingContext2D,
  bus: SidePixelBus,
  camX: number,
  timeSec: number,
  busSprite?: SpriteEntry
) {
  const x = Math.round(bus.x - camX);
  const y = 132; // bus roof top (wheels rest on busway road at y=184)
  const w = 148;
  const h = 50;

  if (x + w < -60 || x > 620) return;

  // Volumetric headlight cone projecting onto dark wet asphalt ahead of bus!
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const beamGrad = ctx.createLinearGradient(x + w - 4, y + 34, x + w + 88, y + 48);
  beamGrad.addColorStop(0, "rgba(254, 240, 138, 0.46)");
  beamGrad.addColorStop(0.5, "rgba(251, 191, 36, 0.16)");
  beamGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(x + w - 4, y + 32);
  ctx.lineTo(x + w + 88, y + 18);
  ctx.lineTo(x + w + 88, y + 54);
  ctx.lineTo(x + w - 4, y + 42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Bus ground shadow
  px(ctx, x + 8, y + h - 2, w - 16, 6, "rgba(5, 7, 15, 0.65)");

  // Render real PixelLab TransJakarta Bus PNG sprite if loaded!
  if (busSprite && drawGroundedSprite(ctx, busSprite, x + w / 2, y + h + 3, false)) {
    // Dynamic Corridor LED Route Badge overlay on side/front of bus
    px(ctx, x + w - 48, y + 31, 24, 10, OUTLINE);
    px(ctx, x + w - 47, y + 32, 22, 8, "#0B0D14");
    ctx.fillStyle = "#FACC15";
    ctx.font = "bold 7px monospace";
    ctx.textAlign = "center";
    ctx.fillText(bus.code, x + w - 36, y + 38);
    // Corridor accent indicator dot
    px(ctx, x + w - 53, y + 33, 4, 6, bus.color);
    // Warm volumetric headlight bloom
    drawVolumetricGlow(
      ctx,
      x + w - 6,
      y + 37,
      2,
      18,
      "rgba(254, 240, 138, 0.55)",
      "rgba(245, 158, 11, 0.18)"
    );
    return;
  }

  // Roof AC unit
  px(ctx, x + 32, y - 6, 48, 7, OUTLINE);
  px(ctx, x + 33, y - 5, 46, 5, "#64748B");
  px(ctx, x + 35, y - 4, 42, 2, "#94A3B8");

  // Main TransJakarta Blue-White Body (night-tinted!)
  px(ctx, x, y, w, h - 4, OUTLINE);
  px(ctx, x + 1, y + 1, w - 2, 26, "#CBD5E1"); // cool night white upper body
  px(ctx, x + 2, y + 1, w - 4, 3, "#E2E8F0"); // top rim sheen
  px(ctx, x + 1, y + 27, w - 2, 18, "#163B8C"); // iconic TransJakarta blue lower livery
  px(ctx, x + 2, y + 32, w - 4, 3, bus.color); // corridor color stripe
  px(ctx, x + 2, y + 35, w - 4, 1, "#E2E8F0"); // crisp speed pinstripe

  // Warm glowing interior passenger windows!
  for (let i = 0; i < 5; i++) {
    const wx = x + 7 + i * 21;
    px(ctx, wx, y + 6, 18, 17, "#1E293B");
    px(ctx, wx + 1, y + 7, 16, 15, "#FDE68A"); // warm interior cabin light!
    px(ctx, wx + 1, y + 7, 16, 4, "#F59E0B"); // upper shade
    // Passenger silhouettes inside lit cabin
    if (i % 2 === 0) {
      px(ctx, wx + 6, y + 12, 5, 4, "#1E293B");
      px(ctx, wx + 5, y + 16, 7, 6, "#1E293B");
    } else {
      px(ctx, wx + 9, y + 13, 4, 4, "#334155");
      px(ctx, wx + 8, y + 17, 6, 5, "#334155");
    }
    // Diagonal glass reflection
    px(ctx, wx + 2, y + 8, 2, 6, "rgba(255,255,255,0.45)");
  }

  // Front Windshield + Glowing Amber Corridor LED Matrix!
  px(ctx, x + w - 18, y + 5, 16, 20, "#0F172A");
  px(ctx, x + w - 16, y + 7, 13, 16, "#334155");
  px(ctx, x + w - 15, y + 7, 11, 5, "#0B0D14"); // LED matrix housing
  ctx.fillStyle = "#FACC15";
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.fillText(bus.code, x + w - 10, y + 12);

  // Side corridor LED badge
  px(ctx, x + w - 44, y + 29, 24, 11, OUTLINE);
  px(ctx, x + w - 43, y + 30, 22, 9, "#0B0D14");
  ctx.fillStyle = "#FACC15";
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillText(bus.code, x + w - 32, y + 37);

  // Glowing headlight & red taillight
  px(ctx, x + w - 5, y + 34, 5, 6, "#FEF08A");
  px(ctx, x + 1, y + 34, 3, 5, "#EF4444");
  drawVolumetricGlow(
    ctx,
    x + w - 2,
    y + 37,
    2,
    18,
    "rgba(254, 240, 138, 0.55)",
    "rgba(245, 158, 11, 0.18)"
  );

  // Wheels
  const spin = bus.curSpeed > 4 ? Math.floor(timeSec * 14) % 2 : 0;
  for (const wheelOff of [22, w - 32]) {
    px(ctx, x + wheelOff, y + h - 10, 16, 11, OUTLINE);
    px(ctx, x + wheelOff + 2, y + h - 8, 12, 7, "#1E293B");
    px(ctx, x + wheelOff + 6 + spin, y + h - 6, 4, 3, "#94A3B8");
  }
}

/**
 * Layer 2 + Layer 3: Halte Interior, Glass Windows, Sliding Doors,
 * Slate-Teal Textured Floor, Tap-In Gates, Benches, Route Info Board,
 * Pos Petugas + Coffee Dispenser & Warm Overhead Volumetric Lamps!
 */
function drawAtmosphericHalte(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  camX: number,
  buses: SidePixelBus[],
  timeSec: number,
  incidentActive: boolean,
  busSprite?: SpriteEntry
) {
  const ox = -Math.round(camX);
  const midOx = -Math.round(camX * 0.45);

  // --- LAYER 2: Busway Asphalt & Far Barrier (parallax 0.45 on far curb) ---
  px(ctx, 0, 156, vw, 38, "#181D2B");
  // Subtle wet road reflection stripe
  px(ctx, 0, 174, vw, 4, "#20283A");
  // Far black-white Jakarta kanstin curb (mid parallax 0.45)
  for (let cx = -40; cx < WORLD_WIDTH + 80; cx += 16) {
    const isLight = Math.floor((cx + 80) / 16) % 2 === 0;
    px(ctx, cx + midOx, 156, 16, 4, isLight ? "#64748B" : "#0F172A");
  }
  // Faded yellow busway dashed lane markings
  for (let rx = -20; rx < WORLD_WIDTH + 60; rx += 30) {
    px(ctx, rx + ox, 173, 15, 2, "#A17C2F");
  }

  // Render Night TransJakarta Buses behind the halte glass wall!
  for (const bus of buses) {
    drawNightPixelBus(ctx, bus, camX, timeSec, busSprite);
  }

  // --- LAYER 3: HALTE INTERIOR BACK GLASS & STEEL ARCHITECTURE ---
  // Semi-transparent night glass wall separating busway from interior peron
  px(ctx, 18 + ox, 98, 724, 96, "rgba(14, 24, 42, 0.42)");

  // Vertical steel canopy columns
  for (const colX of [64, 296, 464, 636, 732]) {
    px(ctx, colX + ox, 92, 10, 102, OUTLINE);
    px(ctx, colX + ox + 1, 93, 8, 100, "#1E2D45");
    px(ctx, colX + ox + 2, 93, 2, 100, "#334D73"); // cool rim light
  }

  // Lower dark slate safety wall & glass railing frames
  px(ctx, 20 + ox, 170, 720, 24, OUTLINE);
  px(ctx, 20 + ox, 171, 720, 22, "#1E2D3B");
  px(ctx, 20 + ox, 171, 720, 3, "#3A5266");
  // Window mullions + faint glass glare streaks
  for (let gx = 40; gx < 715; gx += 38) {
    px(ctx, gx + ox, 100, 2, 70, "#1A2538");
    px(ctx, gx + ox + 6, 114, 4, 24, "rgba(186, 230, 253, 0.08)");
    px(ctx, gx + ox + 12, 122, 2, 16, "rgba(186, 230, 253, 0.06)");
  }

  // 3 Automatic Sliding Platform Screen Doors (PINTU A, PINTU B, JPO TRANSIT · C)
  for (const door of PLATFORM_DOORS) {
    const dx = door.gx + ox - 28;
    const busAtDoor = buses.some(
      (b) => b.dwellTimer > 0 && Math.abs(b.x + 66 - door.gx) < 42
    );
    // Steel frame
    px(ctx, dx, 118, 56, 76, OUTLINE);
    px(ctx, dx + 2, 120, 52, 72, "#162A4D");
    // Sliding glass leaves
    const slide = busAtDoor ? 16 : 0;
    px(ctx, dx + 4, 122, 23 - slide, 68, "rgba(56, 189, 248, 0.24)");
    px(ctx, dx + 29 + slide, 122, 23 - slide, 68, "rgba(56, 189, 248, 0.24)");
    // Warning orange stripe across glass
    px(ctx, dx + 4, 158, 23 - slide, 3, "#C26A1B");
    px(ctx, dx + 29 + slide, 158, 23 - slide, 3, "#C26A1B");
    // Illuminated hanging dock signboard above each door
    px(ctx, dx - 8, 102, 72, 15, OUTLINE);
    px(ctx, dx - 7, 103, 70, 13, "#0E295C");
    px(ctx, dx - 7, 114, 70, 2, "#F58220");
    // Status LED dot (green when bus docked, amber when idle)
    px(ctx, dx - 4, 106, 3, 3, busAtDoor ? "#4ADE80" : "#FACC15");
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "bold 6px monospace";
    ctx.textAlign = "center";
    ctx.fillText(door.label, door.gx + ox + 2, 111);
  }

  // --- HALTE CEILING CANOPY BEAM + MAIN BACKLIT SIGNBOARD (y: 78..98) ---
  px(ctx, 12 + ox, 78, 736, 18, OUTLINE);
  px(ctx, 13 + ox, 79, 734, 11, "#132954");
  px(ctx, 13 + ox, 79, 734, 2, "#294D8F");
  px(ctx, 13 + ox, 90, 734, 4, "#C26A1B"); // warm dusk TIJE orange stripe

  // Glowing Main Halte Header Board
  px(ctx, 276 + ox, 66, 208, 18, OUTLINE);
  px(ctx, 277 + ox, 67, 206, 16, incidentActive ? "#7F1D1D" : "#0D244F");
  px(ctx, 277 + ox, 67, 206, 2, incidentActive ? "#FACC15" : "#38BDF8");
  ctx.fillStyle = incidentActive ? "#FEF08A" : "#F8FAFC";
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillText(
    incidentActive
      ? "! DARURAT: K1 DUKUH ATAS DIALIHKAN !"
      : "HALTE TRANSJAKARTA · POROS SUDIRMAN",
    380 + ox,
    78
  );

  // Hanging Ceiling Pendant Lamps (casting warm volumetric glow below!)
  for (const lx of LAMP_POSITIONS) {
    const sx = lx + ox;
    px(ctx, sx - 1, 94, 2, 10, "#334155"); // stem
    px(ctx, sx - 8, 104, 16, 4, OUTLINE);
    px(ctx, sx - 7, 105, 14, 2, "#475569"); // shade
    px(ctx, sx - 5, 107, 10, 3, "#FEF08A"); // glowing warm bulb!
  }

  // --- TEXTURED DARK SLATE-TEAL PLATFORM FLOOR (y: 194..vh) ---
  px(ctx, 0, 194, vw, 44, "#1E2D3B");
  px(ctx, 0, 238, vw, Math.max(36, vh - 238), "#15202B");
  px(ctx, 0, 237, vw, 2, "#0F1722");

  // Textured pixel stone tiles with slate-teal tonal variation (#1E2D3B, #283E4C, #15202B)
  for (let tx = -32; tx < WORLD_WIDTH + 48; tx += 32) {
    const tileX = tx + ox;
    const even = Math.floor((tx + 64) / 32) % 2 === 0;
    px(ctx, tileX, 199, 30, 18, even ? "#283E4C" : "#1E2D3B");
    px(ctx, tileX, 199, 30, 1, "#355061"); // subtle moonlight sheen
    px(ctx, tileX, 218, 30, 18, even ? "#1E2D3B" : "#253947");
    px(ctx, tileX, 218, 30, 1, "#2F4757");
    // Subtle dark mortar speckling
    px(ctx, tileX + 8, 205, 2, 1, "#15202B");
    px(ctx, tileX + 20, 224, 2, 1, "#15202B");
  }
  // Extra layered dark slate foreground tiles on tall portrait mobile screens
  if (vh > 272) {
    for (let tx = -36; tx < WORLD_WIDTH + 48; tx += 36) {
      const tileX = tx + ox;
      px(ctx, tileX, 242, 34, 24, (tx / 36) % 2 === 0 ? "#182532" : "#15202B");
      px(ctx, tileX, 242, 34, 1, "#223445");
    }
    px(ctx, 0, 272, vw, Math.max(0, vh - 272), "#0F1722");
  }

  // Worn Faded-Yellow Platform Edge Safety Strip (#C99A3B)
  px(ctx, 18 + ox, 194, 724, 4, "#9A7429");
  px(ctx, 18 + ox, 194, 724, 2, "#C99A3B");
  for (let gx = 20; gx < 738; gx += 6) {
    px(ctx, gx + ox, 195, 3, 2, "#E5BD5C");
  }

  // --- INTERIOR PROPS ---
  // 1. Left Entrance: Electronic Tap-In Gates with blinking pixel indicator LEDs
  px(ctx, 26 + ox, 178, 54, 44, "#15202B");
  for (const gyGate of [196, 218]) {
    px(ctx, 72 + ox, gyGate, 22, 14, OUTLINE);
    px(ctx, 73 + ox, gyGate + 1, 20, 12, "#1B3464");
    px(ctx, 75 + ox, gyGate + 3, 14, 4, "#38BDF8"); // glowing card tap pad
    const blink = Math.floor(timeSec * 3 + gyGate) % 2 === 0;
    px(ctx, 88 + ox, gyGate + 3, 3, 3, blink ? "#4ADE80" : "#166534");
  }
  // Tap-In Overhead Box
  px(ctx, 62 + ox, 152, 42, 12, OUTLINE);
  px(ctx, 63 + ox, 153, 40, 10, "#C26A1B");
  ctx.fillStyle = "#FEF3C7";
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.fillText("TAP-IN", 83 + ox, 160);

  // 2. Illuminated Corridor Information Board (between Door A & Door B at x=296)
  const infoX = 276 + ox;
  px(ctx, infoX, 134, 42, 34, OUTLINE);
  px(ctx, infoX + 1, 135, 40, 32, "#0B162C");
  px(ctx, infoX + 3, 137, 36, 4, "#1D4ED8");
  px(ctx, infoX + 3, 143, 10, 3, "#EF4444"); // K1 bar
  px(ctx, infoX + 15, 143, 22, 2, "#94A3B8");
  px(ctx, infoX + 3, 149, 10, 3, "#22C55E"); // 6A bar
  px(ctx, infoX + 15, 149, 20, 2, "#94A3B8");
  px(ctx, infoX + 3, 155, 10, 3, "#38BDF8"); // K9 bar
  px(ctx, infoX + 15, 155, 22, 2, "#94A3B8");
  px(ctx, infoX + 3, 161, 10, 3, "#A855F7"); // 13 bar
  px(ctx, infoX + 15, 161, 18, 2, "#94A3B8");

  // 3. Wooden / Iron Waiting Benches (x=438, x=260)
  for (const bx of [266, 438]) {
    const sx = bx + ox;
    px(ctx, sx, 198, 48, 5, OUTLINE);
    px(ctx, sx + 1, 199, 46, 3, "#7C4D33");
    px(ctx, sx + 1, 199, 46, 1, "#A86E4B"); // sunlit top grain
    px(ctx, sx + 4, 203, 4, 9, "#1E293B");
    px(ctx, sx + 40, 203, 4, 9, "#1E293B");
  }

  // 4. Right Side: Pos Petugas + Desk Lamp + Pixel Desk Clock + Coffee Dispenser (KOPI +⚡)
  const dx = COFFEE_DESK_POS.gx + ox - 28;
  const dy = 198;
  // Back notice board + glowing wall clock
  px(ctx, dx + 6, dy - 38, 44, 24, OUTLINE);
  px(ctx, dx + 7, dy - 37, 42, 22, "#17253D");
  px(ctx, dx + 10, dy - 34, 16, 10, "#0F172A"); // digital clock display
  ctx.fillStyle = "#4ADE80";
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.fillText("TJ", dx + 18, dy - 27);
  px(ctx, dx + 29, dy - 34, 16, 14, "#FEF08A"); // pinned shift roster note
  px(ctx, dx + 31, dy - 31, 12, 2, "#92400E");
  px(ctx, dx + 31, dy - 27, 10, 2, "#92400E");

  // Main wooden/slate Officer Pos Counter
  px(ctx, dx, dy, 58, 28, OUTLINE);
  px(ctx, dx + 1, dy + 1, 56, 6, "#8A5638"); // warm desk top
  px(ctx, dx + 1, dy + 1, 56, 2, "#B3744F"); // top highlight
  px(ctx, dx + 1, dy + 7, 56, 20, "#23354A"); // dark slate counter front
  px(ctx, dx + 3, dy + 9, 52, 3, "#F58220"); // TIJE orange stripe on counter

  // Warm Desk Lamp on left edge of counter
  px(ctx, dx + 5, dy - 12, 2, 12, "#475569");
  px(ctx, dx + 2, dy - 16, 9, 5, OUTLINE);
  px(ctx, dx + 3, dy - 15, 7, 3, "#F59E0B");
  px(ctx, dx + 4, dy - 12, 5, 2, "#FEF08A"); // glowing lamp bulb

  // Steaming Coffee Dispenser & Mug on Pos Counter!
  px(ctx, dx + 36, dy - 16, 14, 16, OUTLINE);
  px(ctx, dx + 37, dy - 15, 12, 14, "#334155");
  px(ctx, dx + 39, dy - 13, 8, 7, "#1E293B");
  px(ctx, dx + 40, dy - 12, 6, 5, "#78350F"); // hot coffee carafe
  px(ctx, dx + 46, dy - 5, 2, 2, "#22C55E"); // power LED
  // Steaming mug next to dispenser
  px(ctx, dx + 22, dy - 7, 8, 7, OUTLINE);
  px(ctx, dx + 23, dy - 6, 6, 5, "#F8FAFC");
  px(ctx, dx + 24, dy - 6, 4, 2, "#78350F");
  const steam = Math.round(Math.sin(timeSec * 4.5) * 1.5);
  px(ctx, dx + 24 + steam, dy - 11, 1, 3, "rgba(254, 243, 199, 0.75)");
  px(ctx, dx + 27 - steam, dy - 14, 1, 3, "rgba(254, 243, 199, 0.55)");

  // Glowing KOPI +⚡ tag
  px(ctx, dx + 6, dy - 50, 46, 10, OUTLINE);
  px(ctx, dx + 7, dy - 49, 44, 8, "#0D244F");
  ctx.fillStyle = "#FACC15";
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.fillText("KOPI +⚡", dx + 29, dy - 43);

  // --- WARM VOLUMETRIC LIGHTING PASS (Pendant Lamps, Info Board, Pos Desk Lamp) ---
  for (const lx of LAMP_POSITIONS) {
    const sx = lx + ox;
    if (sx < -80 || sx > vw + 80) continue;
    // Overhead lamp warm halo
    drawVolumetricGlow(
      ctx,
      sx,
      110,
      3,
      46,
      "rgba(254, 240, 138, 0.36)",
      "rgba(245, 158, 11, 0.12)"
    );
    // Warm volumetric downward light pool on the slate-teal floor
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const cone = ctx.createLinearGradient(sx, 108, sx, 232);
    cone.addColorStop(0, "rgba(254, 240, 138, 0.18)");
    cone.addColorStop(0.65, "rgba(251, 191, 36, 0.07)");
    cone.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(sx - 8, 109);
    ctx.lineTo(sx + 8, 109);
    ctx.lineTo(sx + 48, 232);
    ctx.lineTo(sx - 48, 232);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Warm Pos Desk Lamp glow
  drawVolumetricGlow(
    ctx,
    dx + 6,
    dy - 11,
    3,
    40,
    "rgba(254, 240, 138, 0.42)",
    "rgba(245, 158, 11, 0.14)"
  );

  // Subtle cool glow on Corridor Info Board
  drawVolumetricGlow(
    ctx,
    infoX + 21,
    151,
    4,
    34,
    "rgba(56, 189, 248, 0.18)",
    "rgba(37, 99, 235, 0.06)"
  );

  // Floating warm dust motes drifting inside lamp beams (atmospheric polish!)
  for (let i = 0; i < 14; i++) {
    const mx = ((i * 57 + Math.round(timeSec * 6)) % WORLD_WIDTH) + ox;
    if (mx < -10 || mx > vw + 10) continue;
    const my = 122 + ((i * 29) % 92) + Math.round(Math.sin(timeSec * 1.8 + i) * 4);
    const pulse = 0.25 + 0.35 * Math.abs(Math.sin(timeSec * 2 + i));
    ctx.fillStyle = `rgba(254, 240, 138, ${pulse.toFixed(2)})`;
    ctx.fillRect(Math.round(mx), Math.round(my), 1, 1);
  }
}

/**
 * Rim-lit Halte Pixel Cat with wagging tail!
 */
function drawPixelCat(
  ctx: CanvasRenderingContext2D,
  cat: HalteCat,
  camX: number,
  timeSec: number,
  highlighted: boolean,
  catSprite?: SpriteEntry
) {
  const sx = Math.round(cat.x - camX);
  const sy = Math.round(cat.y);

  if (highlighted) {
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 1;
    ctx.strokeRect(sx - 12, sy - 24, 24, 26);
  }

  // Soft oval ground shadow
  px(ctx, sx - 8, sy - 1, 16, 3, "rgba(5, 7, 15, 0.55)");

  // Render real PixelLab Halte Cat sprite!
  const breathe = Math.floor(timeSec * 1.6 + cat.x) % 2 === 1 ? 1 : 0;
  if (catSprite && drawGroundedSprite(ctx, catSprite, sx, sy - breathe, cat.facing < 0)) {
    return;
  }
  // Wagging tail
  const wag = Math.round(Math.sin(timeSec * 4 + cat.x) * 2);
  px(ctx, sx - 9 * cat.facing, sy - 8 + wag, 5, 2, OUTLINE);
  px(ctx, sx - 8 * cat.facing, sy - 7 + wag, 3, 2, cat.coat);
  // Seated body
  px(ctx, sx - 6, sy - 11, 12, 11, OUTLINE);
  px(ctx, sx - 5, sy - 10, 10, 9, cat.coat);
  px(ctx, sx - 2, sy - 7, 5, 6, cat.patch);
  // Head & ears
  px(ctx, sx - 5, sy - 17, 10, 7, OUTLINE);
  px(ctx, sx - 5, sy - 19, 3, 2, OUTLINE);
  px(ctx, sx + 2, sy - 19, 3, 2, OUTLINE);
  px(ctx, sx - 4, sy - 16, 8, 5, cat.coat);
  px(ctx, sx - 4, sy - 16, 8, 1, "#FEF08A"); // subtle warm overhead lamp rim!
  // Eyes & nose
  px(ctx, sx - 3, sy - 14, 2, 1, OUTLINE);
  px(ctx, sx + 1, sy - 14, 2, 1, OUTLINE);
  px(ctx, sx - 1, sy - 13, 2, 1, "#F472B6");
}

/**
 * Custom Atmospheric 2D Pixel-Art Pramusapa TransJakarta Officer Sprite (~24x46 virtual px)
 * preserving the user's real uniform reference (neat short black hair, dark navy PDH shirt
 * with rolled-up sleeves, hanging white ID card on blue reel, white name tag & TJ pins,
 * khaki-tan kopel belt, cream cargo pants with side pockets, black service shoes),
 * enhanced with warm overhead lamp rim-lighting, 2-frame idle breathing & 4-frame walk cycle!
 */
function drawPramusapaOfficerSprite(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  opts: {
    facing: number;
    walkPhase: number;
    moving: boolean;
    timeSec: number;
  }
) {
  // 4-frame discrete walk cycle (0, 1, 2, 3) & 2-frame idle breathing
  const walkFrame = opts.moving ? Math.floor(opts.walkPhase * 9) % 4 : 0;
  const strideTable = [0, 3, 0, -3];
  const bobTable = [0, 1, 0, 1];
  const legL = opts.moving ? strideTable[walkFrame] : 0;
  const legR = opts.moving ? -strideTable[walkFrame] : 0;
  const idleBreathe = !opts.moving && Math.floor(opts.timeSec * 1.8) % 2 === 1 ? 1 : 0;
  const bob = opts.moving ? bobTable[walkFrame] : idleBreathe;
  const y = Math.round(sy - bob);

  // Soft dark oval shadow under feet
  ctx.save();
  ctx.fillStyle = "rgba(5, 7, 15, 0.58)";
  ctx.beginPath();
  ctx.ellipse(sx, sy, 11, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Subtle golden focus ring under player
  px(ctx, sx - 8, sy - 1, 16, 2, "rgba(250, 204, 21, 0.35)");

  // --- CREAM / OFF-WHITE CARGO PANTS ---
  // Left leg + cargo pocket
  px(ctx, sx - 7, y - 15 + legL, 6, 13, OUTLINE);
  px(ctx, sx - 6, y - 14 + legL, 4, 11, "#DDD4BE");
  px(ctx, sx - 6, y - 14 + legL, 2, 11, "#EDE6D3"); // warm lamp highlight
  px(ctx, sx - 8, y - 12 + legL, 2, 5, OUTLINE);
  px(ctx, sx - 7, y - 11 + legL, 2, 4, "#CFC5AB"); // left cargo pocket

  // Right leg + cargo pocket
  px(ctx, sx + 1, y - 15 + legR, 6, 13, OUTLINE);
  px(ctx, sx + 2, y - 14 + legR, 4, 11, "#DDD4BE");
  px(ctx, sx + 4, y - 14 + legR, 2, 11, "#B8AE94"); // night shade
  px(ctx, sx + 6, y - 12 + legR, 2, 5, OUTLINE);
  px(ctx, sx + 5, y - 11 + legR, 2, 4, "#CFC5AB"); // right cargo pocket

  // Upper trousers waist
  px(ctx, sx - 7, y - 18, 14, 5, OUTLINE);
  px(ctx, sx - 6, y - 17, 12, 4, "#DDD4BE");
  px(ctx, sx - 5, y - 17, 4, 3, "#EDE6D3");

  // --- BLACK SERVICE SHOES ---
  px(ctx, sx - 7, y - 3 + legL, 6, 3, OUTLINE);
  px(ctx, sx - 6, y - 2 + legL, 4, 2, "#1E222D");
  px(ctx, sx - 5, y - 2 + legL, 2, 1, "#475569");
  px(ctx, sx + 1, y - 3 + legR, 6, 3, OUTLINE);
  px(ctx, sx + 2, y - 2 + legR, 4, 2, "#1E222D");
  px(ctx, sx + 3, y - 2 + legR, 2, 1, "#475569");

  // --- WIDE KHAKI-TAN TACTICAL BELT (KOPEL) ---
  px(ctx, sx - 8, y - 21, 16, 4, OUTLINE);
  px(ctx, sx - 7, y - 20, 14, 2, "#C2A97E");
  px(ctx, sx - 6, y - 20, 12, 1, "#DEC79E");
  px(ctx, sx - 1, y - 20, 3, 2, "#7E6846"); // buckle
  px(ctx, sx - 5, y - 20, 1, 2, "#8E7752");
  px(ctx, sx + 4, y - 20, 1, 2, "#8E7752");

  // --- DARK NAVY PDH PRAMUSAPA SHIRT ---
  px(ctx, sx - 8, y - 33, 16, 13, OUTLINE);
  px(ctx, sx - 7, y - 32, 14, 11, "#223154");
  px(ctx, sx - 7, y - 32, 3, 11, "#33497A"); // sunlit shoulder
  px(ctx, sx + 4, y - 32, 3, 11, "#17223D"); // night shadow
  // Warm golden rim-light along shoulders from overhead halte lamps
  px(ctx, sx - 7, y - 32, 14, 1, "#4E68A3");

  // Open collar + button placket
  px(ctx, sx - 2, y - 33, 4, 2, "#E8B58F");
  px(ctx, sx - 3, y - 32, 2, 2, "#141D35");
  px(ctx, sx + 1, y - 32, 2, 2, "#141D35");
  px(ctx, sx, y - 30, 1, 9, "#141D35");
  px(ctx, sx, y - 29, 1, 1, "#CBD5E1");
  px(ctx, sx, y - 26, 1, 1, "#CBD5E1");
  px(ctx, sx, y - 23, 1, 1, "#CBD5E1");

  // Right Chest: TJ Emblem + Gold Pin + Blue Reel + White Hanging ID Card
  px(ctx, sx - 6, y - 30, 2, 2, "#E2E8F0");
  px(ctx, sx - 6, y - 30, 1, 1, "#3B82F6");
  px(ctx, sx - 3, y - 30, 2, 2, "#FACC15");
  px(ctx, sx - 5, y - 28, 2, 2, "#2563EB"); // blue reel
  px(ctx, sx - 6, y - 26, 4, 5, "#F8FAFC"); // white ID card
  px(ctx, sx - 6, y - 26, 4, 1, "#2563EB"); // blue header
  px(ctx, sx - 5, y - 24, 2, 1, "#64748B"); // portrait

  // Left Chest: White Name Tag & pocket
  px(ctx, sx + 2, y - 30, 5, 2, "#F8FAFC");
  px(ctx, sx + 3, y - 29, 3, 1, "#1E293B");
  px(ctx, sx + 2, y - 26, 4, 4, "#1C2947");

  // --- ROLLED-UP NAVY SLEEVES & FOREARMS ---
  if (opts.moving) {
    px(ctx, sx - 10, y - 31 + legR, 3, 10, OUTLINE);
    px(ctx, sx - 9, y - 30 + legR, 2, 4, "#223154");
    px(ctx, sx - 9, y - 26 + legR, 2, 4, "#E8B58F");

    px(ctx, sx + 7, y - 31 + legL, 3, 10, OUTLINE);
    px(ctx, sx + 7, y - 30 + legL, 2, 4, "#223154");
    px(ctx, sx + 7, y - 26 + legL, 2, 4, "#E8B58F");
  } else {
    // Welcoming open-hand Pramusapa pose
    px(ctx, sx - 10, y - 31, 3, 7, OUTLINE);
    px(ctx, sx - 9, y - 30, 2, 5, "#223154");
    px(ctx, sx - 14, y - 27, 5, 3, OUTLINE);
    px(ctx, sx - 13, y - 26, 4, 2, "#E8B58F");

    px(ctx, sx + 7, y - 31, 3, 7, OUTLINE);
    px(ctx, sx + 7, y - 30, 2, 5, "#223154");
    px(ctx, sx + 9, y - 27, 5, 3, OUTLINE);
    px(ctx, sx + 9, y - 26, 4, 2, "#E8B58F");
  }

  // --- HEAD, EARS, SHORT NEAT BLACK HAIR & SMILE ---
  px(ctx, sx - 2, y - 35, 4, 3, "#CE9670");
  px(ctx, sx - 7, y - 41, 2, 3, OUTLINE);
  px(ctx, sx - 6, y - 40, 1, 2, "#E8B58F");
  px(ctx, sx + 5, y - 41, 2, 3, OUTLINE);
  px(ctx, sx + 5, y - 40, 1, 2, "#CE9670");

  px(ctx, sx - 6, y - 44, 12, 11, OUTLINE);
  px(ctx, sx - 5, y - 43, 10, 9, "#E8B58F");
  px(ctx, sx - 5, y - 42, 3, 7, "#F7CBA9");
  px(ctx, sx + 2, y - 43, 3, 9, "#CE9670");

  // Neat short black taper haircut + warm lamp rim highlight on top
  px(ctx, sx - 6, y - 47, 12, 5, OUTLINE);
  px(ctx, sx - 5, y - 46, 10, 3, "#161622");
  px(ctx, sx - 6, y - 43, 2, 3, "#161622");
  px(ctx, sx + 4, y - 43, 2, 3, "#161622");
  px(ctx, sx - 4, y - 46, 6, 1, "#3A3B54"); // warm top rim sheen

  // Eyebrows, blinking eyes & friendly smile
  const eyeShift = opts.facing > 0 ? 1 : -1;
  px(ctx, sx - 3 + eyeShift, y - 41, 2, 1, "#241E2B");
  px(ctx, sx + 1 + eyeShift, y - 41, 2, 1, "#241E2B");
  const blinking =
    Math.floor(opts.timeSec * 0.7 + sx) % 7 === 0 && opts.timeSec % 1 < 0.12;
  if (!blinking) {
    px(ctx, sx - 3 + eyeShift, y - 40, 2, 2, OUTLINE);
    px(ctx, sx - 3 + eyeShift, y - 40, 1, 1, "#F8FAFC");
    px(ctx, sx + 1 + eyeShift, y - 40, 2, 2, OUTLINE);
    px(ctx, sx + 1 + eyeShift, y - 40, 1, 1, "#F8FAFC");
  } else {
    px(ctx, sx - 3 + eyeShift, y - 39, 2, 1, OUTLINE);
    px(ctx, sx + 1 + eyeShift, y - 39, 2, 1, OUTLINE);
  }
  const smileX = sx - 1 + (opts.facing > 0 ? 1 : 0);
  px(ctx, smileX, y - 36, 3, 1, "#B85D57");
  px(ctx, smileX + 1, y - 36, 1, 1, "#FFFFFF");
}

/**
 * Draws 4 distinct Jakarta Commuter NPC pixel variations (~20x42 virtual px):
 * 1. "office": Pekerja kemeja putih + dasi + tas kerja selempang
 * 2. "student": Mahasiswa berjaket hoodie + ransel belakang
 * 3. "ibu": Ibu-ibu berhijab / blus panjang + tas belanja
 * 4. "ojol": Penumpang berjaket hijau-gelap ojol / kasual + topi + tas selempang
 */
function drawJakartaCommuterSprite(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  npc: WorldNpc,
  facing: number,
  highlighted: boolean,
  timeSec: number
) {
  const archetype = getNpcArchetype(npc);
  const moving = npc.state !== "waiting";
  const walkFrame = moving ? Math.floor(npc.walkPhase * 9) % 4 : 0;
  const strideTable = [0, 2.5, 0, -2.5];
  const legL = moving ? Math.round(strideTable[walkFrame]) : 0;
  const legR = moving ? Math.round(-strideTable[walkFrame]) : 0;
  const bob = moving ? (walkFrame % 2 === 1 ? 1 : 0) : 0;
  const y = Math.round(sy - bob);

  // Soft dark oval shadow under feet
  ctx.save();
  ctx.fillStyle = "rgba(5, 7, 15, 0.56)";
  ctx.beginPath();
  ctx.ellipse(sx, sy, 10, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (highlighted) {
    px(ctx, sx - 9, sy - 1, 18, 2, "rgba(250, 204, 21, 0.65)");
  }

  // Palette per Jakarta commuter archetype
  const shirt =
    archetype === "office"
      ? "#E2E8F0"
      : archetype === "ojol"
        ? "#166534"
        : archetype === "student"
          ? "#3B4F7A"
          : npc.shirtColor;
  const pants =
    archetype === "office"
      ? "#1E293B"
      : archetype === "student"
        ? "#2D3E5E"
        : archetype === "ojol"
          ? "#18181B"
          : "#3B2F4A";

  // Student backpack behind torso
  if (archetype === "student") {
    const bagX = facing > 0 ? sx - 10 : sx + 5;
    px(ctx, bagX, y - 28, 5, 11, OUTLINE);
    px(ctx, bagX + 1, y - 27, 3, 9, "#B45309");
    px(ctx, bagX + 1, y - 25, 3, 2, "#F59E0B");
  }

  // Legs
  px(ctx, sx - 6, y - 14 + legL, 5, 13, OUTLINE);
  px(ctx, sx - 5, y - 13 + legL, 3, 11, pants);
  px(ctx, sx + 1, y - 14 + legR, 5, 13, OUTLINE);
  px(ctx, sx + 2, y - 13 + legR, 3, 11, pants);

  // Shoes
  px(ctx, sx - 6, y - 3 + legL, 5, 3, archetype === "office" ? "#1E1B18" : "#CBD5E1");
  px(ctx, sx + 1, y - 3 + legR, 5, 3, archetype === "office" ? "#1E1B18" : "#CBD5E1");

  // Torso
  px(ctx, sx - 7, y - 28, 14, 15, OUTLINE);
  px(ctx, sx - 6, y - 27, 12, 13, shirt);
  px(ctx, sx - 6, y - 27, 3, 13, "rgba(255,255,255,0.18)");
  px(ctx, sx + 3, y - 27, 3, 13, "rgba(10,14,26,0.22)");

  // Archetype torso details
  if (archetype === "office") {
    // Necktie + crossbody office leather bag strap
    px(ctx, sx - 1, y - 27, 2, 8, "#1E3A8A");
    px(ctx, sx - 5, y - 26, 2, 11, "#78350F");
    px(ctx, sx - 8, y - 18, 5, 6, OUTLINE);
    px(ctx, sx - 7, y - 17, 3, 4, "#92400E"); // leather briefcase/sling
  } else if (archetype === "ojol") {
    // Iconic dark-green jacket with reflective stripe & crossbody pouch
    px(ctx, sx - 6, y - 23, 12, 2, "#0F172A");
    px(ctx, sx - 6, y - 21, 12, 1, "#4ADE80"); // subtle neon green piping
    px(ctx, sx - 3, y - 26, 6, 4, "#1E293B"); // chest pouch
  } else if (archetype === "student") {
    // Hoodie center zipper & pocket
    px(ctx, sx, y - 27, 1, 12, "#1E293B");
    px(ctx, sx - 3, y - 26, 1, 4, "#F8FAFC"); // hoodie drawcord
    px(ctx, sx + 2, y - 26, 1, 4, "#F8FAFC");
  } else if (archetype === "ibu") {
    // Long tunic hem + colorful woven tote bag
    px(ctx, sx - 6, y - 15, 12, 4, shirt);
    px(ctx, sx + 6, y - 18, 5, 7, OUTLINE);
    px(ctx, sx + 7, y - 17, 3, 5, "#D97706"); // tote bag
  }

  // Arms
  px(ctx, sx - 9, y - 26 + legR, 3, 10, OUTLINE);
  px(ctx, sx - 8, y - 25 + legR, 1, 7, shirt);
  px(ctx, sx - 8, y - 18 + legR, 1, 2, "#E0AC86");
  px(ctx, sx + 6, y - 26 + legL, 3, 10, OUTLINE);
  px(ctx, sx + 7, y - 25 + legL, 1, 7, shirt);
  px(ctx, sx + 7, y - 18 + legL, 1, 2, "#E0AC86");

  // Head
  px(ctx, sx - 5, y - 39, 10, 11, OUTLINE);
  px(ctx, sx - 4, y - 38, 8, 9, "#E0AC86");
  px(ctx, sx + 2, y - 38, 2, 9, "#BE8660");

  // Hair / Hijab / Cap per archetype
  if (archetype === "ibu" || npc.hasHijab) {
    px(ctx, sx - 6, y - 40, 12, 14, OUTLINE);
    px(ctx, sx - 5, y - 39, 10, 12, npc.hairColor);
    px(ctx, sx - 3, y - 36, 6, 7, "#E0AC86");
  } else if (archetype === "ojol") {
    // Casual cap
    px(ctx, sx - 6, y - 41, 12, 4, OUTLINE);
    px(ctx, sx - 5, y - 40, 10, 3, "#14532D");
    px(ctx, facing > 0 ? sx - 2 : sx - 7, y - 38, 9, 2, "#22C55E");
  } else {
    px(ctx, sx - 6, y - 42, 12, 5, OUTLINE);
    px(ctx, sx - 5, y - 41, 10, 3, npc.hairColor);
    px(ctx, sx - 4, y - 43, 3, 2, npc.hairColor);
    px(ctx, sx + 1, y - 43, 3, 2, npc.hairColor);
  }

  // Blinking pixel eyes
  const blinking =
    Math.floor(timeSec * 0.7 + sx) % 7 === 0 && timeSec % 1 < 0.12;
  if (!blinking) {
    const eyeShift = facing > 0 ? 1 : -1;
    px(ctx, sx - 2 + eyeShift, y - 35, 1, 2, OUTLINE);
    px(ctx, sx + 1 + eyeShift, y - 35, 1, 2, OUTLINE);
  }
}

/**
 * Pixel Emotion Bubbles above NPC heads:
 * - waiting (route): pulsing amber "!"
 * - waiting (tap-in): cyan "..."
 * - leaving_happy: sparkling emerald/gold "✓"
 * - leaving_sad: red angry "!" / upset mark
 */
function drawNpcEmotionBubble(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  npc: WorldNpc,
  timeSec: number
) {
  const bob = Math.round(Math.sin(timeSec * 5 + npc.gx) * 1.5);
  const bx = sx;
  const by = sy - 64 + bob;

  if (npc.state === "leaving_happy") {
    px(ctx, bx - 7, by - 7, 14, 12, OUTLINE);
    px(ctx, bx - 6, by - 6, 12, 10, "#10B981");
    px(ctx, bx - 2, by + 5, 4, 2, OUTLINE);
    // Crisp pixel checkmark + sparkle
    px(ctx, bx - 3, by - 1, 2, 2, "#FFFFFF");
    px(ctx, bx - 1, by, 2, 2, "#FFFFFF");
    px(ctx, bx + 1, by - 3, 2, 4, "#FFFFFF");
    if (Math.floor(timeSec * 8) % 2 === 0) {
      px(ctx, bx - 9, by - 9, 2, 2, "#FEF08A");
      px(ctx, bx + 8, by - 8, 2, 2, "#FEF08A");
    }
    return;
  }

  if (npc.state === "leaving_sad") {
    px(ctx, bx - 7, by - 7, 14, 12, OUTLINE);
    px(ctx, bx - 6, by - 6, 12, 10, "#DC2626");
    px(ctx, bx - 2, by + 5, 4, 2, OUTLINE);
    // Pixel angry cross-vein mark
    px(ctx, bx - 3, by - 4, 2, 2, "#FEF08A");
    px(ctx, bx + 1, by - 4, 2, 2, "#FEF08A");
    px(ctx, bx - 1, by - 2, 2, 2, "#FEF08A");
    px(ctx, bx - 3, by, 2, 2, "#FEF08A");
    px(ctx, bx + 1, by, 2, 2, "#FEF08A");
    return;
  }

  if (npc.state !== "waiting") return;

  const isEmergency = npc.scenario.isEmergencyScenario;
  const isRoute = npc.scenario.kind === "route_question";

  px(ctx, bx - 9, by - 8, 18, 13, OUTLINE);
  px(
    ctx,
    bx - 8,
    by - 7,
    16,
    11,
    isEmergency ? "#DC2626" : isRoute ? "#FACC15" : "#38BDF8"
  );
  px(ctx, bx - 2, by + 5, 4, 2, OUTLINE);

  ctx.fillStyle = isEmergency ? "#FFFFFF" : OUTLINE;
  ctx.font = "bold 8px monospace";
  ctx.textAlign = "center";
  ctx.fillText(isRoute ? "!" : "...", bx, by + 1);

  // Patience bar underneath bubble
  const pct = Math.max(0, Math.min(1, npc.patience / npc.maxPatience));
  px(ctx, bx - 10, by + 8, 20, 3, OUTLINE);
  px(
    ctx,
    bx - 9,
    by + 9,
    Math.round(18 * pct),
    1,
    pct > 0.5 ? "#4ADE80" : pct > 0.25 ? "#FACC15" : "#EF4444"
  );
}

/**
 * Layer 4 (Parallax 1.25): Cinematic dark foreground silhouettes at bottom edge.
 */
function drawForegroundSilhouette(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  camX: number
) {
  const fx = -Math.round(camX * 1.25);
  for (let i = 0; i < 7; i++) {
    const bx = i * 168 + fx;
    // Low foreground concrete barrier & stanchion silhouette
    px(ctx, bx, vh - 12, 58, 14, "#0A0E19");
    px(ctx, bx + 2, vh - 12, 54, 2, "#172033");
    px(ctx, bx + 58, vh - 7, 42, 9, "#070A12");
    // Occasional foreground stanchion post silhouette
    if (i % 2 === 0) {
      px(ctx, bx + 18, vh - 24, 5, 14, "#0A0E19");
      px(ctx, bx + 19, vh - 24, 2, 12, "#162033");
    }
  }
}

export function IsometricPixelCanvas({
  paused,
  incidentActive,
  shiftProgress,
  energy,
  joystickVectorRef,
  npcsRef,
  feedbacksRef,
  playerPosRef,
  playerAnchorRef,
  onNearbyTargetChange,
  onDrainEnergy,
  onNpcExpired,
  onTriggerActionKey,
}: SideScrollPixelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const pausedRef = useRef(paused);
  const incidentRef = useRef(incidentActive);
  const shiftProgressRef = useRef(shiftProgress);
  const energyRef = useRef(energy);
  const onNearbyRef = useRef(onNearbyTargetChange);
  const onDrainRef = useRef(onDrainEnergy);
  const onExpiredRef = useRef(onNpcExpired);
  const onActionKeyRef = useRef(onTriggerActionKey);

  pausedRef.current = paused;
  incidentRef.current = incidentActive;
  shiftProgressRef.current = shiftProgress;
  energyRef.current = energy;
  onNearbyRef.current = onNearbyTargetChange;
  onDrainRef.current = onDrainEnergy;
  onExpiredRef.current = onNpcExpired;
  onActionKeyRef.current = onTriggerActionKey;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(
          k
        )
      ) {
        keysRef.current.add(k);
      }
      if ((k === "e" || k === " ") && !pausedRef.current) {
        e.preventDefault();
        onActionKeyRef.current();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const displayCtx = canvas.getContext("2d");
    if (!displayCtx) return;

    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement("canvas");
    }
    const offscreen = offscreenRef.current;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;

    const buses: SidePixelBus[] = [
      {
        x: -120,
        speed: 74,
        curSpeed: 74,
        code: "K1",
        color: "#D62126",
        stopX: 152,
        dwellTimer: 0,
        hasStopped: false,
      },
      {
        x: 380,
        speed: 66,
        curSpeed: 66,
        code: "6A",
        color: "#1BAC47",
        stopX: 488,
        dwellTimer: 0,
        hasStopped: true,
      },
    ];
    let busPresetIdx = 2;

    const sprites = createGameSpriteBank();

    let rafId = 0;
    let lastTs = performance.now();
    let walkPhase = 0;
    let idleSinceSec = 0;
    let lastTargetKey = "";
    let drainAccumulator = 0;
    let camX = 140;

    const syncSize = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      canvas.width = w;
      canvas.height = h;
      displayCtx.imageSmoothingEnabled = false;

      // Exact 1:1 square pixel buffer: 480x270 on 16:9 desktop, 270px-wide 1:1 on portrait mobile!
      let vw: number;
      let vh: number;
      if (h > w) {
        vw = 270;
        vh = Math.max(BASE_VIRTUAL_H, Math.round((h / w) * vw));
      } else {
        vh = BASE_VIRTUAL_H;
        vw = Math.max(360, Math.round((w / h) * vh));
      }
      if (offscreen.width !== vw || offscreen.height !== vh) {
        offscreen.width = vw;
        offscreen.height = vh;
      }
      ctx.imageSmoothingEnabled = false;
    };

    syncSize();
    window.addEventListener("resize", syncSize);

    const frame = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;
      const timeSec = now / 1000;

      const vw = offscreen.width;
      const vh = offscreen.height;
      ctx.imageSmoothingEnabled = false;

      // 1. Update simulation
      let playerMoving = false;
      const p = playerPosRef.current;

      if (!pausedRef.current) {
        let ix = joystickVectorRef.current.x;
        const keys = keysRef.current;
        if (keys.has("a") || keys.has("arrowleft")) ix -= 1;
        if (keys.has("d") || keys.has("arrowright")) ix += 1;

        p.gy = GROUND_Y;
        if (Math.abs(ix) > 0.1) {
          const dir = ix > 0 ? 1 : -1;
          const speedX = energyRef.current <= 8 ? 64 : 126;
          p.gx = Math.max(
            WALK_MIN_X,
            Math.min(WALK_MAX_X, p.gx + dir * speedX * dt)
          );
          p.facing = dir;
          walkPhase += dt;
          playerMoving = true;

          drainAccumulator += dt * 1.3;
          if (drainAccumulator >= 1) {
            const drop = Math.floor(drainAccumulator);
            drainAccumulator -= drop;
            onDrainRef.current(drop);
          }
        }

        // Update TransJakarta buses with realistic smooth braking into doors & departing
        for (const bus of buses) {
          if (bus.dwellTimer > 0) {
            bus.curSpeed = 0;
            bus.dwellTimer -= dt;
          } else {
            const distToStop = bus.stopX - bus.x;
            const targetSpd =
              !bus.hasStopped && distToStop > 0 && distToStop < 75
                ? Math.max(14, (distToStop / 75) * bus.speed)
                : bus.speed;
            bus.curSpeed += (targetSpd - bus.curSpeed) * Math.min(1, dt * 4.5);
            bus.x += bus.curSpeed * dt;

            if (!bus.hasStopped && bus.x >= bus.stopX) {
              bus.hasStopped = true;
              bus.curSpeed = 0;
              bus.dwellTimer = 3.6;
            }
            if (bus.x > WORLD_WIDTH + 110) {
              const preset = BUS_PRESETS[busPresetIdx % BUS_PRESETS.length];
              busPresetIdx++;
              bus.x = -160;
              bus.code = preset.code;
              bus.color = preset.color;
              bus.stopX = preset.stopX;
              bus.hasStopped = false;
              bus.dwellTimer = 0;
              bus.curSpeed = bus.speed;
            }
          }
        }

        // Update NPCs along platform ground
        const npcs = npcsRef.current;
        for (let i = npcs.length - 1; i >= 0; i--) {
          const npc = npcs[i];
          npc.gy = GROUND_Y;
          if (npc.state === "entering") {
            const dx = npc.targetGx - npc.gx;
            if (Math.abs(dx) < 3) {
              npc.gx = npc.targetGx;
              npc.state = "waiting";
            } else {
              npc.gx += Math.sign(dx) * 68 * dt;
              npc.walkPhase += dt;
            }
          } else if (npc.state === "waiting") {
            npc.patience -= dt * (incidentRef.current ? 3.2 : 2.1);
            if (npc.patience <= 0) {
              npc.state = "leaving_sad";
              npc.targetGx = 28;
              onExpiredRef.current(npc);
            }
          } else {
            const dx = npc.targetGx - npc.gx;
            if (Math.abs(dx) < 4) {
              npcs.splice(i, 1);
            } else {
              npc.gx += Math.sign(dx) * 86 * dt;
              npc.walkPhase += dt;
            }
          }
        }

        // Update floating feedback
        const fbs = feedbacksRef.current;
        for (let i = fbs.length - 1; i >= 0; i--) {
          fbs[i].age += dt;
          if (fbs[i].age > 1.7) fbs.splice(i, 1);
        }

        // Horizontal proximity detection (NPC -> Coffee -> Cat -> Door)
        let bestTarget: NearbyTarget = null;
        let bestDist = 34;

        for (const npc of npcs) {
          if (npc.state !== "waiting") continue;
          const d = Math.abs(npc.gx - p.gx);
          if (d < bestDist) {
            bestDist = d;
            bestTarget = { type: "npc", npc };
          }
        }
        if (!bestTarget && Math.abs(COFFEE_DESK_POS.gx - p.gx) < 38) {
          bestTarget = { type: "coffee" };
        }
        if (!bestTarget) {
          for (const cat of HALTE_CATS) {
            if (Math.abs(cat.x - p.gx) < 26) {
              bestTarget = {
                type: "cat",
                catName: cat.name,
                gx: cat.x,
                gy: cat.y,
              };
              break;
            }
          }
        }
        if (!bestTarget) {
          for (const door of PLATFORM_DOORS) {
            if (Math.abs(door.gx - p.gx) < 30) {
              bestTarget = { type: "door", doorLabel: door.label };
              break;
            }
          }
        }

        const nextKey =
          bestTarget?.type === "npc"
            ? `npc:${bestTarget.npc.id}`
            : bestTarget?.type === "cat"
              ? `cat:${bestTarget.catName}`
              : bestTarget?.type === "door"
                ? `door:${bestTarget.doorLabel}`
                : bestTarget?.type ?? "none";
        if (nextKey !== lastTargetKey) {
          lastTargetKey = nextKey;
          onNearbyRef.current(bestTarget);
        }
      }

      // Smooth horizontal camera following player inside world bounds
      const maxCam = Math.max(0, WORLD_WIDTH - vw);
      const targetCam = Math.max(0, Math.min(maxCam, p.gx - vw / 2));
      camX += (targetCam - camX) * Math.min(1, dt * 8);

      // Vertical framing offset so mobile portrait centers halte cleanly between top HUD & bottom touch bar
      const yShift = Math.max(0, Math.round((vh - BASE_VIRTUAL_H) * 0.44));

      // Report live player head screen coordinates (%) for Floating Arc Selection Wheel!
      if (playerAnchorRef) {
        const headScreenX = ((p.gx - camX) / vw) * 100;
        const headScreenY = ((p.gy + yShift - 64) / vh) * 100;
        playerAnchorRef.current = {
          xPct: Math.max(22, Math.min(78, headScreenX)),
          yPct: Math.max(28, Math.min(68, headScreenY)),
        };
      }

      if (playerMoving) {
        idleSinceSec = timeSec;
      }

      // --- RENDER PIPELINE ---
      ctx.save();
      ctx.fillStyle = "#090D1C";
      ctx.fillRect(0, 0, vw, vh);

      // Layer 1: Real PixelLab Jakarta Night Skyline + MONAS Panorama Sprite
      drawNightSkyAndSkyline(
        ctx,
        vw,
        yShift,
        camX,
        timeSec,
        shiftProgressRef.current,
        incidentRef.current,
        sprites.bgNight
      );

      ctx.translate(0, yShift);

      // Layer 2 & 3: Busway, Animated Night TJ Bus Sprite, Halte Interior & Warm Volumetric Lighting
      drawAtmosphericHalte(
        ctx,
        vw,
        vh - yShift,
        camX,
        buses,
        timeSec,
        incidentRef.current,
        sprites.busTj
      );

      // Entities: Halte Cat Sprites -> Jakarta Commuter NPC Sprites -> Pramusapa 8-Frame Animated Sprite
      for (const cat of HALTE_CATS) {
        const nearCat = Math.abs(cat.x - p.gx) < 26;
        drawPixelCat(ctx, cat, camX, timeSec, nearCat, sprites.catHalte);
      }

      for (const npc of npcsRef.current) {
        const nearNpc =
          npc.state === "waiting" && Math.abs(npc.gx - p.gx) < 34;
        const npcFacing =
          npc.state === "waiting"
            ? p.gx >= npc.gx
              ? 1
              : -1
            : npc.targetGx >= npc.gx
              ? 1
              : -1;
        const sx = Math.round(npc.gx - camX);
        const sy = Math.round(npc.gy);

        // Soft dark oval ground shadow + focus highlight
        ctx.save();
        ctx.fillStyle = "rgba(5, 7, 15, 0.56)";
        ctx.beginPath();
        ctx.ellipse(sx, sy, 11, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (nearNpc) {
          px(ctx, sx - 10, sy - 1, 20, 2, "rgba(250, 204, 21, 0.7)");
        }

        const archetype = getNpcArchetype(npc);
        const npcSprite = sprites.npcs[archetype];
        const npcHop =
          npc.state !== "waiting"
            ? Math.abs(Math.round(Math.sin(npc.walkPhase * 12) * 2))
            : Math.floor(timeSec * 1.4 + npc.gx) % 2 === 1
              ? 1
              : 0;
        const drewNpc = drawGroundedSprite(
          ctx,
          npcSprite,
          sx,
          sy - npcHop,
          npcFacing < 0
        );
        if (!drewNpc) {
          drawJakartaCommuterSprite(ctx, sx, sy, npc, npcFacing, nearNpc, timeSec);
        }
        drawNpcEmotionBubble(ctx, sx, sy, npc, timeSec);
      }

      // Render Real 8-Frame Animated Pramusapa TransJakarta Officer Sprite!
      const pxScreen = Math.round(p.gx - camX);
      const pyScreen = Math.round(p.gy);
      ctx.save();
      ctx.fillStyle = "rgba(5, 7, 15, 0.6)";
      ctx.beginPath();
      ctx.ellipse(pxScreen, pyScreen, 12, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      px(ctx, pxScreen - 9, pyScreen - 1, 18, 2, "rgba(250, 204, 21, 0.42)");

      let drewPlayer = false;
      if (playerMoving) {
        const frameIdx = Math.floor(walkPhase * 11) % sprites.pramusapaWalk.length;
        const walkEntry = sprites.pramusapaWalk[frameIdx];
        drewPlayer = drawGroundedSprite(
          ctx,
          walkEntry,
          pxScreen,
          pyScreen,
          p.facing < 0
        );
      } else {
        // Turn gently to friendly front-facing greeting pose after standing idle > 0.55s
        const idleBreathe = Math.floor(timeSec * 1.8) % 2 === 1 ? 1 : 0;
        const idleEntry =
          timeSec - idleSinceSec > 0.55
            ? sprites.pramusapaIdleFront
            : p.facing < 0
              ? sprites.pramusapaIdleWest
              : sprites.pramusapaIdleEast;
        drewPlayer = drawGroundedSprite(
          ctx,
          idleEntry,
          pxScreen,
          pyScreen - idleBreathe,
          false
        );
      }
      if (!drewPlayer) {
        drawPramusapaOfficerSprite(ctx, pxScreen, pyScreen, {
          facing: p.facing,
          walkPhase,
          moving: playerMoving,
          timeSec,
        });
      }

      // Floating Pixel Feedback Popups (+140 POIN, SALAH! -50 POIN, KOPI +45⚡)
      for (const fb of feedbacksRef.current) {
        const fx = Math.round(fb.gx - camX);
        const fy = Math.round(fb.gy - 68 - fb.age * 22);
        const alpha = Math.max(0, 1 - fb.age / 1.7);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = "bold 8px monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "#05070D";
        ctx.fillText(fb.text, fx + 1, fy + 1);
        ctx.fillStyle = fb.color;
        ctx.fillText(fb.text, fx, fy);
        ctx.restore();
      }

      // Layer 4: Foreground Silhouettes
      drawForegroundSilhouette(ctx, vw, vh - yShift, camX);
      ctx.restore();

      // Blit crisp nearest-neighbor pixel buffer onto display canvas
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.clearRect(0, 0, canvas.width, canvas.height);
      displayCtx.drawImage(
        offscreen,
        0,
        0,
        vw,
        vh,
        0,
        0,
        canvas.width,
        canvas.height
      );

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", syncSize);
    };
  }, [joystickVectorRef, npcsRef, feedbacksRef, playerPosRef, playerAnchorRef]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block touch-none select-none pixel-art"
    />
  );
}
