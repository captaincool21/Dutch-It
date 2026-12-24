import { describe, FEATURES } from './features';

/** The letter table built by scripts/reader. See model.ts. */
export interface Model {
  /** One character per class. */
  chars: string;
  /** Numbers kept per character after projection. */
  dims: number;
  /** FEATURES x dims projection, and the offset taken off afterwards. */
  matrix: Float32Array;
  offset: Float32Array;
  /** Typical examples: `dims` numbers each, and the class each belongs to. */
  examples: Float32Array;
  owner: Uint8Array;
}

export function decodeModel(raw: { chars: string; dims: number; scales: number[]; data: string }): Model {
  const text = atob(raw.data);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i);
  const { dims, scales } = raw;
  const signed = new Int8Array(bytes.buffer);
  const matrix = new Float32Array(FEATURES * dims);
  for (let f = 0; f < FEATURES; f++) for (let d = 0; d < dims; d++) matrix[f * dims + d] = signed[f * dims + d] * scales[d];
  let at = matrix.length;
  const count = (bytes.length - at) / (dims + 1);
  const examples = new Float32Array(count * dims);
  for (let i = 0; i < examples.length; i++) examples[i] = signed[at + i] * scales[dims];
  at += examples.length;
  return { chars: raw.chars, dims, matrix, offset: Float32Array.from(scales.slice(dims + 1)), examples, owner: bytes.slice(at) };
}

const shape = new Float32Array(FEATURES);

/** How far a character's shape is from each class (0 = identical). Smaller is a better match. */
export function match(model: Model, line: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number): Float32Array {
  const { dims, matrix, offset, examples, owner, chars } = model;
  describe(line, w, x0, y0, x1, y1, shape);
  const v = new Float32Array(dims);
  for (let f = 0; f < FEATURES; f++) {
    const s = shape[f];
    if (s === 0) continue;
    for (let d = 0, o = f * dims; d < dims; d++) v[d] += s * matrix[o + d];
  }
  for (let d = 0; d < dims; d++) v[d] -= offset[d];
  const best = new Float32Array(chars.length).fill(1e6);
  for (let e = 0, o = 0; e < owner.length; e++, o += dims) {
    const c = owner[e];
    let sum = 0;
    for (let d = 0; d < dims; d++) {
      const diff = v[d] - examples[o + d];
      sum += diff * diff;
      // Dimensions are sorted most telling first, so hopeless examples stop early.
      if (sum > best[c]) break;
    }
    if (sum < best[c]) best[c] = sum;
  }
  return best;
}
