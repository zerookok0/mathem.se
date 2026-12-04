/**
 * 闭环：反复「找缺失内链 → 补抓 → 重新解析」直到没有缺失 slug（最多 6 轮）。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const run = (script) => {
  try { execFileSync(process.execPath, [path.join(__dirname, script)], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); }
  catch (e) { console.log(`  ${script} 退出码非 0（继续）`); }
};

for (let round = 1; round <= 6; round++) {
  const arts = JSON.parse(fs.readFileSync(path.join(WORK, 'editorial.json'), 'utf8'));
  const have = new Set(arts.map(a => a.slug));
  const missing = new Set();
  for (const a of arts) for (const s of (a.sections || [])) for (const l of (s.links || [])) {
    if (l.href && l.href.startsWith('/inspiration/')) {
      const slug = l.href.replace('/inspiration/', '').replace(/\/$/, '');
      if (!have.has(slug)) missing.add(slug);
    }
  }
  console.log(`第 ${round} 轮：文章 ${arts.length}，缺失内链 ${missing.size}${missing.size ? ' → ' + [...missing].join(', ') : ''}`);
  if (!missing.size) { console.log('已收敛 ✓'); break; }

  const slugsPath = path.join(WORK, 'inspiration-slugs.json');
  const slugs = JSON.parse(fs.readFileSync(slugsPath, 'utf8'));
  fs.writeFileSync(slugsPath, JSON.stringify([...new Set([...slugs, ...missing])], null, 1));
  run('15-editorial.cjs');
  run('17-editorial-parse.cjs');
}
