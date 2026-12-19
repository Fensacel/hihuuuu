/**
 * Procedural Crisp Pixel Sprites for Jakarta Night Traffic, Halte Checkpoints,
 * Stalled TJ Bus / Roadwork Barricades, Detour Gate & Airhorn Shockwaves.
 */

import { project } from "./roadProjector.js";

const OUTLINE = "#0D1120";

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

function drawGlow(ctx, cx, cy, r, c0, c1) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
  g.addColorStop(0, c0);
  g.addColorStop(0.5, c1);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Motor Penerobos Busway — panics with blinking right turn signal when honked!
 */
export function drawMotoSprite(ctx, entity, cameraX, timeSec) {
  const pt = project(entity.worldX, 0, entity.z, cameraX);
  const s = pt.scale;
  const w = s * 0.42;
  const h = s * 0.85;
  if (w < 3) return;

  const x = pt.x - w / 2;
  const y = pt.y - h;
  const u = Math.max(1, w / 10);

  // Ground shadow
  px(ctx, x - u, pt.y - u * 0.8, w + u * 2, u * 1.4, "rgba(5,7,15,0.65)");

  // Rear tire
  px(ctx, x + w * 0.36, pt.y - h * 0.36, w * 0.28, h * 0.36, OUTLINE);
  px(ctx, x + w * 0.42, pt.y - h * 0.3, w * 0.16, h * 0.25, "#334155");

  // Scooter body / fender
  px(ctx, x + w * 0.2, y + h * 0.42, w * 0.6, h * 0.34, OUTLINE);
  px(ctx, x + w * 0.25, y + h * 0.46, w * 0.5, h * 0.26, entity.color || "#B91C1C");

  // Glowing red taillight
  const tailX = x + w * 0.38;
  const tailY = y + h * 0.52;
  px(ctx, tailX, tailY, w * 0.24, h * 0.1, "#EF4444");
  drawGlow(ctx, tailX + w * 0.12, tailY + h * 0.05, Math.max(4, w * 0.65), "rgba(239,68,68,0.45)", "rgba(239,68,68,0.12)");

  // Rider torso (ojol green or casual dark jacket) & helmet
  px(ctx, x + w * 0.15, y + h * 0.18, w * 0.7, h * 0.3, OUTLINE);
  px(ctx, x + w * 0.21, y + h * 0.21, w * 0.58, h * 0.24, entity.riderColor || "#166534");
  if (entity.riderColor === "#166534") {
    px(ctx, x + w * 0.24, y + h * 0.3, w * 0.52, h * 0.05, "#4ADE80");
  }
  // Helmet
  px(ctx, x + w * 0.24, y, w * 0.52, h * 0.22, OUTLINE);
  px(ctx, x + w * 0.3, y + u * 0.6, w * 0.4, h * 0.15, "#E2E8F0");

  // Panicking right turn signal & sweat/alert spark!
  if (entity.panicking) {
    const blink = Math.floor(timeSec * 14) % 2 === 0;
    if (blink) {
      px(ctx, x + w * 0.76, y + h * 0.52, w * 0.22, h * 0.1, "#FACC15");
      drawGlow(ctx, x + w * 0.85, y + h * 0.57, Math.max(5, w * 0.7), "rgba(250,204,21,0.7)", "rgba(245,158,11,0.2)");
    }
    if (w >= 9) {
      ctx.fillStyle = "#FEF08A";
      ctx.font = `bold ${Math.max(7, Math.round(w * 0.45))}px monospace`;
      ctx.textAlign = "center";
      ctx.fillText("!", pt.x, y - 3);
    }
  }
}

/**
 * Mobil Pribadi (Jakarta night MPV/sedan)
 */
export function drawCarSprite(ctx, entity, cameraX) {
  const pt = project(entity.worldX, 0, entity.z, cameraX);
  const s = pt.scale;
  const w = s * 0.74;
  const h = s * 0.62;
  if (w < 4) return;

  const x = pt.x - w / 2;
  const y = pt.y - h;

  // Ground shadow
  px(ctx, x - 2, pt.y - 2, w + 4, Math.max(2, h * 0.12), "rgba(5,7,15,0.7)");

  // Tires
  px(ctx, x + w * 0.08, pt.y - h * 0.22, w * 0.18, h * 0.22, "#0B0F1A");
  px(ctx, x + w * 0.74, pt.y - h * 0.22, w * 0.18, h * 0.22, "#0B0F1A");

  // Lower car body
  px(ctx, x, y + h * 0.34, w, h * 0.52, OUTLINE);
  px(ctx, x + 1, y + h * 0.38, w - 2, h * 0.44, entity.color || "#334155");
  // Bumper strip
  px(ctx, x + 2, y + h * 0.72, w - 4, h * 0.1, "#1E293B");
  // License plate
  px(ctx, x + w * 0.4, y + h * 0.62, w * 0.2, h * 0.12, "#F8FAFC");

  // Upper cabin & tinted rear windshield
  px(ctx, x + w * 0.12, y, w * 0.76, h * 0.38, OUTLINE);
  px(ctx, x + w * 0.16, y + 1, w * 0.68, h * 0.33, entity.color || "#334155");
  px(ctx, x + w * 0.2, y + h * 0.08, w * 0.6, h * 0.22, "#0F172A");
  px(ctx, x + w * 0.24, y + h * 0.1, w * 0.14, h * 0.14, "#334155");

  // Twin glowing red taillights
  px(ctx, x + w * 0.06, y + h * 0.46, w * 0.18, h * 0.12, "#EF4444");
  px(ctx, x + w * 0.76, y + h * 0.46, w * 0.18, h * 0.12, "#EF4444");
  drawGlow(ctx, x + w * 0.15, y + h * 0.52, Math.max(4, w * 0.32), "rgba(239,68,68,0.45)", "rgba(239,68,68,0.12)");
  drawGlow(ctx, x + w * 0.85, y + h * 0.52, Math.max(4, w * 0.32), "rgba(239,68,68,0.45)", "rgba(239,68,68,0.12)");
}

/**
 * Angkot Ngetem Jakarta — blue-teal minivan with yellow roof & blinking hazard lights!
 */
export function drawAngkotSprite(ctx, entity, cameraX, timeSec) {
  const pt = project(entity.worldX, 0, entity.z, cameraX);
  const s = pt.scale;
  const w = s * 0.72;
  const h = s * 0.76;
  if (w < 4) return;

  const x = pt.x - w / 2;
  const y = pt.y - h;

  px(ctx, x - 2, pt.y - 2, w + 4, Math.max(2, h * 0.1), "rgba(5,7,15,0.72)");
  px(ctx, x + w * 0.08, pt.y - h * 0.18, w * 0.18, h * 0.18, "#0B0F1A");
  px(ctx, x + w * 0.74, pt.y - h * 0.18, w * 0.18, h * 0.18, "#0B0F1A");

  // Tall boxy angkot silhouette
  px(ctx, x, y, w, h * 0.86, OUTLINE);
  px(ctx, x + 1, y + 1, w - 2, h * 0.14, "#EAB308"); // yellow/cream roof strip
  px(ctx, x + 1, y + h * 0.15, w - 2, h * 0.68, "#0284C7"); // iconic Mikrolet blue
  px(ctx, x + 2, y + h * 0.52, w - 4, h * 0.08, "#F8FAFC"); // white stripe
  // Rear window
  px(ctx, x + w * 0.14, y + h * 0.2, w * 0.72, h * 0.26, "#0F172A");
  px(ctx, x + w * 0.4, y + h * 0.68, w * 0.2, h * 0.1, "#FACC15"); // yellow public plate

  // Red taillights
  px(ctx, x + w * 0.07, y + h * 0.62, w * 0.14, h * 0.1, "#EF4444");
  px(ctx, x + w * 0.79, y + h * 0.62, w * 0.14, h * 0.1, "#EF4444");

  // Blinking double hazard lights when stopped/ngetem!
  if (entity.hazardOn && Math.floor(timeSec * 8) % 2 === 0) {
    px(ctx, x + w * 0.04, y + h * 0.54, w * 0.16, h * 0.1, "#FACC15");
    px(ctx, x + w * 0.8, y + h * 0.54, w * 0.16, h * 0.1, "#FACC15");
    drawGlow(ctx, x + w * 0.12, y + h * 0.59, Math.max(5, w * 0.4), "rgba(250,204,21,0.75)", "rgba(245,158,11,0.22)");
    drawGlow(ctx, x + w * 0.88, y + h * 0.59, Math.max(5, w * 0.4), "rgba(250,204,21,0.75)", "rgba(245,158,11,0.22)");
  }
}

/**
 * Stalled TJ Bus blocking Lane 0 completely + orange safety cones
 */
export function drawStalledBusSprite(ctx, entity, cameraX, timeSec) {
  const pt = project(entity.worldX, 0, entity.z, cameraX);
  const s = pt.scale;
  const w = s * 0.88;
  const h = s * 1.15;
  if (w < 5) return;

  const x = pt.x - w / 2;
  const y = pt.y - h;

  px(ctx, x - 3, pt.y - 2, w + 6, Math.max(3, h * 0.08), "rgba(5,7,15,0.78)");

  // Tall TransJakarta bus rear silhouette
  px(ctx, x, y, w, h * 0.92, OUTLINE);
  px(ctx, x + 1, y + 1, w - 2, h * 0.48, "#CBD5E1"); // white upper
  px(ctx, x + 1, y + h * 0.49, w - 2, h * 0.4, "#163B8C"); // TJ blue lower
  px(ctx, x + 2, y + h * 0.56, w - 4, h * 0.06, "#F58220"); // orange accent
  // Rear windshield + dark engine vents
  px(ctx, x + w * 0.1, y + h * 0.12, w * 0.8, h * 0.28, "#0F172A");
  px(ctx, x + w * 0.18, y + h * 0.72, w * 0.64, h * 0.12, "#0F172A");

  // Blinking double hazard lights + red triangle warning sign
  const blink = Math.floor(timeSec * 7) % 2 === 0;
  px(ctx, x + w * 0.08, y + h * 0.66, w * 0.14, h * 0.08, blink ? "#FACC15" : "#991B1B");
  px(ctx, x + w * 0.78, y + h * 0.66, w * 0.14, h * 0.08, blink ? "#FACC15" : "#991B1B");
  if (blink) {
    drawGlow(ctx, x + w * 0.15, y + h * 0.7, Math.max(6, w * 0.42), "rgba(250,204,21,0.7)", "rgba(239,68,68,0.22)");
    drawGlow(ctx, x + w * 0.85, y + h * 0.7, Math.max(6, w * 0.42), "rgba(250,204,21,0.7)", "rgba(239,68,68,0.22)");
  }

  // Orange traffic cones placed behind the stalled bus
  for (const cx of [x + w * 0.2, x + w * 0.76]) {
    const cw = Math.max(2, w * 0.12);
    const ch = Math.max(3, h * 0.16);
    px(ctx, cx, pt.y - ch, cw, ch, "#F97316");
    px(ctx, cx, pt.y - ch * 0.55, cw, Math.max(1, ch * 0.22), "#F8FAFC");
  }
}

/**
 * Roadwork / Proyek Galian barricade with orange cones & flashing amber beacon
 */
export function drawRoadworkSprite(ctx, entity, cameraX, timeSec) {
  const pt = project(entity.worldX, 0, entity.z, cameraX);
  const s = pt.scale;
  const w = s * 0.84;
  const h = s * 0.44;
  if (w < 4) return;

  const x = pt.x - w / 2;
  const y = pt.y - h;

  px(ctx, x - 2, pt.y - 2, w + 4, Math.max(2, h * 0.14), "rgba(5,7,15,0.7)");

  // Striped red-white roadwork barrier
  px(ctx, x, y + h * 0.2, w, h * 0.46, OUTLINE);
  const stripes = 6;
  const sw = (w - 2) / stripes;
  for (let i = 0; i < stripes; i++) {
    px(ctx, x + 1 + i * sw, y + h * 0.24, sw + 0.5, h * 0.38, i % 2 === 0 ? "#F97316" : "#F8FAFC");
  }
  // Support legs
  px(ctx, x + w * 0.12, y + h * 0.66, w * 0.1, h * 0.34, "#334155");
  px(ctx, x + w * 0.78, y + h * 0.66, w * 0.1, h * 0.34, "#334155");

  // Flashing amber warning beacon on top
  const flash = Math.floor(timeSec * 9) % 2 === 0;
  px(ctx, pt.x - w * 0.08, y, w * 0.16, h * 0.22, flash ? "#FEF08A" : "#B45309");
  if (flash) {
    drawGlow(ctx, pt.x, y + h * 0.1, Math.max(6, w * 0.55), "rgba(250,204,21,0.75)", "rgba(249,115,22,0.22)");
  }
}

/**
 * Detour Gate Barricade blocking Lanes 0 & 1 with glowing right arrows >>> DETOUR >>>
 */
export function drawDetourGateSprite(ctx, entity, cameraX, timeSec) {
  const pLeft = project(-2.0, 0, entity.z, cameraX);
  const pMid = project(0.0, 0, entity.z, cameraX);
  const pRight = project(2.0, 0, entity.z, cameraX);
  const s = pMid.scale;
  const h = s * 0.72;
  if (h < 4) return;

  const y = pMid.y - h;
  const blockW = pMid.x - pLeft.x;

  // Full barricade wall blocking Lanes 0 & 1
  px(ctx, pLeft.x, y, blockW, h, OUTLINE);
  const stripes = 8;
  const sw = blockW / stripes;
  for (let i = 0; i < stripes; i++) {
    px(ctx, pLeft.x + i * sw, y + 1, sw + 0.5, h * 0.58, i % 2 === 0 ? "#DC2626" : "#FACC15");
  }
  px(ctx, pLeft.x + 2, y + h * 0.62, blockW - 4, h * 0.32, "#0F172A");

  // Flashing directional chevrons pointing to open right lanes (Lanes 2 & 3)
  const flash = Math.floor(timeSec * 8) % 2 === 0;
  if (blockW >= 24) {
    ctx.fillStyle = flash ? "#FEF08A" : "#F59E0B";
    ctx.font = `bold ${Math.max(7, Math.min(13, Math.round(h * 0.34)))}px monospace`;
    ctx.textAlign = "center";
    ctx.fillText("DETOUR >>>", pLeft.x + blockW * 0.5, y + h * 0.88);
  }

  // Glowing green-cyan open detour zone on Lanes 2 & 3!
  const openW = pRight.x - pMid.x;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = flash ? "rgba(74, 222, 128, 0.26)" : "rgba(56, 189, 248, 0.16)";
  ctx.fillRect(pMid.x, pMid.y - Math.max(3, h * 0.2), openW, Math.max(3, h * 0.2));
  ctx.restore();
}

/**
 * Halte TransJakarta Checkpoint on left side of Lane 0 + Glowing Pick-Up Boarding Zone!
 */
export function drawHalteCheckpointSprite(ctx, halte, cameraX, timeSec) {
  const pRoadL = project(-2.02, 0, halte.z, cameraX);
  const pRoadR = project(-1.05, 0, halte.z, cameraX);
  const pZoneFarL = project(-2.02, 0, halte.z + 3.2, cameraX);
  const pZoneFarR = project(-1.05, 0, halte.z + 3.2, cameraX);
  const s = pRoadL.scale;
  if (s < 3.5) return;

  // 1. Glowing emerald/white boarding stop zone painted on Lane 0 asphalt!
  const pulse = 0.25 + 0.16 * Math.sin(timeSec * 7);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = halte.served
    ? "rgba(74, 222, 128, 0.45)"
    : `rgba(74, 222, 128, ${pulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.moveTo(pZoneFarL.x, pZoneFarL.y);
  ctx.lineTo(pZoneFarR.x, pZoneFarR.y);
  ctx.lineTo(pRoadR.x, pRoadR.y);
  ctx.lineTo(pRoadL.x, pRoadL.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp white stop line at front of boarding zone
  px(ctx, pRoadL.x, pRoadL.y - 2, pRoadR.x - pRoadL.x, Math.max(1, s * 0.05), "#F8FAFC");

  // 2. Elevated Halte TransJakarta Station Structure on left of Lane 0 (worldX = -2.05 .. -3.3)
  const bW = s * 1.15;
  const bH = s * 1.55;
  const bx = pRoadL.x - bW;
  const by = pRoadL.y - bH;

  // Platform concrete base
  px(ctx, bx, pRoadL.y - bH * 0.26, bW, bH * 0.26, OUTLINE);
  px(ctx, bx + 1, pRoadL.y - bH * 0.24, bW - 2, bH * 0.22, "#334155");
  px(ctx, bx + bW - Math.max(2, bW * 0.12), pRoadL.y - bH * 0.26, Math.max(2, bW * 0.12), bH * 0.08, "#FACC15");

  // Warm illuminated glass interior + waiting commuter silhouettes!
  px(ctx, bx + bW * 0.08, by + bH * 0.24, bW * 0.86, bH * 0.5, "#0F172A");
  px(ctx, bx + bW * 0.12, by + bH * 0.28, bW * 0.78, bH * 0.44, "#FDE68A");
  if (!halte.served) {
    // Waiting commuters silhouettes inside warm halte
    for (let c = 0; c < 3; c++) {
      const cx = bx + bW * (0.24 + c * 0.2);
      px(ctx, cx, by + bH * 0.48, Math.max(2, bW * 0.1), bH * 0.24, "#1E293B");
      px(ctx, cx + 1, by + bH * 0.4, Math.max(2, bW * 0.08), bH * 0.09, "#1E293B");
    }
  }

  // Iconic TIJE Blue + Orange Canopy Roof
  px(ctx, bx - bW * 0.06, by, bW * 1.16, bH * 0.26, OUTLINE);
  px(ctx, bx - bW * 0.04, by + 1, bW * 1.12, bH * 0.16, "#143678");
  px(ctx, bx - bW * 0.04, by + bH * 0.17, bW * 1.12, bH * 0.07, "#F58220");

  // Warm halte interior glow
  drawGlow(
    ctx,
    bx + bW * 0.55,
    by + bH * 0.5,
    Math.max(8, bW * 0.9),
    "rgba(254, 240, 138, 0.34)",
    "rgba(245, 158, 11, 0.10)"
  );

  // Illuminated Halte Name Signboard
  if (bW >= 24) {
    const fs = Math.max(6, Math.min(10, Math.round(bW * 0.14)));
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${fs}px monospace`;
    ctx.textAlign = "center";
    ctx.fillText(halte.name.toUpperCase(), bx + bW * 0.52, by + bH * 0.14);
  }
}

/**
 * Expanding Pixel Soundwave Rings when Airhorn is fired!
 */
export function drawHornShockwave(ctx, hornVisualTimer) {
  if (hornVisualTimer <= 0) return;
  const progress = 1 - hornVisualTimer / 0.55;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let ring = 0; ring < 2; ring++) {
    const p = Math.min(1, progress + ring * 0.18);
    const radius = 18 + p * 120;
    const alpha = Math.max(0, (1 - p) * 0.65);
    ctx.strokeStyle =
      ring === 0
        ? `rgba(250, 204, 21, ${alpha.toFixed(2)})`
        : `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(240, 188, radius, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}
