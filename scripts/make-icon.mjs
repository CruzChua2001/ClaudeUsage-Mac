/**
 * Generates minimal monochrome tray icon PNGs (22x22 and 44x44) without
 * external image deps. Uses raw PNG encoding via a tiny helper.
 *
 * Run once: node scripts/make-icon.mjs
 */
import { writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { deflateSync } from 'zlib';

function makePNG(size, strokeWidth, radius) {
  const w = size, h = size;
  const cx = w / 2, cy = h / 2;
  const pixels = new Uint8Array(w * h * 4); // RGBA

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inner = radius - strokeWidth / 2;
      const outer = radius + strokeWidth / 2;
      const alpha = dist >= inner && dist <= outer ? 255 : 0;
      const idx = (y * w + x) * 4;
      pixels[idx] = 0;
      pixels[idx + 1] = 0;
      pixels[idx + 2] = 0;
      pixels[idx + 3] = alpha;
    }
  }

  // Build raw PNG
  function crc32(buf) {
    let c = 0xFFFFFFFF;
    const table = [];
    for (let n = 0; n < 256; n++) {
      let v = n;
      for (let k = 0; k < 8; k++) v = (v & 1) ? (0xEDB88320 ^ (v >>> 1)) : (v >>> 1);
      table[n] = v;
    }
    for (const byte of buf) c = table[(c ^ byte) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function chunk(type, data) {
    const typeBytes = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crcInput = Buffer.concat([typeBytes, data]);
    const crcVal = Buffer.alloc(4); crcVal.writeUInt32BE(crc32(crcInput));
    return Buffer.concat([len, typeBytes, data, crcVal]);
  }

  const IHDR = Buffer.alloc(13);
  IHDR.writeUInt32BE(w, 0); IHDR.writeUInt32BE(h, 4);
  IHDR[8] = 8; IHDR[9] = 6; // 8-bit RGBA

  // Raw image data with filter byte per row
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0; // filter: None
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const di = y * (1 + w * 4) + 1 + x * 4;
      raw[di] = pixels[si]; raw[di+1] = pixels[si+1];
      raw[di+2] = pixels[si+2]; raw[di+3] = pixels[si+3];
    }
  }

  const IDAT = deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), // PNG signature
    chunk('IHDR', IHDR),
    chunk('IDAT', IDAT),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync('assets/tray-icon.png', makePNG(22, 3, 8));
writeFileSync('assets/tray-icon@2x.png', makePNG(44, 6, 16));

// App icon: 1024×1024 coloured donut on a dark squircle background.
// Used by electron-builder for the .icns (Finder, Dock, DMG, About).
function makeAppIcon(size) {
  const w = size, h = size;
  const cx = w / 2, cy = h / 2;
  const radius = size * 0.32;
  const strokeWidth = size * 0.10;
  const cornerRadius = size * 0.225;
  const bg = [28, 28, 30];      // #1c1c1e
  const track = [58, 58, 60];   // #3a3a3c
  const ring = [52, 199, 89];   // #34c759
  const letter = [242, 242, 247]; // #f2f2f7

  // Progress sweep: ~62% so the icon clearly reads as a usage donut.
  const sweep = 0.62 * 2 * Math.PI;

  // Letter "C" — smaller ring inside the donut with a gap on the right.
  const cRadius = size * 0.155;
  const cStroke = size * 0.058;
  const cInner = cRadius - cStroke / 2;
  const cOuter = cRadius + cStroke / 2;
  const cGapHalf = (55 * Math.PI) / 180; // 110° opening

  const pixels = new Uint8Array(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;

      // Rounded-rectangle (squircle-ish) mask
      const ux = Math.max(cornerRadius - x, x - (w - cornerRadius), 0);
      const uy = Math.max(cornerRadius - y, y - (h - cornerRadius), 0);
      const cornerDist = Math.sqrt(ux * ux + uy * uy);
      if (cornerDist > cornerRadius + 0.5) { pixels[idx + 3] = 0; continue; }

      let bgAlpha = 1;
      if (cornerDist > cornerRadius - 0.5) {
        bgAlpha = Math.max(0, cornerRadius + 0.5 - cornerDist);
      }

      let r = bg[0], g = bg[1], b = bg[2];

      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inner = radius - strokeWidth / 2;
      const outer = radius + strokeWidth / 2;

      if (dist >= inner - 1 && dist <= outer + 1) {
        let ringAlpha = 1;
        if (dist < inner) ringAlpha = Math.max(0, 1 - (inner - dist));
        else if (dist > outer) ringAlpha = Math.max(0, 1 - (dist - outer));

        let angle = Math.atan2(dy, dx) + Math.PI / 2;
        if (angle < 0) angle += 2 * Math.PI;
        const isProgress = angle <= sweep;
        const col = isProgress ? ring : track;

        r = Math.round(col[0] * ringAlpha + r * (1 - ringAlpha));
        g = Math.round(col[1] * ringAlpha + g * (1 - ringAlpha));
        b = Math.round(col[2] * ringAlpha + b * (1 - ringAlpha));
      }

      // Letter "C" — inner ring with a gap on the right
      if (dist >= cInner - 1 && dist <= cOuter + 1) {
        let cAlpha = 1;
        if (dist < cInner) cAlpha = Math.max(0, 1 - (cInner - dist));
        else if (dist > cOuter) cAlpha = Math.max(0, 1 - (dist - cOuter));

        // angle from +x axis, in (-π, π]; gap is centered on 0 (right side)
        const ang = Math.atan2(dy, dx);
        const distFromGap = Math.abs(ang) - cGapHalf;

        // Smooth angular edge: ~0.025 rad (~1.4°) feather zone
        const angularEdge = 0.025;
        let gapAlpha;
        if (distFromGap <= 0) gapAlpha = 0;
        else if (distFromGap >= angularEdge) gapAlpha = 1;
        else gapAlpha = distFromGap / angularEdge;

        const finalAlpha = cAlpha * gapAlpha;
        if (finalAlpha > 0) {
          r = Math.round(letter[0] * finalAlpha + r * (1 - finalAlpha));
          g = Math.round(letter[1] * finalAlpha + g * (1 - finalAlpha));
          b = Math.round(letter[2] * finalAlpha + b * (1 - finalAlpha));
        }
      }

      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = Math.round(255 * bgAlpha);
    }
  }

  return encodePng(w, h, pixels);
}

// Shared PNG encoder so we don't duplicate code.
function encodePng(w, h, pixels) {
  function crc32(buf) {
    let c = 0xFFFFFFFF;
    const table = [];
    for (let n = 0; n < 256; n++) {
      let v = n;
      for (let k = 0; k < 8; k++) v = (v & 1) ? (0xEDB88320 ^ (v >>> 1)) : (v >>> 1);
      table[n] = v;
    }
    for (const byte of buf) c = table[(c ^ byte) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function chunk(type, data) {
    const typeBytes = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crcInput = Buffer.concat([typeBytes, data]);
    const crcVal = Buffer.alloc(4); crcVal.writeUInt32BE(crc32(crcInput));
    return Buffer.concat([len, typeBytes, data, crcVal]);
  }
  const IHDR = Buffer.alloc(13);
  IHDR.writeUInt32BE(w, 0); IHDR.writeUInt32BE(h, 4);
  IHDR[8] = 8; IHDR[9] = 6;
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const di = y * (1 + w * 4) + 1 + x * 4;
      raw[di] = pixels[si]; raw[di+1] = pixels[si+1];
      raw[di+2] = pixels[si+2]; raw[di+3] = pixels[si+3];
    }
  }
  const IDAT = deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', IHDR),
    chunk('IDAT', IDAT),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync('assets/app-icon.png', makeAppIcon(1024));
console.log('Icons written to assets/');
