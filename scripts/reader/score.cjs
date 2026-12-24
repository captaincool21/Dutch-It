// Read every test bill and count what came out right.
// Usage: node score.cjs BUILD_DIR BILL_DIR [-v (show text) | -m (show mistakes)]
const fs = require('fs');
const path = require('path');
const jpeg = require('jpeg-js');
const [build, dir, verbose, shard, shards] = process.argv.slice(2);
if (!shard) {
  // Share the bills between a few processes and add up their counts.
  const n = Math.max(1, Math.min(6, Math.floor(require('os').cpus().length / 2)));
  const { spawn } = require('child_process');
  const runs = Array.from({ length: n }, (_, i) => new Promise((done) => {
    const p = spawn(process.execPath, [__filename, build, dir, verbose || '-', String(i), String(n)]);
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.pipe(process.stderr);
    p.on('close', () => done(out));
  }));
  Promise.all(runs).then((outs) => {
    const sum = {}, byFont = {};
    for (const o of outs) {
      const at = o.lastIndexOf('@@');
      process.stdout.write(o.slice(0, at));
      const r = JSON.parse(o.slice(at + 2));
      for (const k in r.sum) sum[k] = (sum[k] ?? 0) + r.sum[k];
      for (const k in r.byFont) { const b = (byFont[k] ??= [0, 0]); b[0] += r.byFont[k][0]; b[1] += r.byFont[k][1]; }
    }
    report(sum, byFont);
  });
  return;
}
const lib = (f) => require(path.resolve(build, f));
const { grayFromRgba } = lib('vision/image.js');
const { readText } = lib('vision/read.js');
const { decodeModel } = lib('vision/classify.js');
const { MODEL } = lib('vision/model.js');
const { parseReceiptLines, groupIntoRows } = lib('receipt-parser.js');
const model = decodeModel(MODEL);
const sum = { bills: 0, items: 0, amounts: 0, names: 0, qty: 0, totals: 0, perfect: 0, ms: 0 };
const byFont = {};
(async () => {
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jpg')).filter((_, i) => i % shards === Number(shard))) {
  const j = jpeg.decode(fs.readFileSync(path.join(dir, f)), { useTArray: true });
  const t = Date.now();
  const { lines } = await readText(model, grayFromRgba(j.data, j.width, j.height));
  sum.ms += Date.now() - t;
  if (verbose === '-v') console.log('==', f, j.width, j.height, '\n' + groupIntoRows(lines).join('\n'));
  const truth = path.join(dir, f.replace('.jpg', '.json'));
  if (!fs.existsSync(truth)) continue;
  const want = JSON.parse(fs.readFileSync(truth, 'utf8'));
  const { bill } = parseReceiptLines(lines);
  sum.bills++;
  let good = 0;
  want.items.forEach(([name, q, amount], i) => {
    sum.items++;
    const got = bill.items[i];
    const tell = () => verbose === '-m' && console.log(f, want.font, JSON.stringify([name, q, amount]), '->', got ? JSON.stringify([got.name, got.quantity, got.amount]) : 'missing');
    if (!got || got.amount !== amount || got.quantity !== q || got.name.toLowerCase() !== name.toLowerCase()) tell();
    if (!got) return;
    if (got.amount === amount) { sum.amounts++; good++; }
    if (got.quantity === q) sum.qty++;
    if (got.name.toLowerCase() === name.toLowerCase()) sum.names++;
  });
  if (bill.printedTotal === want.total) sum.totals++;
  if (good === want.items.length && bill.items.length === good && bill.printedTotal === want.total) sum.perfect++;
  const b = (byFont[want.font] ??= [0, 0]);
  b[0] += good; b[1] += want.items.length;
}
process.stdout.write('@@' + JSON.stringify({ sum, byFont }));
})();

function report(sum, byFont) {
  const pc = (a, b) => `${a}/${b} (${Math.round((100 * a) / b)}%)`;
  if (!sum.bills) return;
  console.log('item amounts', pc(sum.amounts, sum.items), '| names', pc(sum.names, sum.items), '| quantities', pc(sum.qty, sum.items));
  console.log('totals', pc(sum.totals, sum.bills), '| every amount right', pc(sum.perfect, sum.bills), '|', Math.round(sum.ms / sum.bills), 'ms each');
  console.log(Object.entries(byFont).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', '));
}
