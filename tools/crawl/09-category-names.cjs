/**
 * 抓每个分类页的面包屑，取**官方分类名**（带 ä/ö/å 的正确写法）与父级名，
 * 输出 work/category-names.json —— 修正 slug 派生的名字。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const OUT = path.join(WORK, 'cat-raw');
fs.mkdirSync(OUT, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PARALLEL = Number(process.env.PARALLEL || 12);
const BATCH = Number(process.env.BATCH || 200);

const cats = JSON.parse(fs.readFileSync(path.join(WORK, 'categories.json'), 'utf8'));
console.log('categories:', cats.length);

const todo = cats.filter(c => !fs.existsSync(path.join(OUT, String(c.id) + '.html')));
console.log('att hämta:', todo.length);

function runBatch(chunk) {
  const cfg = [];
  for (const c of chunk) {
    cfg.push(`url = "${c.url}"`);
    cfg.push(`output = "${path.join(OUT, String(c.id) + '.html').replace(/\\/g, '/')}"`);
  }
  const f = path.join(OUT, `_cfg-${process.pid}.txt`);
  fs.writeFileSync(f, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', ['--config', f, '--parallel', '--parallel-max', String(PARALLEL),
      '--retry', '3', '--retry-delay', '2', '--retry-all-errors', '--max-time', '60', '-sS', '-L',
      '-A', UA, '-H', 'Accept: text/html', '-H', 'Accept-Language: sv-SE,sv;q=0.9'],
      { stdio: ['ignore', 'ignore', 'ignore'], maxBuffer: 32 << 20 });
  } catch (e) {}
  try { fs.unlinkSync(f); } catch (e) {}
}

let done = 0;
for (let i = 0; i < todo.length; i += BATCH) {
  runBatch(todo.slice(i, i + BATCH));
  done += Math.min(BATCH, todo.length - i);
  console.log(`  ${done}/${todo.length}`);
}

const decode = s => s.replace(/&amp;/g, '&').replace(/&ouml;/g, 'ö').replace(/&auml;/g, 'ä').replace(/&aring;/g, 'å')
  .replace(/&Ouml;/g, 'Ö').replace(/&Auml;/g, 'Ä').replace(/&Aring;/g, 'Å')
  .replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').trim();

const names = {};
let miss = 0;
for (const c of cats) {
  const f = path.join(OUT, String(c.id) + '.html');
  if (!fs.existsSync(f)) { miss++; continue; }
  const html = fs.readFileSync(f, 'utf8');
  const m = html.match(/"@type":"BreadcrumbList"([\s\S]{0,3000}?)<\/script>/);
  if (!m) { miss++; continue; }
  const items = [...m[1].matchAll(/"name":"([^"]+)"/g)].map(x => decode(x[1]));
  if (!items.length) { miss++; continue; }
  names[c.id] = { name: items[items.length - 1], parents: items.slice(1, -1) };
}
console.log(`namn hittade: ${Object.keys(names).length} / ${cats.length} (miss ${miss})`);
fs.writeFileSync(path.join(WORK, 'category-names.json'), JSON.stringify(names, null, 1));

const changed = cats.filter(c => names[c.id] && names[c.id].name !== c.name);
console.log('namn som ändras:', changed.length);
console.log('exempel:', changed.slice(0, 12).map(c => `${c.id}: "${c.name}" -> "${names[c.id].name}"`).join('\n  '));
