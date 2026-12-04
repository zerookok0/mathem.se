/**
 * 孤儿图片检查/清理：找出 public/img 里没有被任何数据引用的 *.webp。
 *   node tools/find-orphan-images.mjs          # 只报告
 *   node tools/find-orphan-images.mjs --delete # 删除（需先跑过 npm run build 确认无引用）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'src', 'data');
const IMG = path.join(ROOT, 'public', 'img');
const doDelete = process.argv.includes('--delete');

const referenced = new Set();
const scan = (file) => {
  let t;
  try { t = fs.readFileSync(file, 'utf8'); } catch { return; }
  for (const m of t.matchAll(/\/img\/([0-9a-f]{16})\.webp/g)) referenced.add(m[1]);
};
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(json|txt)$/.test(e.name)) scan(p);
  }
};
walk(DATA);

const files = fs.readdirSync(IMG).filter(f => f.endsWith('.webp'));
const orphans = files.filter(f => !referenced.has(f.replace(/\.webp$/, '')));

let bytes = 0;
for (const f of orphans) { try { bytes += fs.statSync(path.join(IMG, f)).size; } catch {} }

console.log(`图片文件 ${files.length}；数据引用 ${referenced.size}；孤儿 ${orphans.length}（${(bytes / 1048576).toFixed(1)} MB）`);
if (orphans.length) {
  console.log('孤儿样例:', orphans.slice(0, 8).join(', '));
  fs.writeFileSync(path.join(ROOT, 'tools', 'orphan-images.json'), JSON.stringify(orphans, null, 1));
  console.log('清单写入 tools/orphan-images.json');
}
if (doDelete && orphans.length) {
  for (const f of orphans) { try { fs.unlinkSync(path.join(IMG, f)); } catch {} }
  console.log(`已删除 ${orphans.length} 个孤儿图片`);
}
