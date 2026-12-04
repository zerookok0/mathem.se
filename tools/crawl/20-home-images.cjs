/**
 * 通用补齐：把 img-extra-map.json 里已登记但 public/img 还没有的图下载到 img-raw（随后由 08-webp.py 转码）
 *   node tools/crawl/20-home-images.cjs
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'img-raw');
const SRC = path.resolve(__dirname, '..', '..', 'public', 'img');
fs.mkdirSync(RAW, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const extOf = (u) => { const m = String(u).split('?')[0].match(/\.(jpe?g|png|gif|webp|tif)$/i); return m ? '.' + m[1].toLowerCase() : '.jpg'; };
const hashOf = (u) => crypto.createHash('sha1').update(String(u).split('?')[0]).digest('hex').slice(0, 16);

const map = JSON.parse(fs.readFileSync(path.join(WORK, 'img-extra-map.json'), 'utf8'));
const have = new Set(fs.readdirSync(SRC).map(f => f.replace(/\.webp$/, '')));
const todo = [];
for (const [url, hash] of Object.entries(map)) {
  if (have.has(hash)) continue;
  if (fs.existsSync(path.join(RAW, hash + extOf(url)))) continue;
  todo.push([hash, url]);
}
console.log(`已镜像 ${have.size} 张；本次待下载 ${todo.length} 张`);

function runBatch(chunk) {
  const cfg = [];
  for (const [h, u] of chunk) { cfg.push(`url = "${u}"`); cfg.push(`output = "${path.join(RAW, h + extOf(u)).replace(/\\/g, '/')}"`); }
  const f = path.join(RAW, `_cfg20-${process.pid}.txt`);
  fs.writeFileSync(f, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', ['--config', f, '--parallel', '--parallel-max', '10', '--retry', '3', '--retry-delay', '2',
      '--retry-all-errors', '--max-time', '60', '-sS', '-L', '-A', UA,
      '-H', 'Referer: https://www.mathem.se/', '-H', 'Accept: image/avif,image/webp,image/*,*/*;q=0.8'],
      { stdio: ['ignore', 'ignore', 'ignore'], maxBuffer: 32 << 20 });
  } catch (e) {}
  try { fs.unlinkSync(f); } catch (e) {}
}
for (let i = 0; i < todo.length; i += 200) { runBatch(todo.slice(i, i + 200)); console.log(`  ${Math.min(i + 200, todo.length)}/${todo.length}`); }

const bad = todo.filter(([h, u]) => { const f = path.join(RAW, h + extOf(u)); return !fs.existsSync(f) || fs.statSync(f).size < 400; });
console.log(bad.length ? `失败 ${bad.length}: ${bad.map(b => b[1].slice(-40)).join(', ')}` : '全部成功');
