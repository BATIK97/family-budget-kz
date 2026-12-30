import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function blendPixel(buf, idx, r, g, b, a) {
  const alpha = clamp01(a);
  if (alpha <= 0) return;
  buf[idx] = Math.round(mix(buf[idx], r, alpha));
  buf[idx + 1] = Math.round(mix(buf[idx + 1], g, alpha));
  buf[idx + 2] = Math.round(mix(buf[idx + 2], b, alpha));
  buf[idx + 3] = 255;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 1.6 / size;

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5) / size; // 0..1
    const cy = ny * 2 - 1; // -1..1

    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      const cx = nx * 2 - 1;
      const idx = (y * size + x) * 4;

      // 1) Графитовый градиент фона + мягкий верхний блик
      const diag = clamp01((nx * 0.55 + ny * 0.85) * 0.95);
      let r = mix(60, 28, diag);
      let g = mix(67, 32, diag);
      let b = mix(82, 41, diag);

      const glowDist = Math.hypot(cx + 0.35, cy + 0.55);
      const glow = Math.pow(clamp01(1 - glowDist * 0.72), 2.2) * 0.22;
      r = mix(r, 248, glow);
      g = mix(g, 250, glow);
      b = mix(b, 252, glow);

      buf[idx] = Math.round(r);
      buf[idx + 1] = Math.round(g);
      buf[idx + 2] = Math.round(b);
      buf[idx + 3] = 255;

      // 2) Внутренняя мягкая рамка-карточка (кошелёк/щит)
      const frameDist = sdRoundedBox(cx, cy, 0.72, 0.72, 0.26);
      const frameBorder = 1 - smoothstep(0.0, aa * 2.2, Math.abs(frameDist) - 0.012);
      blendPixel(buf, idx, 255, 255, 255, frameBorder * 0.14);

      // 3) Крыша домика (символ семьи) в верхней части
      const roofLeft = sdSegment(cx, cy, -0.40, -0.14, 0.0, -0.48);
      const roofRight = sdSegment(cx, cy, 0.0, -0.48, 0.40, -0.14);
      const roofDist = Math.min(roofLeft, roofRight) - 0.055;
      const roofAlpha = 1 - smoothstep(-aa, aa, roofDist);
      blendPixel(buf, idx, 226, 232, 240, roofAlpha * 0.96);

      // 4) Символ тенге (₸) по центру под крышей
      const topBar = sdRoundedBox(cx, cy - -0.02, 0.29, 0.042, 0.022);
      const midBar = sdRoundedBox(cx, cy - 0.12, 0.29, 0.042, 0.022);
      const stem = sdRoundedBox(cx, cy - 0.30, 0.048, 0.21, 0.024);
      const tengeDist = Math.min(topBar, midBar, stem);
      const tengeAlpha = 1 - smoothstep(-aa, aa, tengeDist);
      blendPixel(buf, idx, 248, 250, 252, tengeAlpha);

      // 5) Две цветные точки участников снизу (голубая + розовая/изумрудная)
      const dot1 = Math.hypot(cx + 0.22, cy - 0.44) - 0.068;
      const dot2 = Math.hypot(cx - 0.22, cy - 0.44) - 0.068;
      const a1 = 1 - smoothstep(-aa, aa, dot1);
      const a2 = 1 - smoothstep(-aa, aa, dot2);
      blendPixel(buf, idx, 56, 189, 248, a1); // #38bdf8
      blendPixel(buf, idx, 52, 211, 153, a2); // #34d399
    }
  }

  return buf;
}

function writePng(rgba, width, height, outPath) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4);
    row[0] = 0;
    rgba.copy(row, 1, y * width * 4, (y + 1) * width * 4);
    rows.push(row);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

writePng(renderIcon(180), 180, 180, 'public/apple-touch-icon.png');
writePng(renderIcon(192), 192, 192, 'public/icon-192.png');
writePng(renderIcon(512), 512, 512, 'public/icon-512.png');
console.log('Family Budget KZ PNG icons generated in public/.');
