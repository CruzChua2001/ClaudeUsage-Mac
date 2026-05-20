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
console.log('Icons written to assets/');
