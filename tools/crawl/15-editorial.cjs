/**
 * 抓 Inspiration 编辑文章（246 篇）：slug → /api/v1/sanity/editorial-pages/{slug}/
 * 汇总成精简结构（标题/导语/主图/段落块：文本、食谱行、商品行、图片、横幅）
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'raw', 'editorial');
fs.mkdirSync(RAW, { recursive: true });

const UA = 'Mathem-Clone-Crawler-Bot/1.0 (+local dev fixture)';
const PARALLEL = Number(process.env.PARALLEL || 12);
const BATCH = Number(process.env.BATCH || 200);

const slugs = [
  ...JSON.parse(fs.readFileSync(path.join(WORK, 'inspiration-slugs.json'), 'utf8')),
  ...(fs.existsSync(path.join(WORK, 'seasonal-slugs.json'))
    ? JSON.parse(fs.readFileSync(path.join(WORK, 'seasonal-slugs.json'), 'utf8'))
    : []),
];
const uniq = [...new Set(slugs)];
console.log('articles (inspiration + seasonal):', uniq.length);

const todo = uniq.filter(s => !fs.existsSync(path.join(RAW, s + '.json')));
console.log('att hämta:', todo.length);

function runBatch(chunk) {
  const cfg = [];
  for (const s of chunk) {
    cfg.push(`url = "https://www.mathem.se/api/v1/sanity/editorial-pages/${s}/"`);
    cfg.push(`output = "${path.join(RAW, s + '.json').replace(/\\/g, '/')}"`);
  }
  const f = path.join(RAW, `_cfg-${process.pid}.txt`);
  fs.writeFileSync(f, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', ['--config', f, '--parallel', '--parallel-max', String(PARALLEL),
      '--retry', '3', '--retry-delay', '2', '--retry-all-errors', '--max-time', '60', '-sS', '-L',
      '-A', UA, '-H', 'Accept: application/json'], { stdio: ['ignore', 'ignore', 'ignore'], maxBuffer: 64 << 20 });
  } catch (e) {}
  try { fs.unlinkSync(f); } catch (e) {}
}

for (let i = 0; i < todo.length; i += BATCH) {
  runBatch(todo.slice(i, i + BATCH));
  console.log(`  ${Math.min(i + BATCH, todo.length)}/${todo.length}`);
}

/* ---------- 汇总 ---------- */
const url = (x) => (x && (x.url || (x.asset && x.asset.url))) || null;
const pickImg = (o) => url(o && (o.main_image || o.image || o.asset || o)) || null;

const out = [];
let bad = 0;
const blockCounter = new Map();
for (const s of uniq) {
  const f = path.join(RAW, s + '.json');
  if (!fs.existsSync(f)) { bad++; continue; }
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { bad++; continue; }
  const page = j && j.data && j.data.allEditorialPage && j.data.allEditorialPage[0];
  if (!page) { bad++; continue; }

  const sections = [];
  for (const sec of (page.sections || [])) {
    for (const c of (sec.content || [])) {
      const t = c.__typename || 'Unknown';
      blockCounter.set(t, (blockCounter.get(t) || 0) + 1);
      const text = c.textRaw || (c.text && (c.text.text || c.text)) || null;
      const items = [];
      // 食谱行
      for (const r of (c.recipe_ids || [])) if (r && r.recipe && r.recipe.id) items.push({ kind: 'recipe', id: r.recipe.id });
      for (const r of (c.recipes || [])) if (r && (r.id || r.recipe?.id)) items.push({ kind: 'recipe', id: r.id || r.recipe.id });
      // 商品行
      for (const p of (c.product_ids || c.products || [])) if (p && (p.id || p.product?.id)) items.push({ kind: 'product', id: p.id || p.product.id });
      sections.push({
        type: t,
        title: c.title || c.heading || null,
        text: typeof text === 'string' ? text : null,
        image: pickImg(c.main_image || c.image || c.asset || c.banner_image || c.image_url ? c : null),
        items: items.slice(0, 40),
        link: c.main_cta_link ? (c.main_cta_link.url || c.main_cta_link.uri || null) : null,
      });
    }
  }
  out.push({
    slug: s,
    url: '/inspiration/' + s + '/',
    title: page.heading || page.title || s.replace(/-/g, ' '),
    pageTitle: page.title || null,
    ingress: page.ingress || '',
    image: pickImg(page.main_image || page),
    contentType: page.content_type || null,
    sections,
  });
}
console.log(`汇总: ${out.length} 篇（坏 ${bad}）`);
console.log('区块类型分布:', JSON.stringify([...blockCounter.entries()].sort((a,b)=>b[1]-a[1]).slice(0, 12)));
fs.writeFileSync(path.join(WORK, 'editorial.json'), JSON.stringify(out, null, 1));
console.log(`written work/editorial.json ${(fs.statSync(path.join(WORK, 'editorial.json')).size / 1024).toFixed(0)} KB`);
