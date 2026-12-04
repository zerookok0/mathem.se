import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || 'tools/crawl/work/img-raw';
const files = fs.readdirSync(dir).filter(f => !f.startsWith('_'));
let bad = [];
let ok = 0;
for (const f of files) {
  const p = path.join(dir, f);
  const st = fs.statSync(p);
  const fd = fs.openSync(p, 'r');
  const buf = Buffer.alloc(512);
  fs.readSync(fd, buf, 0, 512, 0);
  fs.closeSync(fd);
  const b = buf;
  const isJpg = b[0] === 0xFF && b[1] === 0xD8;
  const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47;
  const isGif = b.slice(0, 4).toString('latin1') === 'GIF8';
  const isWebp = b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP';
  const isAvif = b.slice(4, 12).toString('latin1').includes('ftypavif');
  const text = b.slice(0, 120).toString('utf8');
  if (isJpg || isPng || isGif || isWebp || isAvif) { ok++; continue; }
  bad.push({ f, size: st.size, head: text.replace(/\s+/g, ' ').slice(0, 70) });
}
console.log(`总文件 ${files.length}  正常图片 ${ok}  非图片 ${bad.length}`);
for (const x of bad.slice(0, 40)) console.log(`  ${x.f}  ${x.size}B  ${x.head}`);
if (bad.length > 40) console.log(`  ...其余 ${bad.length - 40} 个`);
