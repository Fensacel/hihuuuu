import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve("public/icons");
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Write crisp scalable SVG icon
const svgContent = `<svg width="512" height="512" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="44" height="44" rx="11" fill="#0E3C8C"/>
  <circle cx="22" cy="22" r="16" fill="#0E3C8C" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="1"/>
  <path d="M12.5 22.8L17.4 17.6C18.2 16.8 19.4 16.8 20.1 17.6L21.9 19.6L28.6 12.8" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M31.5 21.2L26.6 26.4C25.8 27.2 24.6 27.2 23.9 26.4L22.1 24.4L15.4 31.2" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="31.5" cy="12.5" r="2.3" fill="#F58220"/>
</svg>
`;
fs.writeFileSync(path.join(OUT_DIR, "icon.svg"), svgContent, "utf8");

// 2. Minimal pure-Node PNG encoder with 2x supersampled anti-aliasing
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distToRoundedRect(px, py, cx, cy, halfW, halfH, r) {
  const qx = Math.abs(px - cx) - (halfW - r);
  const qy = Math.abs(py - cy) - (halfH - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

const BLUE = [14, 60, 140]; // #0E3C8C
const BLUE_DARK = [11, 46, 110]; // #0B2E6E
const WHITE = [255, 255, 255];
const ORANGE = [245, 130, 32]; // #F58220

// Iconic tije double-wave paths in 44x44 coordinate space
const TOP_WAVE = [
  [12.5, 22.8],
  [18.7, 16.9],
  [21.9, 19.6],
  [28.6, 12.8],
];
const BOT_WAVE = [
  [31.5, 21.2],
  [25.3, 27.1],
  [22.1, 24.4],
  [15.4, 31.2],
];

function sampleTijePixel(nx, ny, maskable) {
  // nx, ny in [0..44]
  const u = maskable ? (nx - 22) / 0.78 + 22 : nx;
  const v = maskable ? (ny - 22) / 0.78 + 22 : ny;

  // Base background: maskable = solid deep TIJE blue; standard = crisp rounded white squircle framing deep blue circle
  let r, g, b, a;
  if (maskable) {
    // subtle radial gradient on solid #0E3C8C
    const rad = Math.hypot(nx - 22, ny - 22) / 31;
    const t = Math.min(1, rad);
    r = BLUE[0] * (1 - t * 0.22) + BLUE_DARK[0] * (t * 0.22);
    g = BLUE[1] * (1 - t * 0.22) + BLUE_DARK[1] * (t * 0.22);
    b = BLUE[2] * (1 - t * 0.22) + BLUE_DARK[2] * (t * 0.22);
    a = 255;
  } else {
    const dRect = distToRoundedRect(nx, ny, 22, 22, 21.2, 21.2, 10.5);
    if (dRect > 0.5) {
      return [0, 0, 0, 0];
    }
    const edgeAlpha = dRect < -0.5 ? 255 : Math.round((0.5 - dRect) * 255);
    // White squircle with deep blue inner circle
    const dCircle = Math.hypot(u - 22, v - 22) - 16.2;
    if (dCircle <= -0.4) {
      [r, g, b] = BLUE;
    } else if (dCircle >= 0.4) {
      [r, g, b] = WHITE;
    } else {
      const f = (dCircle + 0.4) / 0.8;
      r = BLUE[0] * (1 - f) + WHITE[0] * f;
      g = BLUE[1] * (1 - f) + WHITE[1] * f;
      b = BLUE[2] * (1 - f) + WHITE[2] * f;
    }
    a = edgeAlpha;
  }

  // Subtle white ring inside maskable emblem
  if (maskable) {
    const dRing = Math.abs(Math.hypot(u - 22, v - 22) - 16.4) - 0.65;
    if (dRing < 0.35) {
      const f = Math.max(0, Math.min(1, (0.35 - dRing) / 0.7)) * 0.22;
      r = r * (1 - f) + WHITE[0] * f;
      g = g * (1 - f) + WHITE[1] * f;
      b = b * (1 - f) + WHITE[2] * f;
    }
  }

  // Draw top & bottom white transit waves
  let minWaveDist = Infinity;
  for (const poly of [TOP_WAVE, BOT_WAVE]) {
    for (let i = 0; i < poly.length - 1; i++) {
      const d = distToSegment(
        u,
        v,
        poly[i][0],
        poly[i][1],
        poly[i + 1][0],
        poly[i + 1][1]
      );
      if (d < minWaveDist) minWaveDist = d;
    }
  }
  const strokeHalf = 1.65;
  if (minWaveDist < strokeHalf + 0.35) {
    const f = Math.max(0, Math.min(1, (strokeHalf + 0.35 - minWaveDist) / 0.7));
    r = r * (1 - f) + WHITE[0] * f;
    g = g * (1 - f) + WHITE[1] * f;
    b = b * (1 - f) + WHITE[2] * f;
  }

  // Draw iconic warm orange pulse dot (#F58220)
  const dDot = Math.hypot(u - 31.5, v - 12.5) - 2.25;
  if (dDot < 0.35) {
    const f = Math.max(0, Math.min(1, (0.35 - dDot) / 0.7));
    r = r * (1 - f) + ORANGE[0] * f;
    g = g * (1 - f) + ORANGE[1] * f;
    b = b * (1 - f) + ORANGE[2] * f;
  }

  return [r, g, b, a];
}

function renderIcon(size, maskable, fileName) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = 44 / size;
  const offsets = [0.25, 0.75];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const [r, g, b, a] = sampleTijePixel(
            (x + ox) * scale,
            (y + oy) * scale,
            maskable
          );
          sr += r;
          sg += g;
          sb += b;
          sa += a;
        }
      }
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(sr / 4);
      rgba[idx + 1] = Math.round(sg / 4);
      rgba[idx + 2] = Math.round(sb / 4);
      rgba[idx + 3] = Math.round(sa / 4);
    }
  }

  const png = encodePng(size, size, rgba);
  fs.writeFileSync(path.join(OUT_DIR, fileName), png);
  console.log(`Generated ${fileName} (${size}x${size}, ${png.length} bytes)`);
}

renderIcon(192, false, "icon-192.png");
renderIcon(512, false, "icon-512.png");
renderIcon(512, true, "icon-maskable-512.png");
renderIcon(180, true, "apple-touch-icon.png");
