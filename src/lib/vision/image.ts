// Basic image steps for the bill reader. Plain TypeScript: no AI service, no OCR library.

/** One brightness value (0 black .. 255 white) per pixel. */
export interface Gray {
  width: number;
  height: number;
  data: Uint8Array;
}

export function grayFromRgba(rgba: ArrayLike<number>, width: number, height: number): Gray {
  const data = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) {
    data[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }
  return { width, height, data };
}

/** Bilinear resize. */
export function resize(img: Gray, factor: number): Gray {
  const width = Math.max(1, Math.round(img.width * factor));
  const height = Math.max(1, Math.round(img.height * factor));
  return sample(img, width, height, (x, y) => [(x + 0.5) / factor - 0.5, (y + 0.5) / factor - 0.5]);
}

/** Rotate about the centre so that text sloping by `slope` (dy per dx) becomes level. */
export function level(img: Gray, slope: number): Gray {
  const a = Math.atan(slope);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const cx = img.width / 2;
  const cy = img.height / 2;
  return sample(img, img.width, img.height, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  });
}

/** Fill an image by looking up each pixel in the source. The mapping must be affine. */
function sample(img: Gray, width: number, height: number, map: (x: number, y: number) => [number, number]): Gray {
  const [ox, oy] = map(0, 0);
  const [ax, ay] = map(1, 0);
  const [bx, by] = map(0, 1);
  const dxx = ax - ox, dxy = ay - oy, dyx = bx - ox, dyy = by - oy;
  const { width: w, height: h, data: src } = img;
  const out = new Uint8Array(width * height);
  const maxX = w - 1.001, maxY = h - 1.001;
  for (let y = 0, o = 0; y < height; y++) {
    let sx = ox + dyx * y;
    let sy = oy + dyy * y;
    for (let x = 0; x < width; x++, o++, sx += dxx, sy += dxy) {
      const px = sx < 0 ? 0 : sx > maxX ? maxX : sx;
      const py = sy < 0 ? 0 : sy > maxY ? maxY : sy;
      const ix = px | 0, iy = py | 0;
      const fx = px - ix, fy = py - iy;
      const i = iy * w + ix;
      const top = src[i] + (src[i + 1] - src[i]) * fx;
      const bottom = src[i + w] + (src[i + w + 1] - src[i + w]) * fx;
      out[o] = top + (bottom - top) * fy;
    }
  }
  return { width, height, data: out };
}

/**
 * How much darker each pixel is than the paper around it (0 = paper).
 * Comparing with nearby paper, not one fixed level, is what copes with
 * shadows, creases and uneven light.
 */
export function inkMap(img: Gray, radius: number): { ink: Uint8Array; paper: Uint8Array } {
  const { width: w, height: h, data } = img;
  const W = w + 1;
  const sum = new Uint32Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x];
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row;
    }
  }
  // Second pass: average only the pixels brighter than their surroundings, i.e. the paper.
  const bright = new Uint32Array(W * (h + 1));
  const count = new Uint32Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius) * W, y1 = Math.min(h, y + radius + 1) * W;
    const rows = (y1 - y0) / W;
    let rowSum = 0, rowCount = 0;
    for (let x = 0; x < w; x++) {
      const x0 = x > radius ? x - radius : 0, x1 = x + radius + 1 < w ? x + radius + 1 : w;
      const total = sum[y1 + x1] - sum[y0 + x1] - sum[y1 + x0] + sum[y0 + x0];
      const v = data[y * w + x];
      if (v * rows * (x1 - x0) >= total) {
        rowSum += v;
        rowCount++;
      }
      const o = (y + 1) * W + x + 1;
      bright[o] = bright[o - W] + rowSum;
      count[o] = count[o - W] + rowCount;
    }
  }
  const ink = new Uint8Array(w * h);
  const paper = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius) * W, y1 = Math.min(h, y + radius + 1) * W;
    for (let x = 0; x < w; x++) {
      const x0 = x > radius ? x - radius : 0, x1 = x + radius + 1 < w ? x + radius + 1 : w;
      const n = count[y1 + x1] - count[y0 + x1] - count[y1 + x0] + count[y0 + x0];
      const i = y * w + x;
      const p = n ? (bright[y1 + x1] - bright[y0 + x1] - bright[y1 + x0] + bright[y0 + x0]) / n : data[i];
      paper[i] = p;
      const d = p - data[i];
      ink[i] = d > 0 ? d : 0;
    }
  }
  return { ink, paper };
}

export interface Box {
  left: number;
  top: number;
  /** Exclusive. */
  right: number;
  bottom: number;
  area: number;
}

/** Connected blobs of ink: every group of touching pixels where `on(index)` is true. */
export function blobs(w: number, h: number, on: (i: number) => boolean): Box[] {
  const parent: number[] = [];
  const box: Box[] = [];
  const find = (a: number) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  let prev: number[] = []; // [start, end, id, ...] for the row above
  for (let y = 0; y < h; y++) {
    const cur: number[] = [];
    let p = 0;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      if (!on(i)) continue;
      const start = x;
      while (x < w && on(i)) { x++; i++; }
      const id = parent.length;
      parent.push(id);
      box.push({ left: start, top: y, right: x, bottom: y + 1, area: x - start });
      // Join to runs above that touch, diagonals included.
      while (p < prev.length && prev[p + 1] < start) p += 3;
      for (let q = p; q < prev.length && prev[q] <= x; q += 3) {
        const a = find(prev[q + 2]);
        const b = find(id);
        if (a === b) continue;
        parent[b] = a;
        const A = box[a], B = box[b];
        A.left = Math.min(A.left, B.left);
        A.top = Math.min(A.top, B.top);
        A.right = Math.max(A.right, B.right);
        A.bottom = Math.max(A.bottom, B.bottom);
        A.area += B.area;
      }
      cur.push(start, x, id);
    }
    prev = cur;
  }
  return box.filter((_, i) => parent[i] === i);
}
