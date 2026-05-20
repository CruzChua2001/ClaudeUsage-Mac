import { deflateSync } from 'zlib';

function crc32(buf: Buffer): number {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = (v & 1) ? (0xEDB88320 ^ (v >>> 1)) : (v >>> 1);
    table[n] = v;
  }
  let c = 0xFFFFFFFF;
  for (const byte of buf) c = table[(c ^ byte) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcVal = Buffer.alloc(4); crcVal.writeUInt32BE(crc32(crcInput));
  return Buffer.concat([len, typeBytes, data, crcVal]);
}

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '');
  return [
    parseInt(m.slice(0, 2), 16),
    parseInt(m.slice(2, 4), 16),
    parseInt(m.slice(4, 6), 16),
  ];
}

export interface DonutIconOptions {
  size: number;          // pixel dimension (e.g. 44 for @2x)
  strokeWidth: number;
  radius: number;
  percent: number;       // 0..1
  accent: string;        // hex #rrggbb
  track?: string;        // hex #rrggbb
  trackAlpha?: number;   // 0..255 — keep low so it doesn't dominate light menu bars
}

export function renderDonutPng(opts: DonutIconOptions): Buffer {
  const { size: w, strokeWidth, radius, percent } = opts;
  const h = w;
  const cx = w / 2, cy = h / 2;
  const [ar, ag, ab] = hexToRgb(opts.accent);
  const [tr, tg, tb] = hexToRgb(opts.track ?? '#8e8e93');
  const trackA = opts.trackAlpha ?? 90;

  const p = Math.max(0, Math.min(1, percent));
  const sweep = p * 2 * Math.PI;
  const showTrack = p > 0;

  const pixels = new Uint8Array(w * h * 4);
  const inner = radius - strokeWidth / 2;
  const outer = radius + strokeWidth / 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * w + x) * 4;

      if (dist < inner - 0.5 || dist > outer + 0.5) {
        pixels[idx + 3] = 0;
        continue;
      }

      // Anti-aliased ring edges
      let edgeAlpha = 1;
      if (dist < inner) edgeAlpha = Math.max(0, 1 - (inner - dist) / 0.5);
      else if (dist > outer) edgeAlpha = Math.max(0, 1 - (dist - outer) / 0.5);

      // Angle: 0 at top (12 o'clock), increasing clockwise
      let angle = Math.atan2(dy, dx) + Math.PI / 2;
      if (angle < 0) angle += 2 * Math.PI;

      const isProgress = angle <= sweep;
      if (isProgress) {
        pixels[idx] = ar;
        pixels[idx + 1] = ag;
        pixels[idx + 2] = ab;
        pixels[idx + 3] = Math.round(255 * edgeAlpha);
      } else if (showTrack || p === 0) {
        pixels[idx] = tr;
        pixels[idx + 1] = tg;
        pixels[idx + 2] = tb;
        pixels[idx + 3] = Math.round(trackA * edgeAlpha);
      } else {
        pixels[idx + 3] = 0;
      }
    }
  }

  const IHDR = Buffer.alloc(13);
  IHDR.writeUInt32BE(w, 0); IHDR.writeUInt32BE(h, 4);
  IHDR[8] = 8; IHDR[9] = 6; // 8-bit RGBA

  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const di = y * (1 + w * 4) + 1 + x * 4;
      raw[di] = pixels[si];
      raw[di + 1] = pixels[si + 1];
      raw[di + 2] = pixels[si + 2];
      raw[di + 3] = pixels[si + 3];
    }
  }

  const IDAT = deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', IHDR),
    pngChunk('IDAT', IDAT),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function accentForPercent(percent: number): string {
  if (percent < 0.6) return '#34c759';
  if (percent < 0.85) return '#ff9f0a';
  return '#ff453a';
}
