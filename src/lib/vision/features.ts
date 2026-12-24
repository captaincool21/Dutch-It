// Turns the picture of one character into numbers that describe its shape:
// which way its edges run in each part of the box, where the ink sits, and how
// tall, wide and high up it is on the line.

/** Every text line is redrawn at this size first, so all letters are comparable. */
export const CAP = 24; // height of a capital
export const TOP = 9; // row where capitals start
export const BASE = TOP + CAP; // row of the baseline
export const ROWS = 42;

const GRID = 16;
const PAD = GRID + 2;
const ZONES = 4;
const DIRS = 8;
const EDGE = ZONES * ZONES * DIRS;
const INK = 6 * 6;
export const FEATURES = EDGE + INK + 5;

const cell = new Float32Array(PAD * PAD);

/** Describe the character in columns [x0, x1) and rows [y0, y1) of a line image `w` wide. */
export function describe(line: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number, out: Float32Array): void {
  const bw = x1 - x0, bh = y1 - y0;
  // Keep some of the original proportions, so "l" doesn't stretch into a block.
  const ratio = Math.min(bw, bh) / Math.max(bw, bh);
  const short = Math.max(3, GRID * Math.sqrt(ratio));
  const gw = bw >= bh ? GRID : short;
  const gh = bh >= bw ? GRID : short;
  const ox = (PAD - gw) / 2, oy = (PAD - gh) / 2;
  const sx = bw / gw, sy = bh / gh;
  cell.fill(0);
  const r0 = Math.floor(oy), r1 = Math.min(PAD, Math.ceil(oy + gh));
  const c0 = Math.floor(ox), c1 = Math.min(PAD, Math.ceil(ox + gw));
  for (let r = r0; r < r1; r++) {
    const fy = y0 + (r + 0.5 - oy) * sy - 0.5;
    const iy = Math.floor(fy), ty = fy - iy;
    for (let c = c0; c < c1; c++) {
      const fx = x0 + (c + 0.5 - ox) * sx - 0.5;
      const ix = Math.floor(fx), tx = fx - ix;
      let v = 0;
      if (iy >= y0 && iy < y1) {
        if (ix >= x0 && ix < x1) v += line[iy * w + ix] * (1 - tx) * (1 - ty);
        if (ix + 1 >= x0 && ix + 1 < x1) v += line[iy * w + ix + 1] * tx * (1 - ty);
      }
      if (iy + 1 >= y0 && iy + 1 < y1) {
        if (ix >= x0 && ix < x1) v += line[(iy + 1) * w + ix] * (1 - tx) * ty;
        if (ix + 1 >= x0 && ix + 1 < x1) v += line[(iy + 1) * w + ix + 1] * tx * ty;
      }
      cell[r * PAD + c] = v;
    }
  }

  out.fill(0);
  let inkTotal = 0;
  for (let r = 0; r < PAD; r++) {
    for (let c = 0; c < PAD; c++) {
      const i = r * PAD + c;
      const v = cell[i];
      if (v > 0) {
        inkTotal += v;
        const a = Math.min(5, ((r * 6) / PAD) | 0), b = Math.min(5, ((c * 6) / PAD) | 0);
        out[EDGE + a * 6 + b] += v;
      }
      const gx = (c + 1 < PAD ? cell[i + 1] : 0) - (c > 0 ? cell[i - 1] : 0);
      const gy = (r + 1 < PAD ? cell[i + PAD] : 0) - (r > 0 ? cell[i - PAD] : 0);
      const m = Math.sqrt(gx * gx + gy * gy);
      if (m < 8) continue;
      let d = (Math.atan2(gy, gx) / (2 * Math.PI)) * DIRS;
      if (d < 0) d += DIRS;
      const d0 = Math.floor(d) % DIRS, fd = d - Math.floor(d), d1 = (d0 + 1) % DIRS;
      const zy = ((r + 0.5) * ZONES) / PAD - 0.5, zx = ((c + 0.5) * ZONES) / PAD - 0.5;
      const y = Math.floor(zy), x = Math.floor(zx);
      const wy = zy - y, wx = zx - x;
      for (let k = 0; k < 4; k++) {
        const yy = y + (k >> 1), xx = x + (k & 1);
        if (yy < 0 || yy >= ZONES || xx < 0 || xx >= ZONES) continue;
        const weight = m * (k >> 1 ? wy : 1 - wy) * (k & 1 ? wx : 1 - wx);
        const o = (yy * ZONES + xx) * DIRS;
        out[o + d0] += weight * (1 - fd);
        out[o + d1] += weight * fd;
      }
    }
  }
  let norm = 0;
  for (let i = 0; i < EDGE; i++) norm += out[i];
  norm = norm > 0 ? 1 / norm : 0;
  for (let i = 0; i < EDGE; i++) out[i] = Math.sqrt(out[i] * norm);
  const inkNorm = inkTotal > 0 ? 1 / inkTotal : 0;
  for (let i = EDGE; i < EDGE + INK; i++) out[i] = Math.sqrt(out[i] * inkNorm);
  const g = EDGE + INK;
  out[g] = bw / CAP;
  out[g + 1] = bh / CAP;
  out[g + 2] = (y0 - TOP) / CAP;
  out[g + 3] = (BASE - y1) / CAP;
  out[g + 4] = ratio;
}
