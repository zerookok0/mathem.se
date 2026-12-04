/**
 * 抓食谱：sitemap 拿全量 ID → 抓详情（ingredients/instructions/feature_image_url/tags…）
 * 输出 tools/crawl/work/recipes.json（本地图路径在 build-data 里统一改写）
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'raw', 'recipes');
fs.mkdirSync(RAW, { recursive: true });

const UA = 'Mathem-Clone-Crawler-Bot/1.0 (+local dev fixture)';
const PARALLEL = Number(process.env.PARALLEL || 12);
const BATCH = Number(process.env.BATCH || 300);
const MAX = Number(process.env.MAX || 0);

/* ---------- 1. 从 sitemap 拿食谱 URL ---------- */
function fetchText(u) {
  return execFileSync('curl.exe', ['-sS', '-L', '--max-time', '60', '-A', UA, u], { encoding: 'utf8', maxBuffer: 64 << 20 });
}

const ids = [];
if (!fs.existsSync(path.join(WORK, 'recipe-ids.json'))) {
  for (let i = 1; i <= 10; i++) {
    let xml;
    try { xml = fetchText(`https://www.mathem.se/sitemap/sv/recipes/${i}.xml`); } catch (e) { break; }
    const locs = xml.match(/<loc>([^<]+)<\/loc>/g) || [];
    if (!locs.length) break;
    for (const l of locs) {
      const u = l.replace(/<\/?loc>/g, '');
      const m = u.match(/\/se\/recipes\/(\d+)-([^/]+)\/?$/);
      if (m) ids.push({ id: Number(m[1]), slug: m[2], url: u });
    }
    console.log(`sitemap ${i}: ${locs.length} (累计 ${ids.length})`);
    if (locs.length < 1000) break;
  }
  fs.writeFileSync(path.join(WORK, 'recipe-ids.json'), JSON.stringify(ids, null, 1));
} else {
  ids.push(...JSON.parse(fs.readFileSync(path.join(WORK, 'recipe-ids.json'), 'utf8')));
}
console.log(`食谱总数: ${ids.length}`);

/* ---------- 2. 逐个抓详情 ---------- */
const list = (MAX ? ids.slice(0, MAX) : ids).filter(x => !fs.existsSync(path.join(RAW, x.id + '.json')));
console.log(`待抓: ${list.length}`);

function runBatch(chunk) {
  const cfg = [];
  for (const r of chunk) {
    cfg.push(`url = "https://www.mathem.se/api/v1/recipes/${r.id}/"`);
    cfg.push(`output = "${path.join(RAW, r.id + '.json').replace(/\\/g, '/')}"`);
  }
  const f = path.join(RAW, `_cfg-${process.pid}.txt`);
  fs.writeFileSync(f, cfg.join('\n') + '\n');
  try {
    execFileSync('curl.exe', ['--config', f, '--parallel', '--parallel-max', String(PARALLEL),
      '--retry', '3', '--retry-delay', '2', '--retry-all-errors', '--max-time', '60', '-sS', '-L',
      '-A', UA, '-H', 'Accept: application/json', '-H', 'Accept-Language: sv-SE,sv;q=0.9'],
      { stdio: ['ignore', 'ignore', 'ignore'], maxBuffer: 64 << 20 });
  } catch (e) {}
  try { fs.unlinkSync(f); } catch (e) {}
}

const t0 = Date.now();
let done = 0;
for (let i = 0; i < list.length; i += BATCH) {
  runBatch(list.slice(i, i + BATCH));
  done += Math.min(BATCH, list.length - i);
  const rate = done / ((Date.now() - t0) / 1000);
  console.log(`  ${done}/${list.length}  ${rate.toFixed(1)}/s`);
}

/* ---------- 3. 汇总成一份精简数据 ---------- */
const toOre = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 100) : null; };
const out = [];
let bad = 0, noImg = 0, withIngredients = 0, withInstructions = 0;
for (const r of ids) {
  const f = path.join(RAW, r.id + '.json');
  if (!fs.existsSync(f)) { bad++; continue; }
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { bad++; continue; }
  if (!j || !j.title) { bad++; continue; }

  /* 配料：真实结构 ingredients[].ingredient.title + portion_quantity + portion_unit.abbreviation + product{id,name,price} */
  const ing = (Array.isArray(j.ingredients) ? j.ingredients : []).map(x => ({
    name: (x.ingredient && x.ingredient.title) || x.title || null,
    quantity: x.portion_quantity != null ? String(x.portion_quantity) : (x.quantity != null ? String(x.quantity) : null),
    unit: (x.portion_unit && x.portion_unit.abbreviation) || x.unit || null,
    unitName: (x.portion_unit && x.portion_unit.name) || null,
    productId: (x.product && x.product.id) || null,
    productName: (x.product && x.product.name) || null,
    productExtra: (x.product && x.product.name_extra) || null,
    price: x.product ? toOre(x.product.gross_price) : null,
    group: x.group_heading || null,
    basic: !!x.is_basic,
  })).filter(x => x.name);

  /* 步骤：真实结构 instructions = { instructions: [{ordering, text}], tips } */
  const ins = j.instructions && typeof j.instructions === 'object' ? j.instructions : null;
  const steps = ins && Array.isArray(ins.instructions)
    ? ins.instructions.slice().sort((a, b) => (a.ordering ?? 0) - (b.ordering ?? 0)).map(s => (s && s.text) || '').filter(Boolean)
    : [];
  const tips = ins && typeof ins.tips === 'string' ? ins.tips : null;

  if (ing.length) withIngredients++;
  if (steps.length) withInstructions++;
  if (!j.feature_image_url) noImg++;

  out.push({
    id: r.id,
    slug: r.slug,
    url: r.url,
    title: j.title,
    lead: j.lead || '',
    image: (j.feature_image_url && !/\.tif(\?|$)/i.test(j.feature_image_url)) ? j.feature_image_url : null,
    provider: j.provider_name || null,
    providerUrl: j.provider_page_url || null,
    difficulty: j.difficulty_string || null,
    totalDuration: j.total_duration_string || null,
    cookingDuration: j.cooking_duration_string || null,
    portions: j.default_num_portions || null,
    portionPrice: j.portion_price || null,
    likeCount: j.like_count ?? null,
    published: j.published_time || null,
    tags: (j.tags || []).map(t => (typeof t === 'string' ? t : (t && (t.name || t.title)) || null)).filter(Boolean),
    conceptIcons: (j.concept_icons || []).map(c => (typeof c === 'string' ? c : (c && (c.name || c.icon_name)) || null)).filter(Boolean),
    videoUrl: j.video_url || null,
    country: j.country || null,
    ingredients: ing,
    instructions: { steps, tips },
  });
}
console.log(`汇总: ${out.length} 条（坏 ${bad} / 无图 ${noImg} / 有配料 ${withIngredients} / 有步骤 ${withInstructions}）`);
fs.writeFileSync(path.join(WORK, 'recipes.json'), JSON.stringify(out, null, 1));
console.log(`written work/recipes.json  ${(fs.statSync(path.join(WORK, 'recipes.json')).size / 1024 / 1024).toFixed(1)} MB`);
