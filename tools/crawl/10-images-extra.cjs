/**
 * 补齐剩余图：多图商品的图集、首页轮播（sanity）、部门磁贴、认证/保鲜图标。
 * 产出 tools/crawl/work/img-extra-map.json：{ 完整URL(去 &amp;) : hash }，供 build-data 精确改写。
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const RAW_IMG = path.join(WORK, 'img-raw');
const SRC_IMG = path.join(__dirname, '..', '..', 'public', 'img');
fs.mkdirSync(RAW_IMG, { recursive: true });

const clean = u => String(u || '').replace(/&amp;/g, '&').replace(/&#x2F;/g, '/').trim();
const hashOf = u => crypto.createHash('sha1').update(clean(u).split('?')[0]).digest('hex').slice(0, 16);
const extOf = u => {
  const p = clean(u).split('?')[0];
  const m = p.match(/\.(jpe?g|png|gif|webp)$/i);
  return m ? '.' + m[1].toLowerCase() : '.jpg';
};

/* ---------- 1. 收集所有还没镜像的图址 ---------- */
const candidates = [];
const push = (u) => { const c = clean(u); if (/^https?:/i.test(c)) candidates.push(c); };

// ① 多图商品的附加图（含首图，作为兜底）
const raw = zlib.gunzipSync(fs.readFileSync(path.join(WORK, 'raw', 'products.ndjson.gz'))).toString('utf8');
for (const line of raw.split('\n')) {
  if (!line.trim()) continue;
  let p; try { p = JSON.parse(line); } catch { continue; }
  for (const img of (p.images || [])) {
    if (img.large && img.large.url) push(img.large.url);
    if (img.thumbnail && img.thumbnail.url) push(img.thumbnail.url);
  }
  for (const c of (p.client_classifiers || [])) if (c.image_url) push(c.image_url);
}
// ② 首页轮播（catalog.json 里混了 sanity 与 mathem 两边）
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'data', 'catalog.json'), 'utf8'));
for (const h of (catalog.hero || [])) if (h.img) push(h.img);
// ③ 抓取时记录到的首页 banner/磁贴图
const banners = JSON.parse(fs.readFileSync(path.join(WORK, 'home-banners.json'), 'utf8'));
for (const b of banners) push(b);

// 去重 + 剔掉已镜像的
const uniq = [...new Set(candidates)];
const already = new Set(fs.readdirSync(SRC_IMG).map(f => f.replace(/\.webp$/, '')));
const todo = [];
const map = {};
for (const u of uniq) {
  const h = hashOf(u);
  map[u] = h;
  if (!already.has(h) && !fs.existsSync(path.join(RAW_IMG, h + extOf(u)))) todo.push([h, u]);
}
fs.writeFileSync(path.join(WORK, 'img-extra-map.json'), JSON.stringify(map, null, 1));
console.log(`候选图址: ${uniq.length}  已镜像: ${uniq.length - todo.length}  待下载: ${todo.length}`);

/* ---------- 2. 下载（curl --parallel） ---------- */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PARALLEL = Number(process.env.PARALLEL || 10);
const BATCH = Number(process.env.BATCH || 200);

function runBatch(chunk) {
  const cfg = [];
  for (const [h, u] of chunk) {
    cfg.push(`url = "${u}"`);
    cfg.push(`output = "${path.join(RAW_IMG, h + extOf(u)).replace(/\\/g, '/')}"`);
  }
  const f = path.join(RAW_IMG, `_cfg2-${process.pid}.txt`);
  fs.writeFileSync(f, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', ['--config', f, '--parallel', '--parallel-max', String(PARALLEL),
      '--retry', '3', '--retry-delay', '2', '--retry-all-errors', '--max-time', '60', '-sS', '-L',
      '-A', UA, '-H', 'Referer: https://www.mathem.se/',
      '-H', 'Accept: image/avif,image/webp,image/apng,image/*,*/*;q=0.8'],
      { stdio: ['ignore', 'ignore', 'ignore'], maxBuffer: 32 << 20 });
  } catch (e) {}
  try { fs.unlinkSync(f); } catch (e) {}
}

for (let i = 0; i < todo.length; i += BATCH) {
  runBatch(todo.slice(i, i + BATCH));
  console.log(`  ${Math.min(i + BATCH, todo.length)}/${todo.length}`);
}

const bad = todo.filter(([h, u]) => {
  const f = path.join(RAW_IMG, h + extOf(u));
  return !fs.existsSync(f) || fs.statSync(f).size < 500;
});
if (bad.length) {
  fs.writeFileSync(path.join(WORK, 'img-extra-bad.json'), JSON.stringify(bad, null, 1));
  console.log(`失败/过小: ${bad.length} -> work/img-extra-bad.json`);
} else console.log('全部下载成功');
