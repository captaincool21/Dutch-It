import type { OcrLine } from '../receipt-parser';
import { match, type Model } from './classify';
import { BASE, CAP, ROWS, TOP } from './features';
import { blobs, inkMap, level, resize, type Box, type Gray } from './image';
import { findLines, letterBlobs, measureText, type TextLine } from './lines';
import { wordsOfLength } from './words';

interface Glyph {
  x0: number;
  x1: number;
  /** Distance to every class. */
  scores: Float32Array;
}

/** Redraw one line of text level and at a standard size. */
function straighten(ink: Uint8Array, w: number, h: number, line: TextLine): { data: Uint8Array; width: number; scale: number; x: number } {
  const scale = CAP / line.height;
  const x = line.left - line.height * 0.3;
  const width = Math.ceil((line.right - line.left + line.height * 0.6) * scale);
  const raw = new Float32Array(width * ROWS);
  const levels: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    const dy = (r + 0.5 - BASE) / scale - 0.5;
    for (let c = 0; c < width; c++) {
      const sx = x + (c + 0.5) / scale - 0.5;
      const sy = line.base + line.slope * sx + dy;
      const ix = Math.floor(sx), iy = Math.floor(sy);
      if (ix < 0 || iy < 0 || ix + 1 >= w || iy + 1 >= h) continue;
      const fx = sx - ix, fy = sy - iy, i = iy * w + ix;
      const top = ink[i] + (ink[i + 1] - ink[i]) * fx;
      const bottom = ink[i + w] + (ink[i + w + 1] - ink[i + w]) * fx;
      const v = top + (bottom - top) * fy;
      raw[r * width + c] = v;
      if (v > 20 && r > TOP && r < BASE && (c & 1) === 0) levels.push(v);
    }
  }
  levels.sort((a, b) => a - b);
  const peak = Math.max(30, levels[Math.floor(levels.length * 0.8)] ?? 255);
  const data = new Uint8Array(width * ROWS);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, (raw[i] * 255) / peak);
  return { data, width, scale, x };
}

/** How dark (of 255) counts as ink. Touching, blurry letters come apart at the stricter levels. */
const LEVELS = [105, 145, 180];

interface Piece {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Ink cut through at the left edge; 0 where there was a natural gap. */
  cut: number;
}

/** Ink pieces across a line, cut further where letters touch. */
function pieces(data: Uint8Array, width: number, INK: number): Piece[] {
  const found = blobs(width, ROWS, (i) => data[i] > INK).filter((b) => {
    const mid = (b.top + b.bottom) / 2;
    // Specks, and bits of the lines above and below.
    return b.area >= 6 && mid > TOP - 4 && mid < BASE + 6 && !(b.top === 0 && b.bottom < BASE - 4) && !(b.bottom === ROWS && b.top > BASE - 2);
  });
  found.sort((a, b) => a.left - b.left);
  // Stacked pieces belong together: the dot on an "i", the two bars of "=".
  const columns: Box[] = [];
  for (const b of found) {
    const last = columns[columns.length - 1];
    const overlap = last ? Math.min(last.right, b.right) - b.left : 0;
    if (last && overlap >= Math.min(last.right - last.left, b.right - b.left) * 0.5) {
      last.right = Math.max(last.right, b.right);
      last.top = Math.min(last.top, b.top);
      last.bottom = Math.max(last.bottom, b.bottom);
    } else columns.push({ ...b });
  }
  const out: Piece[] = [];
  for (const c of columns) {
    const w = c.right - c.left;
    const cuts: { x: number; ink: number }[] = [];
    if (w > 12) {
      const profile: number[] = [];
      for (let x = c.left; x < c.right; x++) {
        let s = 0;
        for (let y = c.top; y < c.bottom; y++) s += data[y * width + x];
        profile.push(s / 255);
      }
      for (let i = 4; i < w - 4; i++) {
        const v = profile[i];
        if (v > 15 || v > profile[i - 1] || v >= profile[i + 1]) continue;
        const prev = cuts[cuts.length - 1];
        if (prev && c.left + i - prev.x < 4) {
          if (v < prev.ink) cuts[cuts.length - 1] = { x: c.left + i, ink: v };
        } else cuts.push({ x: c.left + i, ink: v });
      }
    }
    let x0 = c.left, cut = 0;
    for (const k of cuts) {
      out.push({ x0, x1: k.x, y0: c.top, y1: c.bottom, cut });
      x0 = k.x;
      cut = k.ink;
    }
    out.push({ x0, x1: c.right, y0: c.top, y1: c.bottom, cut });
  }
  return out;
}

/** Group the pieces into characters, choosing the grouping whose characters match best. */
function charactersAt(model: Model, data: Uint8Array, width: number, INK: number): { glyphs: Glyph[]; fit: number } {
  const p = pieces(data, width, INK);
  const n = p.length;
  const cost = new Float64Array(n + 1).fill(Infinity);
  const from = new Int32Array(n + 1);
  const chosen: (Glyph | null)[] = new Array(n + 1).fill(null);
  cost[0] = 0;
  for (let i = 0; i < n; i++) {
    if (cost[i] === Infinity) continue;
    let gaps = 0;
    for (let j = i; j < n && j < i + 5; j++) {
      if (j > i) gaps += p[j].cut > 0 ? 0 : Math.max(0, p[j].x0 - p[j - 1].x1);
      const x0 = p[i].x0, x1 = p[j].x1;
      if (j > i && (x1 - x0 > 32 || gaps > 5)) break;
      let y0 = ROWS, y1 = 0, from0 = ROWS, to0 = 0;
      for (let k = i; k <= j; k++) {
        from0 = Math.min(from0, p[k].y0);
        to0 = Math.max(to0, p[k].y1);
      }
      for (let y = from0; y < to0; y++) {
        let hit = 0;
        for (let x = x0; x < x1; x++) if (data[y * width + x] > INK) hit++;
        if (hit > 0) {
          if (y < y0) y0 = y;
          y1 = y + 1;
        }
      }
      if (y1 <= y0) continue;
      const scores = match(model, data, width, x0, y0, x1, y1);
      let best = Infinity;
      for (let c = 0; c < scores.length; c++) if (scores[c] < best) best = scores[c];
      const total = cost[i] + (best * (x1 - x0 + 3)) / 14 + p[i].cut * 5 + gaps * 9 + 6;
      if (total < cost[j + 1]) {
        cost[j + 1] = total;
        from[j + 1] = i;
        chosen[j + 1] = { x0, x1, scores };
      }
    }
  }
  const out: Glyph[] = [];
  for (let k = n; k > 0; k = from[k]) {
    const g = chosen[k];
    if (g) out.unshift(g);
  }
  const ink = out.reduce((t, g) => t + g.x1 - g.x0, 0);
  const miss = out.reduce((t, g) => t + (g.x1 - g.x0) * Math.min(150, g.scores[bestOf(g.scores)]), 0);
  return { glyphs: out, fit: ink ? miss / ink : Infinity };
}

function characters(model: Model, data: Uint8Array, width: number): Glyph[] {
  let best = charactersAt(model, data, width, LEVELS[0]);
  for (const ink of LEVELS.slice(1)) {
    if (best.fit < 32) break; // clean print: no need to look harder
    const again = charactersAt(model, data, width, ink);
    if (again.fit < best.fit) best = again;
  }
  return best.glyphs;
}

const DIGITS = '0123456789';
/** Digits, and the letters that print just like them. */
const LIKE_DIGIT = /[0-9OoIlSBZ]/;

function bestOf(scores: Float32Array): number {
  let best = 0;
  for (let c = 1; c < scores.length; c++) if (scores[c] < scores[best]) best = c;
  return best;
}

/** Break characters into words at the spaces. Bill printers mostly use equal-width letters; allow for both kinds. */
function words(model: Model, glyphs: Glyph[]): Glyph[][] {
  if (glyphs.length === 0) return [];
  const seen = glyphs.map((g) => model.chars[bestOf(g.scores)]);
  const digit = (i: number) => LIKE_DIGIT.test(seen[i]);
  const mark = (i: number) => seen[i] === '.' || seen[i] === ',';
  const mid = (g: Glyph) => (g.x0 + g.x1) / 2;
  const steps = glyphs.slice(1).map((g, i) => mid(g) - mid(glyphs[i]));
  const near = steps.filter((s) => s < CAP * 1.15).sort((a, b) => a - b);
  const pitch = near[near.length >> 1] ?? CAP * 0.7;
  const even = near.filter((s) => Math.abs(s - pitch) < pitch * 0.09).length > near.length * 0.75 && near.length > 3;
  // Narrow letters come with narrow spaces.
  const widths = glyphs.map((g) => g.x1 - g.x0).sort((a, b) => a - b);
  const tight = Math.max(4.8, Math.min(6.5, widths[widths.length >> 1] * 0.48));
  const out: Glyph[][] = [[glyphs[0]]];
  for (let i = 1; i < glyphs.length; i++) {
    const gap = glyphs[i].x0 - glyphs[i - 1].x1;
    let space = even ? (steps[i - 1] > pitch * 1.5 && gap > 5) || gap > 17 : gap > tight;
    // Digits stand in equal columns, so a thin "1" leaves a gap that isn't a space.
    if (space && digit(i) && digit(i - 1) && steps[i - 1] < CAP * 0.95) space = false;
    if (space && ((mark(i) && digit(i - 1)) || (mark(i - 1) && digit(i))) && gap < 11) space = false;
    if (space) out.push([]);
    out[out.length - 1].push(glyphs[i]);
  }
  return out;
}

const NUMERIC = '0123456789.,-/:%';

/** Characters that many fonts draw almost the same. */
const LOOKALIKE = ['il1I!', 'oO0', 'sS5', 'bB8', 'gq9', 'zZ2'];

/** Spell a word, letting its neighbours settle look-alikes. */
export function spell(model: { chars: string }, scores: Float32Array[]): string {
  const { chars } = model;
  const pick = (s: Float32Array, ok: (c: string) => boolean) => {
    let best = -1;
    for (let c = 0; c < chars.length; c++) if (ok(chars[c]) && (best < 0 || s[c] < s[best])) best = c;
    return best;
  };
  const free = scores.map((s) => pick(s, () => true));
  const raw = free.map((c) => chars[c]).join('');
  // The tail of an "l" can read as a dot in the middle of a word: "Bil.l".
  const inner = free.findIndex((c, i) => chars[c] === '.' && i > 0 && /[a-z]/.test(chars[free[i - 1]]) && /[A-Za-z]/.test(chars[free[i - 2]] ?? '') && (i === free.length - 1 ? /l/.test(chars[free[i - 1]]) : /[a-z]/.test(chars[free[i + 1]])));
  if (inner > 0) return spell(model, scores.filter((_, i) => i !== inner));
  const extra = (allowed: string) =>
    scores.map((s, i) => Math.min(60, s[pick(s, (c) => allowed.includes(c))] - s[free[i]]));
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

  // Numbers: does it read nearly as well using only digits and number marks?
  const asNumber = extra(NUMERIC);
  const real = free.filter((c) => DIGITS.includes(chars[c])).length;
  const like = free.filter((c) => LIKE_DIGIT.test(chars[c])).length;
  const marks = free.filter((c) => /[^A-Za-z0-9]/.test(chars[c])).length;
  if (real > 0 && like + marks >= scores.length * 0.7 && sum(asNumber) < 14 * scores.length) {
    let text = scores.map((s) => chars[pick(s, (c) => NUMERIC.includes(c))]).join('');
    // Two columns printed close together: "510.001530.00".
    text = text.replace(/(\.\d\d)(?=\d+\.\d\d$)/, '$1 ');
    text = text.replace(/,(\d\d)$/, '.$1').replace(/(\d)[-:](\d\d)$/, (m, a, b) => (/[:-].*[:-]/.test(text) || text.length < 6 ? m : `${a}.${b}`));
    return text;
  }

  // Words: compare the whole word with known words of the same length.
  const letters = (c: string) => /[A-Za-z]/.test(c);
  const core = raw.replace(/[^A-Za-z0-9]+$/, '').length;
  const lead = raw.length - raw.replace(/^[^A-Za-z0-9]+/, '').length;
  const size = core - lead;
  const upper = scores.slice(lead, core).filter((s) => /[A-Z]/.test(chars[pick(s, letters)])).length;
  const style = (w: string) => (upper > size * 0.6 ? w.toUpperCase() : upper > 0 ? w[0].toUpperCase() + w.slice(1) : w);
  const nearest = (start: number, length: number) => {
    let word = '';
    let cost = Infinity;
    for (const w of wordsOfLength(length)) {
      let total = 0;
      for (let i = 0; i < length && total < cost; i++) {
        const s = scores[start + i];
        const miss = Math.min(s[chars.indexOf(w[i])], s[chars.indexOf(w[i].toUpperCase())]) - s[free[start + i]];
        total += Math.min(LOOKALIKE.some((g) => g.includes(w[i]) && g.includes(raw[start + i])) ? 6 : 45, miss);
      }
      if (total < cost) {
        cost = total;
        word = w;
      }
    }
    return { word, cost: cost / length };
  };
  if (size >= 2) {
    const whole = nearest(lead, size);
    if (whole.word && whole.cost < (size < 4 ? 5 : 9)) return raw.slice(0, lead) + style(whole.word) + raw.slice(core);
    // Two known words printed too close together: "GRANDTOTAL".
    for (let k = 3; k <= size - 3; k++) {
      const a = nearest(lead, k);
      if (a.cost > 4) continue;
      const b = nearest(lead + k, size - k);
      if (b.cost < 4) return `${raw.slice(0, lead)}${style(a.word)} ${style(b.word)}${raw.slice(core)}`;
    }
  }

  const volume = raw.match(/^([0-9OoIl]+)m[lI1i!]$/i); // "650ml"
  if (volume) return `${volume[1].replace(/[Oo]/g, '0').replace(/[Il]/g, '1')}ml`;

  // Otherwise keep the letters, tidying digits stranded inside a word and stray capitals.
  const letterCount = free.filter((c) => letters(chars[c])).length;
  if (letterCount >= raw.length * 0.5 && raw.length > 2 && !/^\d+[a-z]{1,2}$/i.test(raw)) {
    const text = scores
      .map((s, i) => {
        if (!/[0-9]/.test(chars[free[i]])) return chars[free[i]];
        const l = pick(s, letters);
        return s[l] - s[free[i]] < 14 ? chars[l] : chars[free[i]];
      })
      .join('');
    const caps = (text.match(/[A-Z]/g) ?? []).length, small = (text.match(/[a-z]/g) ?? []).length;
    return caps > small ? text.toUpperCase() : text[0] + text.slice(1).toLowerCase();
  }
  return raw;
}

export interface ReadResult {
  lines: OcrLine[];
}

/**
 * Read the printed text in a photo. `breathe` is awaited between lines, so the
 * app can keep drawing while a long bill is read.
 */
export async function readText(model: Model, photo: Gray, breathe?: () => Promise<void>): Promise<ReadResult> {
  let img = photo;
  let ink = new Uint8Array(0);
  let paper = new Uint8Array(0);
  let letters: Box[] = [];
  const look = () => {
    const map = inkMap(img, Math.max(12, Math.round(Math.max(img.width, img.height) / 55)));
    ink = map.ink as typeof ink;
    paper = map.paper as typeof paper;
    letters = letterBlobs(img, ink, paper);
    return measureText(letters);
  };
  let size = look();
  await breathe?.();
  if (size.pairs < 4) return { lines: [] };
  const tilted = Math.abs(size.slope) > 0.012;
  const tiny = size.height < 15 && img.width * img.height < 2_500_000;
  if (tilted || tiny) {
    if (tilted) img = level(img, size.slope);
    if (tiny) img = resize(img, 2);
    size = look();
  }

  const lines: OcrLine[] = [];
  for (const line of findLines(letters)) {
    await breathe?.();
    const s = straighten(ink, img.width, img.height, line);
    const found = words(model, characters(model, s.data, s.width));
    // The surroundings of a bill also have edges that look like letters. Real print matches well.
    const h = line.height;
    // Where the paper ends, its edge can look like a letter: drop a stray one with darkness beyond it.
    const brightness = (x: number) => {
      const cx = Math.round(x), cy = Math.round(line.base + line.slope * x - h / 2);
      let total = 0, n = 0;
      for (let y = cy - (h >> 1); y < cy + h / 2; y += 2) {
        for (let k = cx - (h >> 2); k <= cx + h / 4; k++) {
          total += y >= 0 && y < img.height && k >= 0 && k < img.width ? img.data[y * img.width + k] : 0;
          n++;
        }
      }
      return total / Math.max(1, n);
    };
    const middle = found[found.length >> 1];
    const sheet = middle ? paper[Math.round(line.base + line.slope * (s.x + middle[0].x0 / s.scale) - h / 2) * img.width + Math.round(s.x + middle[0].x0 / s.scale)] : 255;
    while (found.length > 1 && found[0].length < 3 && brightness(s.x + found[0][0].x0 / s.scale - h * 0.6) < sheet * 0.72) found.shift();
    while (found.length > 1 && found[found.length - 1].length < 3 && brightness(s.x + found[found.length - 1].at(-1)!.x1 / s.scale + h * 0.6) < sheet * 0.72) found.pop();
    const all = found.flat();
    const fits = all.map((g) => Math.min(...g.scores)).sort((a, b) => a - b);
    if (all.length === 0 || fits[fits.length >> 1] > 95) continue;
    const at = (c: number) => s.x + c / s.scale;
    const elements = found.map((word) => {
      const left = at(word[0].x0), right = at(word[word.length - 1].x1);
      const bottom = line.base + line.slope * ((left + right) / 2);
      return { text: spell(model, word.map((g) => g.scores)), frame: { left, right, top: bottom - line.height, bottom } };
    });
    // Words far apart are separate columns; hand them over separately.
    let run: typeof elements = [];
    const flush = () => {
      if (!run.length) return;
      const f = run.map((e) => e.frame);
      lines.push({
        text: run.map((e) => e.text).join(' '),
        frame: { left: f[0].left, right: f[f.length - 1].right, top: Math.min(...f.map((b) => b.top)), bottom: Math.max(...f.map((b) => b.bottom)) },
        elements: run.map((e) => ({ frame: e.frame })),
      });
      run = [];
    };
    for (const e of elements) {
      if (run.length && e.frame.left - run[run.length - 1].frame.right > line.height * 1.6) flush();
      run.push(e);
    }
    flush();
  }
  return { lines };
}
