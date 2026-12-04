/**
 * 全量商品图镜像：从抓取到的**带签名原图址**下载到本地，按内容哈希命名（天然去重）。
 * 下载到 tools/crawl/work/img-raw/，随后由 08-webp.cjs 转成 WebP 放进 public/img/。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const DPATH = path.join(ROOT, 'src', 'data', 'index-light.json');
const OUT = path.join(__dirname, 'work', 'img-raw');
fs.mkdirSync(OUT, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PARALLEL = Number(process.env.PARALLEL || 12);
const BATCH = Number(process.env.BATCH || 400);

const light = JSON.parse(fs.readFileSync(DPATH, 'utf8'));
const urls = new Map(); // hash -> url
const urlToHash = new Map();
let noImg = 0;
for (const row of light) {
  const big = row[12];
  const thumb = row[13];
  if (!big) { noImg++; continue; }
  for (const u of [big, thumb]) {
    if (!u || !u.startsWith('http')) continue;
    if (urlToHash.has(u)) continue;
    const hash = crypto.createHash('sha1').update(u.split('?')[0]).digest('hex').slice(0, 16);
    urlToHash.set(u, hash);
    if (!urls.has(hash)) urls.set(hash, u);
  }
}
console.log(`products: ${light.length} (utan bild: ${noImg})  unika bilder: ${urls.size}`);

// 写出 url -> hash 映射（转码后由 build-data 用来生成 /img/<hash>.webp）
fs.writeFileSync(path.join(__dirname, 'work', 'img-url-map.json'), JSON.stringify(Object.fromEntries(urlToHash)));

const todo = [...urls.entries()].filter(([hash]) => {
  const ext = path.extname(urls.get(hash).split('?')[0].toLowerCase()) || '.jpg';
  return !fs.existsSync(path.join(OUT, hash + ext)) && !fs.existsSync(path.join(OUT, hash + '.webp'));
});
console.log(`att hämta: ${todo.length} (återupptar från cache)`);

function runBatch(chunk) {
  const cfg = [];
  for (const [hash, url] of chunk) {
    const ext = path.extname(url.split('?')[0].toLowerCase()) || '.jpg';
    const dest = path.join(OUT, hash + ext).replace(/\\/g, '/');
    cfg.push(`url = "${url}"`);
    cfg.push(`output = "${dest}"`);
  }
  const cfgFile = path.join(OUT, `_cfg-${process.pid}.txt`);
  fs.writeFileSync(cfgFile, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', [
      '--config', cfgFile,
      '--parallel', '--parallel-max', String(PARALLEL),
      '--retry', '3', '--retry-delay', '2', '--retry-all-errors',
      '--max-time', '60', '-sS', '-L',
      '-A', UA, '-H', 'Referer: https://www.mathem.se/',
      '-H', 'Accept: image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    ], { stdio: ['ignore', 'ignore', 'ignore'], maxBuffer: 32 << 20 });
  } catch (e) { /* 个别失败走重跑 */ }
  try { fs.unlinkSync(cfgFile); } catch (e) {}
}

const t0 = Date.now();
let done = 0;
for (let i = 0; i < todo.length; i += BATCH) {
  const b = todo.slice(i, i + BATCH);
  runBatch(b);
  done += b.length;
  const rate = done / ((Date.now() - t0) / 1000);
  console.log(`  ${done}/${todo.length}  ${rate.toFixed(1)}/s`);
}

const have = fs.readdirSync(OUT).filter(f => !f.startsWith('_'));
console.log(`nedladdade filer: ${have.length}`);
const bad = [...urls.entries()].filter(([hash, url]) => {
  const ext = path.extname(url.split('?')[0].toLowerCase()) || '.jpg';
  const f = path.join(OUT, hash + ext);
  return !fs.existsSync(f) || fs.statSync(f).size < 900;
});
if (bad.length) {
  fs.writeFileSync(path.join(__dirname, 'work', 'img-bad.json'), JSON.stringify(bad.map(([h, u]) => ({ h, u })), null, 1));
  console.log(`trasiga/saknade: ${bad.length} -> work/img-bad.json`);
} else console.log('alla bilder hämtade');
