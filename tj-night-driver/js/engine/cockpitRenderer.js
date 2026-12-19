/**
 * POV TransJakarta Driver Cockpit Renderer (480 x 270 virtual pixel grid)
 * Includes: A-pillars, Overhead Rearview Mirror (cabin silhouettes), Rain & Dual Wipers,
 * Dynamic Rotating Steering Wheel, Glowing LED Corridor Panel, Digital Speedometer,
 * Armada HP Bar, Horn Cooldown Gauge & Right-Mounted Mini HP TJ PULSE Holder!
 */

import { CANVAS_W, CANVAS_H } from "./roadProjector.js";

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Draws slanted Jakarta night rain streaks + dual animated pixel windshield wipers.
 */
export function drawRainAndWipers(ctx, state) {
  const { rainIntensity, timeSec } = state;
  if (rainIntensity <= 0.02) return;

  ctx.save();
  // Slight misty rain atmosphere veil
  ctx.fillStyle = `rgba(14, 24, 48, ${(0.22 * rainIntensity).toFixed(3)})`;
  ctx.fillRect(0, 0, CANVAS_W, 202);

  // Slanted falling pixel rain streaks across windshield
  const dropCount = Math.floor(55 * rainIntensity);
  ctx.fillStyle = `rgba(186, 230, 253, ${(0.52 * rainIntensity).toFixed(2)})`;
  for (let i = 0; i < dropCount; i++) {
    const rx = ((i * 37 + Math.floor(timeSec * 190)) % (CANVAS_W + 40)) - 20;
    const ry = ((i * 53 + Math.floor(timeSec * 360)) % 208) - 8;
    ctx.fillRect(rx, ry, 1, 7);
    ctx.fillRect(rx - 1, ry + 5, 1, 3);
  }

  // Dual synchronized pixel windshield wipers sweeping from bottom of windshield (y = 200)
  const sweep = Math.sin(timeSec * 4.2); // -1 .. +1
  const angle = -Math.PI * 0.5 + sweep * 0.92;
  for (const pivotX of [145, 315]) {
    const pivotY = 204;
    const armLen = 96;
    const tipX = pivotX + Math.cos(angle) * armLen;
    const tipY = pivotY + Math.sin(angle) * armLen;

    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws the POV TransJakarta Bus Cockpit interior (y: 196..270 + top frame & mirror).
 */
export function drawCockpit(ctx, state) {
  const {
    route,
    speedKmh,
    health,
    maxHealth,
    steerAngle,
    hornCooldown,
    hornMaxCooldown,
    braking,
    inBusway,
    nextHalteDist,
    detourWarningTimer,
    timeSec,
    flashTimer,
    flashColor,
    playerLane,
  } = state;

  // --- 1. TOP WINDSHIELD HEADER & OVERHEAD REARVIEW MIRROR ---
  px(ctx, 0, 0, CANVAS_W, 12, "#070A14");
  px(ctx, 0, 12, CANVAS_W, 2, "#1E293B");

  // Left & Right A-Pillars framing the windshield
  ctx.fillStyle = "#090D18";
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(22, 12);
  ctx.lineTo(10, 200);
  ctx.lineTo(0, 200);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(CANVAS_W, 12);
  ctx.lineTo(CANVAS_W - 22, 12);
  ctx.lineTo(CANVAS_W - 10, 200);
  ctx.lineTo(CANVAS_W, 200);
  ctx.closePath();
  ctx.fill();

  // Overhead Rearview Mirror (center-top, showing subtle passenger cabin reflection!)
  const mirX = 204;
  const mirY = 4;
  const mirW = 72;
  const mirH = 15;
  px(ctx, mirX, mirY, mirW, mirH, "#0B0F1C");
  px(ctx, mirX + 2, mirY + 2, mirW - 4, mirH - 4, "#172542"); // dim lit bus cabin reflection
  // Subtle cabin ceiling lights & passenger head silhouettes inside mirror
  px(ctx, mirX + 12, mirY + 3, 14, 2, "rgba(254, 240, 138, 0.5)");
  px(ctx, mirX + 46, mirY + 3, 14, 2, "rgba(254, 240, 138, 0.5)");
  for (const sx of [16, 28, 42, 54]) {
    px(ctx, mirX + sx, mirY + 7, 5, 5, "#0B1020");
    px(ctx, mirX + sx + 1, mirY + 5, 3, 3, "#0B1020");
  }
  px(ctx, mirX, mirY + mirH - 1, mirW, 1, "#475569");

  // --- 2. LOWER DASHBOARD CHASSIS (y: 196..270) ---
  px(ctx, 0, 198, CANVAS_W, 72, "#0B101D");
  px(ctx, 0, 196, CANVAS_W, 3, "#243047"); // top dashboard lip
  px(ctx, 0, 199, CANVAS_W, 2, "#162033");

  // Subtle sculpted binnacle hood over center instruments
  px(ctx, 118, 188, 244, 14, "#0E1526");
  px(ctx, 120, 188, 240, 2, "#334155");

  // --- 3. INSTRUMENT CLUSTER (Center Dashboard: x 195..354) ---
  // A. Glowing LED Corridor Display (top of center cluster)
  px(ctx, 202, 196, 148, 16, "#05070D");
  px(ctx, 203, 197, 146, 14, "#0A1120");
  px(ctx, 203, 197, 146, 1, "#334155");
  // Corridor color dot
  px(ctx, 207, 201, 6, 6, route.badgeColor);
  ctx.fillStyle = "#FACC15";
  ctx.font = "bold 8px monospace";
  ctx.textAlign = "left";
  ctx.fillText(route.ledLabel, 217, 207);

  // B. Digital Speedometer Panel
  px(ctx, 202, 215, 72, 46, "#060912");
  px(ctx, 203, 216, 70, 1, "#1E293B");
  ctx.fillStyle = braking ? "#F87171" : inBusway ? "#4ADE80" : "#38BDF8";
  ctx.font = "bold 20px monospace";
  ctx.textAlign = "center";
  ctx.fillText(String(Math.round(speedKmh)).padStart(2, "0"), 238, 241);
  ctx.fillStyle = "#94A3B8";
  ctx.font = "bold 7px monospace";
  ctx.fillText(braking ? "AIR BRAKE" : "KM/JAM", 238, 254);

  // C. Armada Health / Integrity Bars (4 HP) + Horn Cooldown Bar
  px(ctx, 278, 215, 72, 46, "#060912");
  px(ctx, 279, 216, 70, 1, "#1E293B");

  ctx.fillStyle = "#94A3B8";
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "left";
  ctx.fillText("ARMADA HP", 283, 224);

  const hpPct = Math.max(0, Math.min(1, health / maxHealth));
  for (let i = 0; i < 4; i++) {
    const segFilled = health >= i + 1;
    const partial = !segFilled && health > i;
    px(ctx, 283 + i * 16, 227, 13, 7, "#1E293B");
    if (segFilled || partial) {
      const col = hpPct > 0.5 ? "#4ADE80" : hpPct > 0.25 ? "#FACC15" : "#EF4444";
      px(
        ctx,
        283 + i * 16,
        227,
        segFilled ? 13 : Math.round(13 * (health - i)),
        7,
        col
      );
    }
  }

  // Horn Cooldown Indicator
  const hornReady = hornCooldown <= 0;
  const hornRatio = hornReady ? 1 : Math.max(0, 1 - hornCooldown / hornMaxCooldown);
  ctx.fillStyle = hornReady ? "#FACC15" : "#64748B";
  ctx.font = "bold 6px monospace";
  ctx.fillText(hornReady ? "KLAKSON SIAP" : "ISI ANGIN...", 283, 245);
  px(ctx, 283, 248, 62, 6, "#1E293B");
  px(
    ctx,
    283,
    248,
    Math.round(62 * hornRatio),
    6,
    hornReady ? "#FACC15" : "#38BDF8"
  );

  // --- 4. LEFT SIDE SWITCHES & BUSWAY STERIL INDICATOR (x: 16..98) ---
  px(ctx, 18, 212, 68, 46, "#060912");
  px(ctx, 19, 213, 66, 1, "#1E293B");
  ctx.fillStyle = inBusway ? "#4ADE80" : "#64748B";
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillText(inBusway ? "BUSWAY x1.5" : "JALUR UMUM", 52, 226);
  // 4-lane mini LED indicator strip
  for (let ln = 0; ln < 4; ln++) {
    const active = ln === playerLane;
    px(
      ctx,
      25 + ln * 14,
      233,
      11,
      10,
      active ? (ln === 0 ? "#4ADE80" : "#38BDF8") : "#1E293B"
    );
    ctx.fillStyle = active ? "#05070D" : "#64748B";
    ctx.font = "bold 6px monospace";
    ctx.fillText(ln === 0 ? "B" : String(ln), 30.5 + ln * 14, 240);
  }
  ctx.fillStyle = braking ? "#EF4444" : "#334155";
  ctx.font = "bold 6px monospace";
  ctx.fillText(braking ? "● REM AKTIF" : "○ GAS NORMAL", 52, 253);

  // --- 5. RIGHT DASHBOARD PHONE HOLDER: MINI LAYAR HP TJ PULSE (x: 374..462) ---
  const phoneX = 376;
  const phoneY = 188;
  const phoneW = 84;
  const phoneH = 74;
  // Mount bracket
  px(ctx, phoneX + 34, phoneY + phoneH, 16, 10, "#1E293B");
  // Phone bezel
  px(ctx, phoneX, phoneY, phoneW, phoneH, "#05070D");
  px(ctx, phoneX + 1, phoneY + 1, phoneW - 2, phoneH - 2, "#334155");
  px(ctx, phoneX + 3, phoneY + 3, phoneW - 6, phoneH - 6, "#0B152B");

  // Mini TJ PULSE Header
  const isDetour = detourWarningTimer > 0;
  const isHalteNear = nextHalteDist < 220;
  const blink = Math.floor(timeSec * 6) % 2 === 0;

  px(
    ctx,
    phoneX + 3,
    phoneY + 3,
    phoneW - 6,
    13,
    isDetour ? (blink ? "#DC2626" : "#991B1B") : "#143678"
  );
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillText(isDetour ? "! DETOUR !" : "TJ PULSE", phoneX + phoneW / 2, phoneY + 12);

  // Mini Screen Content
  if (isDetour) {
    ctx.fillStyle = blink ? "#FEF08A" : "#F87171";
    ctx.font = "bold 7px monospace";
    ctx.fillText("GANGGUAN!", phoneX + phoneW / 2, phoneY + 30);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText("AMBIL KANAN", phoneX + phoneW / 2, phoneY + 42);
    ctx.fillStyle = "#4ADE80";
    ctx.fillText(">>> LAJUR 2-3", phoneX + phoneW / 2, phoneY + 54);
  } else if (isHalteNear) {
    ctx.fillStyle = blink ? "#4ADE80" : "#86EFAC";
    ctx.font = "bold 7px monospace";
    ctx.fillText("HALTE DEKAT!", phoneX + phoneW / 2, phoneY + 30);
    ctx.fillStyle = "#FEF08A";
    ctx.fillText(`${Math.max(0, Math.round(nextHalteDist))}m · LAJUR 0`, phoneX + phoneW / 2, phoneY + 43);
    ctx.fillStyle = "#CBD5E1";
    ctx.fillText("TAHAN [REM]", phoneX + phoneW / 2, phoneY + 56);
  } else {
    // Live mini route pulse & status
    ctx.fillStyle = "#38BDF8";
    ctx.font = "bold 6px monospace";
    ctx.fillText("LIVE TRACKING", phoneX + phoneW / 2, phoneY + 28);
    // Mini vertical corridor route dots
    px(ctx, phoneX + 16, phoneY + 34, 2, 28, "#38BDF8");
    px(ctx, phoneX + 14, phoneY + 34, 6, 4, "#4ADE80");
    px(ctx, phoneX + 14, phoneY + 47, 6, 4, "#FACC15");
    px(ctx, phoneX + 14, phoneY + 58, 6, 4, "#94A3B8");
    ctx.fillStyle = "#E2E8F0";
    ctx.textAlign = "left";
    ctx.fillText(`${Math.round(nextHalteDist)}m`, phoneX + 26, phoneY + 42);
    ctx.fillStyle = "#94A3B8";
    ctx.fillText("STERIL OK", phoneX + 26, phoneY + 54);
  }

  // --- 6. LARGE DYNAMIC BUS STEERING WHEEL (Left-Center Cockpit: x = 144, y = 250) ---
  drawSteeringWheel(ctx, 144, 252, 46, steerAngle);

  // --- 7. SCREEN IMPACT / PICKUP FLASH OVERLAY ---
  if (flashTimer > 0) {
    ctx.fillStyle = flashColor || `rgba(239, 68, 68, ${(flashTimer * 0.6).toFixed(2)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

function drawSteeringWheel(ctx, cx, cy, radius, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Outer steering wheel rim shadow & chunky pixel grip
  ctx.strokeStyle = "#05070D";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#1F2937";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Top center alignment marker (orange TIJE steering strip!)
  ctx.strokeStyle = "#F58220";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI * 0.5 - 0.14, -Math.PI * 0.5 + 0.14);
  ctx.stroke();

  // 3 Heavy Bus Steering Spokes (Left, Right, Bottom)
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-radius + 4, 2);
  ctx.lineTo(radius - 4, 2);
  ctx.moveTo(0, 2);
  ctx.lineTo(0, radius - 4);
  ctx.stroke();

  // Center Hub + Geometric TJ Pixel Emblem
  ctx.fillStyle = "#0F172A";
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Crisp TJ Emblem inside hub
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(-6, -4, 12, 2);
  ctx.fillRect(-1, -4, 2, 9);
  ctx.fillStyle = "#38BDF8";
  ctx.fillRect(2, -1, 4, 2);
  ctx.fillRect(4, -1, 2, 6);

  ctx.restore();
}
