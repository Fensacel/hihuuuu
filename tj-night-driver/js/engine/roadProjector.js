/**
 * Pseudo-3D Perspective Road Projector & Atmospheric Jakarta Night Environment
 * Internal virtual resolution: 480 x 270 (16:9), crisp nearest-neighbor pixel rendering.
 */

export const CANVAS_W = 480;
export const CANVAS_H = 270;
export const HORIZON_Y = 108;
export const CAMERA_H = 1.65;
export const FOCAL_LENGTH = 178;
export const MAX_Z = 62;

const STARS = [
  [18, 12, 1, 0.2], [52, 22, 2, 1.4], [88, 15, 1, 2.3], [124, 30, 1, 0.7],
  [162, 14, 2, 1.9], [202, 26, 1, 2.8], [244, 11, 1, 0.4], [286, 20, 2, 1.5],
  [326, 28, 1, 2.6], [364, 13, 1, 0.9], [404, 24, 2, 2.1], [448, 16, 1, 1.3],
  [36, 42, 1, 1.7], [108, 48, 1, 2.4], [186, 40, 1, 0.6], [268, 45, 1, 1.8],
  [346, 39, 1, 2.9], [428, 44, 1, 1.1],
];

const SKYLINE = [
  [0, 56, 24, 54], [26, 44, 28, 66], [58, 62, 22, 48], [84, 36, 30, 74],
  [118, 52, 24, 58], [146, 66, 20, 44], [170, 42, 28, 68], [204, 58, 22, 52],
  [254, 34, 32, 76], [290, 48, 26, 62], [320, 60, 22, 50], [346, 38, 30, 72],
  [380, 54, 24, 56], [408, 44, 28, 66], [440, 62, 24, 48], [468, 46, 28, 64],
  [500, 58, 26, 52], [530, 40, 28, 70],
];

export function project(worldX, worldY, z, cameraX) {
  const safeZ = Math.max(0.25, z);
  const scale = FOCAL_LENGTH / safeZ;
  const x = CANVAS_W * 0.5 + (worldX - cameraX) * scale;
  const y = HORIZON_Y + (CAMERA_H - worldY) * (scale * 0.58);
  return { x, y, scale };
}

function drawRadialGlow(ctx, cx, cy, rInner, rOuter, c0, c1) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
  grad.addColorStop(0, c0);
  grad.addColorStop(0.45, c1);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawNightSkyAndSkyline(ctx, state) {
  const { playerX, timeSec, rainIntensity, detourWarningTimer } = state;
  const isAlert = detourWarningTimer > 0;

  // 1. Dithered deep Jakarta night sky (#080C1A -> #16203D -> #252E52)
  const bands = isAlert
    ? ["#0B0714", "#170D22", "#26142E", "#381B38", "#4D263C"]
    : ["#080C1A", "#0E152B", "#16203D", "#1E2849", "#252E52"];
  const bandH = Math.ceil((HORIZON_Y + 4) / bands.length);

  for (let i = 0; i < bands.length; i++) {
    const y0 = i * bandH;
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, y0, CANVAS_W, bandH + 1);
    if (i < bands.length - 1) {
      ctx.fillStyle = bands[i + 1];
      const seamY = y0 + bandH - 3;
      for (let x = 0; x < CANVAS_W; x += 4) {
        ctx.fillRect(x, seamY, 2, 1);
        ctx.fillRect(x + 2, seamY + 2, 2, 1);
      }
    }
  }

  // 2. Twinkling pixel stars (fade gently during heavy rain)
  if (rainIntensity < 0.75) {
    const starAlpha = 1 - rainIntensity * 0.85;
    for (const [sx, sy, sz, ph] of STARS) {
      const tw = Math.sin(timeSec * 2.5 + ph);
      if (tw < -0.5) continue;
      ctx.fillStyle =
        tw > 0.35
          ? `rgba(254, 240, 138, ${starAlpha.toFixed(2)})`
          : `rgba(148, 163, 184, ${(starAlpha * 0.8).toFixed(2)})`;
      ctx.fillRect(Math.round(sx - playerX * 2.5), sy, sz, sz);
    }
  }

  // 3. Crescent moon in upper right sky
  const moonX = Math.round(408 - playerX * 3);
  ctx.fillStyle = "#FEF08A";
  ctx.fillRect(moonX, 18, 9, 9);
  ctx.fillRect(moonX + 1, 17, 7, 11);
  ctx.fillStyle = bands[0];
  ctx.fillRect(moonX + 3, 17, 7, 9);

  // 4. Warm golden Jakarta city glow along horizon
  drawRadialGlow(
    ctx,
    CANVAS_W * 0.5 - playerX * 10,
    HORIZON_Y + 2,
    10,
    185,
    isAlert ? "rgba(239, 68, 68, 0.24)" : "rgba(245, 179, 66, 0.20)",
    isAlert ? "rgba(185, 28, 28, 0.08)" : "rgba(217, 119, 6, 0.06)"
  );

  // 5. Parallax Sudirman / Kuningan Skyscrapers + Iconic MONAS Silhouette
  const skyShift = Math.round(-playerX * 14);
  for (const [bx, topY, bw, bh] of SKYLINE) {
    const drawX = bx + skyShift - 36;
    if (drawX + bw < -4 || drawX > CANVAS_W + 4) continue;
    ctx.fillStyle = "#0F162B";
    ctx.fillRect(drawX, topY, bw, bh);
    ctx.fillStyle = "#192342";
    ctx.fillRect(drawX, topY, 2, bh);

    // Warm yellow/amber lit office windows
    for (let wy = topY + 5; wy < HORIZON_Y - 4; wy += 5) {
      for (let wx = drawX + 4; wx < drawX + bw - 4; wx += 4) {
        const h = (wx * 17 + wy * 11) % 13;
        if (h === 1 || h === 5 || h === 9) {
          ctx.fillStyle = h === 1 ? "#FEF08A" : "#F59E0B";
          ctx.fillRect(wx, wy, 2, 2);
        } else if (h === 7) {
          ctx.fillStyle = "#38BDF8";
          ctx.fillRect(wx, wy, 2, 1);
        }
      }
    }
    if (bh >= 68 && Math.floor(timeSec * 2 + bx) % 2 === 0) {
      ctx.fillStyle = "#EF4444";
      ctx.fillRect(drawX + Math.floor(bw / 2), topY - 3, 2, 3);
    }
  }

  // Iconic MONAS monument silhouette in center-mid skyline
  const monasX = 236 + skyShift;
  ctx.fillStyle = "#141D38";
  ctx.fillRect(monasX - 8, HORIZON_Y - 8, 16, 8);
  ctx.fillRect(monasX - 5, HORIZON_Y - 12, 10, 4);
  ctx.fillRect(monasX - 2, HORIZON_Y - 56, 4, 44);
  ctx.fillRect(monasX - 4, HORIZON_Y - 59, 8, 3);
  ctx.fillStyle = "#FACC15";
  ctx.fillRect(monasX - 1, HORIZON_Y - 65, 2, 6);
  drawRadialGlow(
    ctx,
    monasX,
    HORIZON_Y - 62,
    1,
    14,
    "rgba(254, 240, 138, 0.42)",
    "rgba(245, 158, 11, 0.14)"
  );
}

/**
 * Draws the 4-lane pseudo-3D Jakarta night highway with:
 * - Lane 0 (Busway Steril): lighter asphalt, BUSWAY stencils, black-yellow MCB concrete separator
 * - Lanes 1..3 (Regular traffic): dark asphalt, scrolling white dashed markings
 * - Wet rain reflections + dual bus headlight cones + roadside PJU streetlamps with radial glow
 */
export function drawPseudo3DRoad(ctx, state) {
  const { playerX, distanceMeters, rainIntensity } = state;

  // Base dark ground below horizon
  ctx.fillStyle = "#0B101E";
  ctx.fillRect(0, HORIZON_Y, CANVAS_W, CANVAS_H - HORIZON_Y);

  // Render road in horizontal perspective slices from far -> near
  const zSteps = 44;
  const scrollZ = (distanceMeters * 0.48) % 6;

  for (let i = zSteps; i >= 1; i--) {
    const t0 = i / zSteps;
    const t1 = (i - 1) / zSteps;
    // Exponential Z spacing so near slices are crisp & smooth
    const zFar = 1.05 + Math.pow(t0, 2.25) * (MAX_Z - 1.05);
    const zNear = 1.05 + Math.pow(t1, 2.25) * (MAX_Z - 1.05);

    const pFarL = project(-2.05, 0, zFar, playerX);
    const pFarR = project(2.05, 0, zFar, playerX);
    const pNearL = project(-2.05, 0, zNear, playerX);
    const pNearR = project(2.05, 0, zNear, playerX);

    const yFar = Math.floor(pFarL.y);
    const yNear = Math.ceil(pNearL.y);
    if (yNear < HORIZON_Y || yFar > CANVAS_H) continue;

    // Alternating distance stripe index for crisp motion sensation
    const stripePhase = Math.floor((zFar + scrollZ) / 2.2) % 2 === 0;

    // Outer shoulder / sidewalk borders
    const shFarL = project(-2.45, 0, zFar, playerX);
    const shFarR = project(2.45, 0, zFar, playerX);
    const shNearL = project(-2.45, 0, zNear, playerX);
    const shNearR = project(2.45, 0, zNear, playerX);

    ctx.fillStyle = stripePhase ? "#141D2E" : "#101726";
    fillQuad(ctx, shFarL.x, yFar, shFarR.x, yFar, shNearR.x, yNear, shNearL.x, yNear);

    // Main 3 regular lanes (worldX: -1.0 .. +2.05)
    const regFarL = project(-1.0, 0, zFar, playerX);
    const regNearL = project(-1.0, 0, zNear, playerX);
    const baseAsphalt = rainIntensity > 0.2
      ? stripePhase ? "#192438" : "#141D2F"
      : stripePhase ? "#1A2233" : "#151C2B";
    ctx.fillStyle = baseAsphalt;
    fillQuad(ctx, regFarL.x, yFar, pFarR.x, yFar, pNearR.x, yNear, regNearL.x, yNear);

    // Lane 0 — Jalur Khusus Busway (worldX: -2.05 .. -1.0) — noticeably lighter sterile asphalt!
    ctx.fillStyle = stripePhase ? "#2A364D" : "#243045";
    fillQuad(ctx, pFarL.x, yFar, regFarL.x, yFar, regNearL.x, yNear, pNearL.x, yNear);

    // Left curb & right curb (black-white kanstin)
    const curbWFar = Math.max(1.5, pFarL.scale * 0.08);
    const curbWNear = Math.max(2, pNearL.scale * 0.08);
    ctx.fillStyle = stripePhase ? "#CBD5E1" : "#1E293B";
    fillQuad(ctx, pFarL.x - curbWFar, yFar, pFarL.x, yFar, pNearL.x, yNear, pNearL.x - curbWNear, yNear);
    fillQuad(ctx, pFarR.x, yFar, pFarR.x + curbWFar, yFar, pNearR.x + curbWNear, yNear, pNearR.x, yNear);

    // Iconic Black-Yellow MCB Concrete Busway Separator at worldX = -1.0!
    const sepHalfFar = Math.max(1.2, pFarL.scale * 0.07);
    const sepHalfNear = Math.max(1.8, pNearL.scale * 0.07);
    const sepTopFar = project(-1.0, 0.16, zFar, playerX).y;
    const sepTopNear = project(-1.0, 0.16, zNear, playerX).y;
    ctx.fillStyle = stripePhase ? "#EAB308" : "#111827";
    fillQuad(
      ctx,
      regFarL.x - sepHalfFar,
      sepTopFar,
      regFarL.x + sepHalfFar,
      sepTopFar,
      regNearL.x + sepHalfNear,
      sepTopNear,
      regNearL.x - sepHalfNear,
      sepTopNear
    );
    ctx.fillStyle = stripePhase ? "#A16207" : "#090D16";
    fillQuad(
      ctx,
      regFarL.x - sepHalfFar,
      sepTopFar,
      regFarL.x + sepHalfFar,
      sepTopFar,
      regNearL.x + sepHalfNear,
      yNear,
      regNearL.x - sepHalfNear,
      yNear
    );

    // Dashed white lane dividers between Lanes 1-2 (worldX = 0.0) and Lanes 2-3 (worldX = 1.0)
    if (stripePhase) {
      ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
      for (const divX of [0.0, 1.0]) {
        const dFar = project(divX, 0, zFar, playerX);
        const dNear = project(divX, 0, zNear, playerX);
        const hwF = Math.max(0.6, dFar.scale * 0.025);
        const hwN = Math.max(1.0, dNear.scale * 0.025);
        fillQuad(ctx, dFar.x - hwF, yFar, dFar.x + hwF, yFar, dNear.x + hwN, yNear, dNear.x - hwN, yNear);
      }
    }

    // Subtle rain sheen streaks on wet road
    if (rainIntensity > 0.25 && !stripePhase) {
      ctx.fillStyle = `rgba(250, 204, 21, ${(0.05 * rainIntensity).toFixed(3)})`;
      const rFarL = project(-1.8, 0, zFar, playerX);
      const rFarR = project(1.8, 0, zFar, playerX);
      ctx.fillRect(rFarL.x, yFar, (rFarR.x - rFarL.x) * 0.12, Math.max(1, yNear - yFar));
      ctx.fillRect(rFarR.x - (rFarR.x - rFarL.x) * 0.12, yFar, (rFarR.x - rFarL.x) * 0.12, Math.max(1, yNear - yFar));
    }
  }

  // Scrolling "BUSWAY" road stencil markings in Lane 0
  const stencilPeriod = 14;
  const stencilOffset = (distanceMeters * 0.48) % stencilPeriod;
  for (let k = 0; k < 4; k++) {
    const z = 4 + k * stencilPeriod - stencilOffset;
    if (z < 1.8 || z > 32) continue;
    const pt = project(-1.5, 0.01, z, playerX);
    const fontSize = Math.max(5, Math.min(13, Math.round(pt.scale * 0.22)));
    if (fontSize < 6) continue;
    ctx.save();
    ctx.fillStyle = "rgba(254, 240, 138, 0.34)";
    ctx.font = `bold ${fontSize}px monospace`;
    ctx.textAlign = "center";
    ctx.fillText("BUSWAY", Math.round(pt.x), Math.round(pt.y));
    ctx.restore();
  }

  // Dual Warm-White Bus Headlight Cones projecting from player bus onto the road!
  const headCenterX = CANVAS_W * 0.5;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const offset of [-48, 48]) {
    const grad = ctx.createLinearGradient(
      headCenterX + offset,
      212,
      headCenterX + offset * 0.4,
      138
    );
    grad.addColorStop(0, "rgba(254, 249, 195, 0.24)");
    grad.addColorStop(0.55, "rgba(254, 240, 138, 0.09)");
    grad.addColorStop(1, "rgba(254, 240, 138, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(headCenterX + offset - 22, 214);
    ctx.lineTo(headCenterX + offset + 22, 214);
    ctx.lineTo(headCenterX + offset * 0.65 + 42, 136);
    ctx.lineTo(headCenterX + offset * 0.65 - 42, 136);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws scrolling left & right PJU Streetlamps with warm volumetric radial glow!
 * Called alongside z-sorted world entities or right before foreground sprites.
 */
export function drawStreetLamps(ctx, state) {
  const { playerX, distanceMeters } = state;
  const lampPeriod = 12;
  const offset = (distanceMeters * 0.48) % lampPeriod;

  for (let k = 5; k >= 0; k--) {
    const z = 2.2 + k * lampPeriod - offset;
    if (z < 1.35 || z > MAX_Z) continue;

    for (const side of [-1, 1]) {
      const baseX = side * 2.38;
      const armX = side * 1.92;
      const pBase = project(baseX, 0, z, playerX);
      const pTop = project(baseX, 3.6, z, playerX);
      const pBulb = project(armX, 3.5, z, playerX);

      const poleW = Math.max(1, Math.round(pBase.scale * 0.06));
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(
        Math.round(pBase.x - poleW / 2),
        Math.round(pTop.y),
        poleW,
        Math.max(2, Math.round(pBase.y - pTop.y))
      );

      // Horizontal lamp arm
      ctx.fillStyle = "#334155";
      const armL = Math.min(pTop.x, pBulb.x);
      const armW = Math.max(2, Math.abs(pBulb.x - pTop.x));
      ctx.fillRect(Math.round(armL), Math.round(pTop.y), Math.round(armW), Math.max(1, Math.round(poleW * 0.8)));

      // Glowing amber sodium lamp bulb + warm radial glow
      const bulbR = Math.max(1.5, pBulb.scale * 0.09);
      ctx.fillStyle = "#FEF08A";
      ctx.fillRect(
        Math.round(pBulb.x - bulbR),
        Math.round(pBulb.y - bulbR * 0.5),
        Math.max(2, Math.round(bulbR * 2)),
        Math.max(2, Math.round(bulbR))
      );

      const glowR = Math.min(54, Math.max(8, pBulb.scale * 0.65));
      drawRadialGlow(
        ctx,
        pBulb.x,
        pBulb.y,
        1,
        glowR,
        "rgba(254, 240, 138, 0.34)",
        "rgba(245, 158, 11, 0.11)"
      );
    }
  }
}

function fillQuad(ctx, x1, y1, x2, y2, x3, y3, x4, y4) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}
