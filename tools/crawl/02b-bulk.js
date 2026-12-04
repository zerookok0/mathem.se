// Fast bulk fetcher for product records: uses curl's own parallel engine.
// Writes one JSON per product into work/raw/products/<id>.json and skips existing files.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const OUT = path.join(WORK, 'raw', 'products');
fs.mkdirSync(OUT, { recursive: true });

const UA = 'Mathem-Clone-Crawler-Bot/1.0 (+local dev fixture)';
const PARALLEL = Number(process.env.PARALLEL || 12);
const BATCH = Number(process.env.BATCH || 300);
const MAX = Number(process.env.MAX || 0);

const ids = JSON.parse(fs.readFileSync(path.join(WORK, 'product-ids.json'), 'utf8'));
const todo = ids.filter(x => !fs.existsSync(path.join(OUT, x.id + '.json')));
const list = MAX ? todo.slice(0, MAX) : todo;
console.log(`products: total=${ids.length} todo=${todo.length} thisRun=${list.length} parallel=${PARALLEL}`);

let done = 0;
const t0 = Date.now();

function runBatch(chunk) {
  const cfg = [];
  for (const item of chunk) {
    const url = `https://www.mathem.se/api/v1/products/${item.id}/`;
    const out = path.join(OUT, item.id + '.json');
    // curl 配置：一行一个 url，支持 per-transfer 选项
    cfg.push(`url = "${url}"`);
    cfg.push(`output = "${out.replace(/\\/g, '/')}"`);
  }
  const cfgFile = path.join(OUT, `_cfg-${process.pid}.txt`);
  fs.writeFileSync(cfgFile, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', [
      '--config', cfgFile,
      '--parallel', '--parallel-max', String(PARALLEL),
      '--retry', '3', '--retry-delay', '2', '--retry-all-errors',
      '--max-time', '90', '-sS', '-L',
      '-A', UA, '-H', 'Accept-Language: sv-SE,sv;q=0.9', '-H', 'Accept: application/json',
    ], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    // curl exits non-zero when any transfer fails; individual misses are retried below
  }
  try { fs.unlinkSync(cfgFile); } catch (e) {}
}

const batches = [];
for (let i = 0; i < list.length; i += BATCH) batches.push(list.slice(i, i + BATCH));

for (const b of batches) {
  runBatch(b);
  done += b.length;
  const secs = (Date.now() - t0) / 1000;
  const rate = done / secs;
  const left = (list.length - done) / (rate || 1);
  console.log(`  ${done}/${list.length}  ${rate.toFixed(1)}/s  eta ${Math.round(left)}s`);
}

// how many landed?
const have = fs.readdirSync(OUT).filter(f => /^\d+\.json$/.test(f)).length;
console.log(`files present: ${have}`);
// report missing/empty
const bad = [];
for (const item of list) {
  const f = path.join(OUT, item.id + '.json');
  if (!fs.existsSync(f) || fs.statSync(f).size < 200) bad.push(item.id);
}
if (bad.length) {
  fs.writeFileSync(path.join(WORK, 'products-bad.json'), JSON.stringify(bad, null, 1));
  console.log(`bad/missing: ${bad.length} -> work/products-bad.json`);
} else console.log('all good');
