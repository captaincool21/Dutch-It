// Score the bill reader on real photos: npm run score
//
// Put .jpg photos in bills/. The first run writes an answer file next to each one, filled in with
// what the reader saw. Correct it against the paper bill, set "checked" to true, and run again.
//   npm run score -- --save   remember this score, to compare later runs with
//   npm run score -- --text   also show the text read from each photo
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort } = require('worker_threads');

const ROOT = path.resolve(__dirname, '../..');
const BILLS = path.join(ROOT, 'bills');
const SAVED = path.join(BILLS, 'saved-score.json');

// Load the app's own TypeScript files as they are, so there is nothing to build or keep in step.
const ts = require('typescript');
require.extensions['.ts'] = (module, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(outputText, file);
};
const { compare, draftAnswer, answerProblems } = require('./compare.ts');

// ---------------------------------------------------------------- reading photos (in the background)

function work() {
  const jpeg = require('jpeg-js');
  const { grayFromRgba } = require('../../src/lib/vision/image.ts');
  const { readText } = require('../../src/lib/vision/read.ts');
  const { decodeModel } = require('../../src/lib/vision/classify.ts');
  const { MODEL } = require('../../src/lib/vision/model.ts');
  const { groupIntoRows, parseReceiptLines } = require('../../src/lib/receipt-parser.ts');
  const model = decodeModel(MODEL);
  parentPort.on('message', async (file) => {
    try {
      const bytes = fs.readFileSync(path.join(BILLS, file));
      const photo = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 2048, maxResolutionInMP: 200 });
      const gray = upright(shrink(grayFromRgba(photo.data, photo.width, photo.height)), turnOf(bytes));
      const start = Date.now();
      const { lines } = await readText(model, gray);
      const { bill } = parseReceiptLines(lines);
      parentPort.postMessage({ file, bill, rows: groupIntoRows(lines), ms: Date.now() - start });
    } catch (e) {
      parentPort.postMessage({ file, error: e.message });
    }
  });
}

/** Same size as the app uses (PIXELS in src/lib/scan.ts), averaging the pixels that are merged. */
function shrink(img) {
  const f = Math.sqrt(2_000_000 / (img.width * img.height));
  if (f >= 1) return img;
  const width = Math.round(img.width * f), height = Math.round(img.height * f);
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor((y * img.height) / height), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.height) / height));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x * img.width) / width), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.width) / width));
      let sum = 0;
      for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) sum += img.data[v * img.width + u];
      data[y * width + x] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return { width, height, data };
}

/** Phones often store a photo sideways with a note saying how to turn it (EXIF orientation). */
function turnOf(b) {
  for (let at = 2; at + 4 < b.length && b[at] === 0xff && b[at + 1] !== 0xda; at += 2 + b.readUInt16BE(at + 2)) {
    if (b[at + 1] !== 0xe1 || b.toString('latin1', at + 4, at + 8) !== 'Exif') continue;
    const tiff = at + 10;
    const little = b.toString('latin1', tiff, tiff + 2) === 'II';
    const u16 = (p) => (little ? b.readUInt16LE(p) : b.readUInt16BE(p));
    const u32 = (p) => (little ? b.readUInt32LE(p) : b.readUInt32BE(p));
    const list = tiff + u32(tiff + 4);
    for (let i = 0; i < u16(list); i++) if (u16(list + 2 + i * 12) === 0x0112) return u16(list + 10 + i * 12);
  }
  return 1;
}

function upright(img, turn) {
  if (![3, 6, 8].includes(turn)) return img;
  const { width: w, height: h } = img;
  const [width, height] = turn === 3 ? [w, h] : [h, w];
  const data = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const [u, v] = turn === 3 ? [w - 1 - x, h - 1 - y] : turn === 6 ? [h - 1 - y, x] : [y, w - 1 - x];
      data[v * width + u] = img.data[i];
    }
  }
  return { width, height, data };
}

/** Read every photo, a few at a time, leaving at least half the computer free. */
function readAll(files) {
  const todo = [...files], results = [];
  const count = Math.min(files.length, 6, Math.max(1, Math.floor(os.cpus().length / 2)));
  return Promise.all(Array.from({ length: count }, () => new Promise((resolve, reject) => {
    const worker = new Worker(__filename);
    const next = () => (todo.length ? worker.postMessage(todo.shift()) : worker.terminate().then(resolve));
    worker.on('message', (r) => { results.push(r); next(); });
    worker.on('error', reject);
    next();
  }))).then(() => results.sort((a, b) => a.file.localeCompare(b.file)));
}

// ---------------------------------------------------------------- the report

const answerFile = (photo) => photo.replace(/\.jpe?g$/i, '.json');
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');

/** One dish per line, so it is quick to correct by hand. */
function writeAnswer(file, a) {
  const row = (x) => '    { ' + Object.entries(x).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ') + ' }';
  const list = (xs) => (xs.length ? `[\n${xs.map(row).join(',\n')}\n  ]` : '[]');
  fs.writeFileSync(file, `{\n  "checked": false,\n  "dishes": ${list(a.dishes)},\n  "charges": ${list(a.charges)},\n  "total": ${JSON.stringify(a.total)}\n}\n`);
}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.find((a) => a !== '--save' && a !== '--text');
  if (unknown) return fail(`Unknown option ${unknown}. Use --save or --text.`);
  fs.mkdirSync(BILLS, { recursive: true });
  const all = fs.readdirSync(BILLS);
  const photos = all.filter((f) => /\.jpe?g$/i.test(f));
  const other = all.filter((f) => /\.(heic|heif|png|webp|pdf)$/i.test(f));
  if (other.length) console.log(`Skipped, only .jpg photos can be scored: ${other.join(', ')}\n`);
  if (!photos.length) return console.log('Put photos of bills (.jpg) in the bills folder, then run this again.');
  const twins = photos.filter((f, i) => photos.findIndex((g) => answerFile(g).toLowerCase() === answerFile(f).toLowerCase()) !== i);
  if (twins.length) return fail(`Two photos share a name: ${twins.join(', ')}. Rename one of them.`);

  const results = await readAll(photos);
  const scores = {}, drafted = [], waiting = [], broken = [];
  let ms = 0;
  for (const { file, bill, rows, ms: took, error } of results) {
    if (args.includes('--text') && rows) console.log(`--- ${file}\n${rows.join('\n')}\n`);
    if (error) { broken.push(`${file}: could not be opened (${error})`); continue; }
    const answerPath = path.join(BILLS, answerFile(file));
    if (!fs.existsSync(answerPath)) {
      writeAnswer(answerPath, draftAnswer(bill));
      drafted.push(answerFile(file));
      continue;
    }
    let want;
    try {
      want = JSON.parse(fs.readFileSync(answerPath, 'utf8').replace(/^\uFEFF/, ''));
    } catch (e) {
      broken.push(`${answerFile(file)}: not valid JSON, look for a missing comma or quote (${e.message})`);
      continue;
    }
    if (want?.checked !== true) { waiting.push(answerFile(file)); continue; }
    const problems = answerProblems(want);
    if (problems.length) { broken.push(`${answerFile(file)}: ${problems[0]}`); continue; }
    scores[file] = compare(want, bill, rows);
    ms += took;
  }

  report(scores, ms);
  const list = (title, names) => names.length && console.log(`\n${title}\n${names.map((n) => `  ${n}`).join('\n')}`);
  list('New answer files. Correct them against the paper bill, then set "checked" to true:', drafted);
  list('Not scored, because "checked" is still false:', waiting);
  list('Not scored, because something is wrong:', broken);
  if (broken.length) process.exitCode = 1;

  const count = Object.keys(scores).length;
  if (count && fs.existsSync(SAVED)) changes(JSON.parse(fs.readFileSync(SAVED, 'utf8')), scores);
  if (args.includes('--save')) {
    if (!count) return fail('\nNothing to save: no bill was scored.');
    writeJson(SAVED, scores);
    console.log('\nSaved. Later runs will be compared with this score.');
  }
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function report(scores, ms) {
  const list = Object.values(scores);
  if (!list.length) return console.log('No checked bills to score yet.');
  const sum = (pick) => list.reduce((s, x) => s + Number(pick(x)), 0);
  const line = (label, right, all) => console.log(`${label.padEnd(26)}${all ? `${right} of ${all}`.padEnd(12) + `${Math.floor((100 * right) / all)}%` : 'none'}`);
  for (const [file, s] of Object.entries(scores)) {
    console.log(`${s.perfect ? 'perfect    ' : s.moneyRight ? 'money right' : 'WRONG      '} ${file}`);
    for (const m of s.mistakes) console.log(`              ${m.text}  [${m.cause}]`);
  }
  const dishes = sum((s) => s.dishes);
  console.log('');
  line('Bills with money right', sum((s) => s.moneyRight), list.length);
  line('Bills with nothing to fix', sum((s) => s.perfect), list.length);
  line('Dishes found', sum((s) => s.found), dishes);
  line('Dish amounts right', sum((s) => s.amounts), dishes);
  line('Dish names right', sum((s) => s.names), dishes);
  line('Quantities right', sum((s) => s.quantities), dishes);
  line('Charges right', sum((s) => s.chargesRight), sum((s) => s.charges));
  line('Printed totals read', sum((s) => s.totalRead), sum((s) => s.hasTotal));
  console.log(`${'Not really dishes'.padEnd(26)}${sum((s) => s.extra)}`);
  const by = (cause) => sum((s) => s.mistakes.filter((m) => m.cause === cause).length);
  console.log(`\nMistakes from misread letters: ${by('letters')}. From text taken for the wrong thing: ${by('sorting')}.`);
  console.log(`About ${(ms / list.length / 1000).toFixed(1)} s per bill on this computer.`);
  if (list.length < 30) console.log(`Only ${list.length} ${list.length === 1 ? 'bill' : 'bills'} so far: treat the percentages as a rough hint.`);
}

function changes(before, now) {
  const both = Object.keys(now).filter((f) => before[f]);
  if (!both.length) return;
  const marks = (s) => s.mistakes.length;
  const better = both.filter((f) => marks(now[f]) < marks(before[f]));
  const worse = both.filter((f) => marks(now[f]) > marks(before[f]));
  const total = (x) => both.reduce((s, f) => s + marks(x[f]), 0);
  console.log(`\nSince the saved score, on the same ${both.length} ${both.length === 1 ? 'bill' : 'bills'}: ${total(before)} -> ${total(now)} mistakes.`);
  if (better.length) console.log(`  Better: ${better.join(', ')}`);
  if (worse.length) console.log(`  Worse:  ${worse.join(', ')}`);
}

if (isMainThread) main();
else work();
