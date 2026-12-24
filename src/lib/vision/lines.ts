import { blobs, type Box, type Gray } from './image';

/** One run of printed text (no wide gaps), left to right. */
export interface TextLine {
  boxes: Box[];
  left: number;
  right: number;
  /** Baseline: y = base + slope * x. */
  base: number;
  slope: number;
  /** Height of a capital letter, in pixels. */
  height: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0;
};
const height = (b: Box) => b.bottom - b.top;
const width = (b: Box) => b.right - b.left;

/** Blobs that could be letters, by size and shape alone. */
export function letterBlobs(img: Gray, ink: Uint8Array, paper: Uint8Array): Box[] {
  const all = blobs(img.width, img.height, (i) => ink[i] > 12 && ink[i] * 7 > paper[i]);
  const maxH = img.height * 0.12;
  const found = all.filter((b) => {
    const h = height(b), w = width(b);
    if (h < 5 || h > maxH || w < 1 || w > h * 16 || b.area < 6) return false;
    const fill = b.area / (w * h);
    return fill > 0.1 && (fill < 0.92 || w < h * 0.6);
  });
  // Bills are the bright thing in the photo: skip texture on the table around them.
  const sheet = (b: Box) => paper[((b.top + b.bottom) >> 1) * img.width + ((b.left + b.right) >> 1)];
  const bright = quantile(found.map(sheet), 0.9);
  const print = found.filter((b) => sheet(b) > bright * 0.52);
  // Divider lines are rows of dashes: flat, solid and much shorter than the letters.
  const flat = (b: Box) => width(b) > height(b) * 1.2 && b.area > width(b) * height(b) * 0.65;
  const usual = median(print.filter((b) => !flat(b)).map(height));
  return print.filter((b) => !flat(b) || height(b) > usual * 0.55);
}

/** For each blob, the closest similar-sized blob to its right. */
function neighbours(sorted: Box[]): [Box, Box][] {
  const pairs: [Box, Box][] = [];
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const ha = height(a);
    const reach = a.right + ha * 1.3;
    let best: Box | null = null;
    for (let j = i + 1; j < sorted.length && sorted[j].left <= reach; j++) {
      const b = sorted[j];
      const hb = height(b);
      if (b.left < a.right - ha * 0.2 || hb > ha * 1.6 || ha > hb * 1.6) continue;
      if (Math.abs(a.top + a.bottom - b.top - b.bottom) > Math.max(ha, hb) * 1.1) continue;
      if (!best || b.left < best.left) best = b;
    }
    if (best) pairs.push([a, best]);
  }
  return pairs;
}

/** Slope of the text (dy per dx) and a typical letter height. */
export function measureText(letters: Box[]): { slope: number; height: number; pairs: number } {
  const pairs = neighbours([...letters].sort((a, b) => a.left - b.left));
  const slopes: number[] = [];
  const heights: number[] = [];
  for (const [a, b] of pairs) {
    heights.push(height(a));
    if (Math.abs(height(a) - height(b)) <= Math.max(1, height(a) * 0.12)) {
      slopes.push((b.top + b.bottom - a.top - a.bottom) / (b.left + b.right - a.left - a.right));
    }
  }
  return { slope: slopes.length > 8 ? median(slopes) : 0, height: median(heights), pairs: pairs.length };
}

function fit(boxes: Box[]): TextLine {
  const sorted = [...boxes].sort((a, b) => a.left - b.left);
  const left = sorted[0].left;
  const right = Math.max(...sorted.map((b) => b.right));
  const tall = quantile(sorted.map(height), 0.75);
  const body = sorted.filter((b) => height(b) > tall * 0.55);
  // Slope: the middle value over pairs that are far apart.
  const slopes: number[] = [];
  const half = body.length >> 1;
  if (body.length >= 5) {
    for (let i = 0; i + half < body.length; i++) {
      const a = body[i], b = body[i + half];
      slopes.push((b.bottom - a.bottom) / Math.max(1, b.left - a.left));
    }
  }
  const slope = Math.max(-0.08, Math.min(0.08, median(slopes)));
  const mid = (b: Box) => (b.left + b.right) / 2;
  const base = median(body.map((b) => b.bottom - slope * mid(b)));
  const top = quantile(body.map((b) => b.top - slope * mid(b)), 0.2);
  return { boxes: sorted, left, right, base, slope, height: Math.max(4, base - top) };
}

/** Chain letters into lines, following each line as it bends across a creased bill. */
export function findLines(letters: Box[]): TextLine[] {
  const typical = measureText(letters).height || 10;
  const body = letters
    .filter((b) => height(b) >= typical * 0.5 && height(b) <= typical * 3.2)
    .sort((a, b) => a.left - b.left);
  const open: Box[][] = [];
  for (const b of body) {
    let best: Box[] | null = null;
    let bestMiss = Infinity;
    for (const chain of open) {
      const last = chain[chain.length - 1];
      const tail = chain.slice(-4);
      const top = median(tail.map((t) => t.top)), bottom = median(tail.map((t) => t.bottom));
      const h = Math.max(...tail.map(height));
      const right = Math.max(...tail.map((t) => t.right));
      if (b.left - right > h * 2 || b.left < last.left) continue;
      const overlap = Math.min(b.bottom, bottom) - Math.max(b.top, top);
      if (overlap < Math.min(height(b), bottom - top) * 0.55) continue;
      if (height(b) > h * 2.2 || h > height(b) * 2.6) continue;
      const miss = Math.abs(b.bottom - bottom) + Math.abs(b.top - top);
      if (miss < bestMiss) {
        bestMiss = miss;
        best = chain;
      }
    }
    if (best) best.push(b);
    else open.push([b]);
  }

  const lines = open.filter((c) => c.length >= 3).map(fit);
  // One or two letters on their own ("1", "A7") count only if they sit level with a real line.
  for (const c of open) {
    if (c.length >= 3) continue;
    const f = fit(c);
    const x = (f.left + f.right) / 2;
    const host = lines.find(
      (l) =>
        l.boxes.length >= 3 &&
        Math.abs(l.base + l.slope * x - (f.base + f.slope * x)) < l.height * 0.45 &&
        f.height > l.height * 0.6 &&
        f.height < l.height * 1.5,
    );
    if (host) lines.push({ ...f, slope: host.slope, base: median(c.map((b) => b.bottom)) - host.slope * x, height: host.height });
  }
  return lines;
}
