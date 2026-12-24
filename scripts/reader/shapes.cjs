// Step 2 of building the letter table: run the app's own describe() on every drawn letter.
// Usage: node shapes.cjs BUILD_DIR DATA_DIR   (BUILD_DIR = compiled src/lib/vision)
const fs = require('fs');
const path = require('path');
const [build, dir] = process.argv.slice(2);
const { describe, FEATURES, ROWS } = require(path.resolve(build, 'features.js'));
const COLS = 56;
const { labels } = JSON.parse(fs.readFileSync(dir + '/labels.json', 'utf8'));
const px = new Uint8Array(fs.readFileSync(dir + '/glyphs.bin'));
const out = new Float32Array(labels.length * FEATURES);
const f = new Float32Array(FEATURES);
const keep = [];
let n = 0;
for (let i = 0; i < labels.length; i++) {
  const g = px.subarray(i * ROWS * COLS, (i + 1) * ROWS * COLS);
  const t = 95 + ((i * 37) % 90);
  let x0 = COLS, x1 = 0, y0 = ROWS, y1 = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g[y * COLS + x] > t) {
    // Ignore lone specks of noise.
    let near = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g[(y + dy) * COLS + x + dx] > t) near++;
    if (near < 2) continue;
    if (x < x0) x0 = x; if (x + 1 > x1) x1 = x + 1; if (y < y0) y0 = y; if (y + 1 > y1) y1 = y + 1;
  }
  if (x1 <= x0) continue;
  describe(g, COLS, x0, y0, x1, y1, f);
  out.set(f, n++ * FEATURES);
  keep.push(labels[i]);
}
fs.writeFileSync(dir + '/shapes.bin', Buffer.from(out.buffer, 0, n * FEATURES * 4));
fs.writeFileSync(dir + '/kept.json', JSON.stringify({ labels: keep, features: FEATURES }));
console.log(n, 'shapes of', FEATURES);
