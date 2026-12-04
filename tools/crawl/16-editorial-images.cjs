/**
 * 镜像 Inspiration 文章的配图（主图 + 区块内图片），登记进 img-extra-map.json
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'img-raw');
const SRC = path.join(__dirname, '..', '..', 'public', 'img');
fs.mkdirSync(RAW, { recursive: true });

const clean = u => String(u || '').replace(/&amp;/g, '&').trim();
const hashOf = u => crypto.createHash('sha1').update(clean(u).split('?')[0]).digest('hex').slice(0, 16);
const extOf = u => { const m = clean(u).split('?')[0].match(/\.(jpe?g|png|gif|webp)$/i); return m ? '.' + m[1].toLowerCase() : '.jpg'; };

/* 1. 从原始 JSON 深度收集所有图片地址（比汇总文件更全） */
const dir = path.join(WORK, 'raw', 'editorial');
const urls = new Set();
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.json')) continue;
  let t; try { t = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { continue; }
  for (const m of t.matchAll(/https:\/\/cdn\.sanity\.io\/images\/[^"\\\s]{10,200}/g)) urls.add(clean(m[0]));
  for (const m of t.matchAll(/https:\/\/images\.mathem\.se\/[^"\\\s]{10,220}/g)) urls.add(clean(m[0]));
}
console.log('文章图片地址:', urls.size);

const map = JSON.parse(fs.readFileSync(path.join(WORK, 'img-extra-map.json'), 'utf8'));
const already = new Set(fs.readdirSync(SRC).map(f => f.replace(/\.webp$/, '')));
const todo = [];
let added = 0;
for (const u of urls) {
  const h = hashOf(u);
  if (!map[u]) { map[u] = h; added++; }
  if (!already.has(h) && !fs.existsSync(path.join(RAW, h + extOf(u)))) todo.push([h, u]);
}
fs.writeFileSync(path.join(WORK, 'img-extra-map.json'), JSON.stringify(map, null, 1));
console.log(`新登记 ${added}  待下载 ${todo.length}`);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
function runBatch(chunk) {
  const cfg = [];
  for (const [h, u] of chunk) { cfg.push(`url = "${u}"`); cfg.push(`output = "${path.join(RAW, h + extOf(u)).replace(/\\/g, '/')}"`); }
  const f = path.join(RAW, `_cfg4-${process.pid}.txt`);
  fs.writeFileSync(f, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', ['--config', f, '--parallel', '--parallel-max', '12',
      '--retry', '3', '--retry-delay', '2', '--retry-all-errors', '--max-time', '60', '-sS', '-L',
      '-A', UA, '-H', 'Referer: https://www.mathem.se/', '-H', 'Accept: image/avif,image/webp,image/*,*/*;q=0.8'],
      { stdio: ['ignore', 'ignore', 'ignore'], maxBuffer: 32 << 20 });
  } catch (e) {}
  try { fs.unlinkSync(f); } catch (e) {}
}
const t0 = Date.now();
for (let i = 0; i < todo.length; i += 300) {
  runBatch(todo.slice(i, i + 300));
  console.log(`  ${Math.min(i + 300, todo.length)}/${todo.length}  ${((i + 300) / ((Date.now() - t0) / 1000)).toFixed(1)}/s`);
}
const bad = todo.filter(([h, u]) => { const f = path.join(RAW, h + extOf(u)); return !fs.existsSync(f) || fs.statSync(f).size < 400; });
console.log(bad.length ? `失败: ${bad.length}（多为 .tif 等不可服务资源）` : '全部成功');
if (bad.length) fs.writeFileSync(path.join(WORK, 'img-editorial-bad.json'), JSON.stringify(bad, null, 1));
