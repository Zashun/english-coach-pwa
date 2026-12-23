import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, '..', 'public');
mkdirSync(publicDir, { recursive: true });

// Precompute CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type: None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const outX = Math.max(qx, 0);
  const outY = Math.max(qy, 0);
  return Math.hypot(outX, outY) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay;
  const e1x = cx - bx, e1y = cy - by;
  const e2x = ax - cx, e2y = ay - cy;
  const v0x = px - ax, v0y = py - ay;
  const v1x = px - bx, v1y = py - by;
  const v2x = px - cx, v2y = py - cy;

  const d0 = clamp((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y), 0, 1);
  const d1 = clamp((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y), 0, 1);
  const d2 = clamp((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y), 0, 1);

  const pq0x = v0x - e0x * d0, pq0y = v0y - e0y * d0;
  const pq1x = v1x - e1x * d1, pq1y = v1y - e1y * d1;
  const pq2x = v2x - e2x * d2, pq2y = v2y - e2y * d2;

  const s = Math.sign(e0x * e2y - e0y * e2x) || 1;
  const distSq = Math.min(
    pq0x * pq0x + pq0y * pq0y,
    pq1x * pq1x + pq1y * pq1y,
    pq2x * pq2x + pq2y * pq2y,
  );
  const minSign = Math.min(
    s * (v0x * e0y - v0y * e0x),
    s * (v1x * e1y - v1y * e1x),
    s * (v2x * e2y - v2y * e2x),
  );
  return -Math.sqrt(distSq) * Math.sign(minSign || -1);
}

function renderIcon(size, { maskable = false, fullSquare = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const bgR = 15, bgG = 118, bgB = 110; // #0f766e
  const bgTopR = 17, bgTopG = 138, bgTopB = 128; // subtle top highlight
  const fgR = 255, fgG = 255, fgB = 255;

  // Inner icon scale (maskable keeps content safely inside central ~66%)
  const iconScale = maskable ? 0.68 : 0.92;
  const aa = 1.15;

  const bars = [
    { cx: 154, hw: 13, hh: 18 },
    { cx: 205, hw: 13, hh: 32 },
    { cx: 256, hw: 13, hh: 56 },
    { cx: 307, hw: 13, hh: 40 },
    { cx: 358, hw: 13, hh: 22 },
  ];

  for (let y = 0; y < size; y++) {
    const t = y / (size - 1);
    const curBgR = Math.round(bgTopR * (1 - t) + bgR * t);
    const curBgG = Math.round(bgTopG * (1 - t) + bgG * t);
    const curBgB = Math.round(bgTopB * (1 - t) + bgB * t);

    for (let x = 0; x < size; x++) {
      // Base alpha for rounded icon vs full square
      let bgCov = 1;
      if (!maskable && !fullSquare) {
        const dBg = sdRoundedRect(x + 0.5, y + 0.5, size / 2, size / 2, size / 2, size / 2, size * 0.22);
        bgCov = clamp(0.5 - dBg / aa, 0, 1);
      }

      // Normalize coordinates into 512x512 virtual canvas around center
      const u = ((x + 0.5) - size / 2) / (size * iconScale) * 512 + 256;
      const v = ((y + 0.5) - size / 2) / (size * iconScale) * 512 + 256;

      // White speech bubble body + tail
      const dBody = sdRoundedRect(u, v, 256, 254, 174, 108, 50);
      const dTail = sdTriangle(u, v, 148, 344, 232, 344, 144, 422);
      const dBubble = Math.min(dBody, dTail);

      // Teal sound-wave bars inside bubble
      let dBars = Infinity;
      for (const bar of bars) {
        const d = sdRoundedRect(u, v, bar.cx, 254, bar.hw, bar.hh, bar.hw);
        if (d < dBars) dBars = d;
      }

      const scalePx = 512 / (size * iconScale);
      const bubbleCov = clamp(0.5 - dBubble / (aa * scalePx), 0, 1);
      const barCov = clamp(0.5 - dBars / (aa * scalePx), 0, 1);
      const whiteCov = bubbleCov * (1 - barCov);

      const outR = Math.round(curBgR * (1 - whiteCov) + fgR * whiteCov);
      const outG = Math.round(curBgG * (1 - whiteCov) + fgG * whiteCov);
      const outB = Math.round(curBgB * (1 - whiteCov) + fgB * whiteCov);
      const outA = Math.round(255 * bgCov);

      const idx = (y * size + x) * 4;
      buf[idx] = outR;
      buf[idx + 1] = outG;
      buf[idx + 2] = outB;
      buf[idx + 3] = outA;
    }
  }

  return encodePng(size, size, buf);
}

const targets = [
  { file: 'pwa-192x192.png', size: 192, options: { maskable: false, fullSquare: false } },
  { file: 'pwa-512x512.png', size: 512, options: { maskable: false, fullSquare: false } },
  { file: 'pwa-maskable-512x512.png', size: 512, options: { maskable: true, fullSquare: true } },
  { file: 'apple-touch-icon.png', size: 180, options: { maskable: false, fullSquare: true } },
];

for (const t of targets) {
  const png = renderIcon(t.size, t.options);
  writeFileSync(join(publicDir, t.file), png);
  console.log(`Generated public/${t.file} (${t.size}x${t.size}, ${png.length} bytes)`);
}
