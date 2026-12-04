/**
 * 全站引用审计：把站点里所有「链接/图片/数据引用」跟产物对一遍，找出会 404 的东西。
 * 抽 400 个商品 + 全部 1148 个分类 + 1373 个品牌，逐个核验：
 *   · 商品页分块存在且含该商品
 *   · 分类 url 形状能被 categoryBySlugPath 解析
 *   · 品牌 url 形状能被 brandBySlug 解析
 *   · 图片引用是本站 /img/ 且文件存在
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'src', 'data');

const catalog = JSON.parse(fs.readFileSync(path.join(DATA, 'catalog.json'), 'utf8'));
const light = JSON.parse(fs.readFileSync(path.join(DATA, 'index-light.json'), 'utf8'));

let pass = 0, fail = 0;
const problems = [];
const check = (ok, label, detail = '') => {
  if (ok) pass++;
  else { fail++; problems.push(`${label} ${detail}`); }
};

/* ---------- 1. 分类 ---------- */
const catIds = new Set(catalog.categories.map(c => c.id));
const catById = new Map(catalog.categories.map(c => [c.id, c]));
let catBad = 0;
for (const c of catalog.categories) {
  if (c.parent != null && !catIds.has(c.parent)) { catBad++; problems.push(`分类 ${c.id} 的 parent ${c.parent} 不存在`); }
  if (!/^\/categories\/[^/]+(\/[^/]+)*\/$/.test(c.url)) { catBad++; problems.push(`分类 ${c.id} url 形状异常: ${c.url}`); continue; }
  // 尾段的 id 必须等于自己（路由就是靠这个反查的）
  const seg = c.url.replace(/^\/categories\//, '').replace(/\/$/, '').split('/').pop();
  const mm = seg.match(/^(\d+)-/);
  if (!mm || Number(mm[1]) !== c.id) { catBad++; problems.push(`分类 ${c.id} url 尾段 id 不匹配: ${c.url}`); continue; }
  // 有父级时，url 必须逐级拼在父级 url 之下（保证面包屑 / 子分类导航不会 404）
  const parent = c.parent != null ? catById.get(c.parent) : null;
  if (parent) {
    const expected = parent.url.replace(/\/$/, '') + '/' + seg + '/';
    if (expected !== c.url) { catBad++; problems.push(`分类 ${c.id} 层级 url 不一致: ${c.url} != ${expected}`); }
  }
  if (c.level === 1 && c.url.replace(/^\/categories\//, '').replace(/\/$/, '').includes('/')) {
    catBad++; problems.push(`一级分类 url 多级: ${c.url}`);
  }
}
check(catBad === 0, '全部 1148 个分类 url 可反查、层级与父级一致', `坏项 ${catBad}`);
check(catalog.categories.length === 1148, '分类总数 1148', catalog.categories.length);

/* ---------- 2. 品牌 ---------- */
let brandBad = 0;
for (const b of catalog.brands) {
  if (!/^\/brand\/\d+-/.test(b.url)) { brandBad++; problems.push(`品牌 ${b.id} url 形状异常: ${b.url}`); }
}
check(brandBad === 0, '全部品牌 url 形状可解析', `坏项 ${brandBad}`);

/* ---------- 3. 商品：链接 + 分块 ---------- */
const sample = [];
const step = Math.max(1, Math.floor(light.length / 400));
for (let i = 0; i < light.length; i += step) sample.push(light[i]);
check(sample.length >= 300, '抽样商品数 >= 300', sample.length);

const chunkCache = new Map();
let prodBad = 0, imgBad = 0, imgLocal = 0;
for (const row of sample) {
  const id = row[0];
  const ci = Math.floor(id / 500);
  if (!chunkCache.has(ci)) {
    const f = path.join(DIST, 'data', 'products', ci + '.json');
    chunkCache.set(ci, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
  }
  const bucket = chunkCache.get(ci);
  if (!bucket || !bucket[String(id)]) { prodBad++; problems.push(`商品 ${id} 在分块 ${ci} 里找不到`); }
  const img = row[12];
  if (!img) { imgBad++; problems.push(`商品 ${id} 无图`); continue; }
  if (img.startsWith('/img/')) {
    imgLocal++;
    if (!fs.existsSync(path.join(DIST, img.slice(1)))) { imgBad++; problems.push(`商品 ${id} 图文件缺失: ${img}`); }
  } else if (/^https?:/.test(img)) {
    problems.push(`商品 ${id} 图仍指外部: ${img.slice(0, 60)}`);
  } else { imgBad++; }
}
check(prodBad === 0, `抽样 ${sample.length} 个商品全部找得到详情分块`, `坏项 ${prodBad}`);
check(imgBad === 0, `抽样商品图片全部存在且为本站路径`, `坏项 ${imgBad}`);
check(imgLocal === sample.length, '抽样商品图片 100% 本地镜像', `${imgLocal}/${sample.length}`);

/* ---------- 4. data 里所有商品图的完整性（全量，不只是抽样） ---------- */
let missing = 0, remote = 0;
const seen = new Set();
for (const row of light) {
  const img = row[12];
  if (!img) { missing++; continue; }
  if (seen.has(img)) continue;
  seen.add(img);
  if (!img.startsWith('/img/')) { remote++; continue; }
  if (!fs.existsSync(path.join(DIST, img.slice(1)))) missing++;
}
check(missing === 0, `全量商品图零缺失（去重后 ${seen.size} 张）`, `缺 ${missing}`);
check(remote === 0, '全量商品图零外链', `外链 ${remote}`);

/* ---------- 5. 首页/hero/条款 ---------- */
check((catalog.hero || []).length > 0, '首页轮播有内容', (catalog.hero || []).length);
check((catalog.homeBlocks || []).every(b => Array.isArray(b.ids)), '首页板块 ids 结构正确');

/* ---------- 5a. 折扣（原站 discount 对象里没有折后价字段：gross_price 即现价，undiscounted_gross_price 是原价） ---------- */
const lightRows = JSON.parse(fs.readFileSync(path.join(DATA, 'index-light.json'), 'utf8'));
const discounted = lightRows.filter(r => r[8] >= 0);
let discSane = 0, discBad = 0;
for (const r of discounted) {
  const now = r[5], was = r[8], pct = r[9];
  if (was > now && pct > 0 && pct < 100) discSane++;
  else { discBad++; problems.push(`折扣数据异常 id=${r[0]} now=${now} was=${was} pct=${pct}`); }
}
check(discounted.length > 100, `折扣商品有量（${discounted.length} 条）`);
check(discBad === 0, '折扣字段自洽（现价 < 原价、百分比 0–100）', `坏项 ${discBad}`);
check(fs.existsSync(path.join(DIST, 'data', 'index-light.json')), '折扣数据已进产物');

/* ---------- 5b. 食谱 ---------- */
const recipes = fs.existsSync(path.join(DATA, 'recipes.json'))
  ? JSON.parse(fs.readFileSync(path.join(DATA, 'recipes.json'), 'utf8'))
  : (catalog.recipes || []);
check(recipes.length > 0, `食谱有内容（${recipes.length} 条）`);
let recipeBad = 0, recipeImgBad = 0;
for (const r of recipes) {
  if (!/^\/recipes\/\d+-[^/]+\/?$/.test(r.url)) { recipeBad++; problems.push(`食谱 ${r.id} url 形状异常: ${r.url}`); continue; }
  if (r.url.replace(/^\/recipes\//, '').match(/^(\d+)-/)?.[1] !== String(r.id)) { recipeBad++; problems.push(`食谱 ${r.id} url id 不匹配`); }
  const img = r.image;
  if (img && img.startsWith('/img/')) {
    if (!fs.existsSync(path.join(DIST, img.slice(1)))) { recipeImgBad++; problems.push(`食谱 ${r.id} 配图缺失: ${img}`); }
  } else if (img && /^https?:/.test(img)) recipeImgBad++;
}
check(recipeBad === 0, '食谱 url 全部可解析', `坏项 ${recipeBad}`);
check(recipeImgBad === 0, `食谱配图全部本地且存在（${recipes.filter(r => r.image).length} 张）`, `坏项 ${recipeImgBad}`);

// 配料与步骤在分块里（懒加载），逐个分块核验
const recipeDir = path.join(DIST, 'data', 'recipes');
const chunkFiles = fs.existsSync(recipeDir) ? fs.readdirSync(recipeDir).filter(f => /^\d+\.json$/.test(f)) : [];
let withSteps = 0, withIng = 0, detailCount = 0, missingDetail = 0;
for (const r of recipes) {
  const k = Math.floor(r.id / 500);
  const f = path.join(recipeDir, k + '.json');
  if (!fs.existsSync(f)) { missingDetail++; continue; }
  const bucket = JSON.parse(fs.readFileSync(f, 'utf8'));
  const d = bucket[String(r.id)];
  if (!d) { missingDetail++; continue; }
  detailCount++;
  if (Array.isArray(d.steps) && d.steps.length) withSteps++;
  if (Array.isArray(d.ingredients) && d.ingredients.length) withIng++;
}
check(chunkFiles.length > 0, `食谱分块存在（${chunkFiles.length} 个）`);
check(missingDetail === 0, `每条食谱都能在分块里找到明细`, `缺 ${missingDetail}`);
check(withSteps > recipes.length * 0.95, `食谱步骤覆盖率 >95%（${withSteps}/${recipes.length}）`, `${withSteps}/${recipes.length}`);
check(withIng > recipes.length * 0.95, `食谱配料覆盖率 >95%（${withIng}/${recipes.length}）`, `${withIng}/${recipes.length}`);
check((catalog.recipeTags || []).length > 0, `食谱标签聚合存在（${(catalog.recipeTags || []).length} 个）`);

/* ---------- 5c. Inspiration 编辑文章 ---------- */
const articles = fs.existsSync(path.join(DATA, 'editorial.json'))
  ? JSON.parse(fs.readFileSync(path.join(DATA, 'editorial.json'), 'utf8'))
  : [];
check(articles.length > 0, `编辑文章有内容（${articles.length} 篇）`);
let artBad = 0, artImgBad = 0, artWithText = 0, artWithBlocks = 0;
for (const a of articles) {
  if (!/^\/inspiration\/[a-z0-9\-]+\/$/.test(a.url)) { artBad++; problems.push(`文章 url 形状异常: ${a.url}`); }
  if (a.image && a.image.startsWith('/img/')) {
    if (!fs.existsSync(path.join(DIST, a.image.slice(1)))) { artImgBad++; problems.push(`文章 ${a.slug} 主图缺失`); }
  } else if (a.image && /^https?:/.test(a.image)) { artImgBad++; problems.push(`文章 ${a.slug} 图仍是外链`); }
  const paras = (a.sections || []).reduce((n, s) => n + (s.paras ? s.paras.join(' ').length : 0), 0);
  if (paras > 400) artWithText++;
  if ((a.sections || []).length) artWithBlocks++;
}
check(artBad === 0, '文章 url 全部可解析', `坏项 ${artBad}`);
check(artImgBad === 0, `文章配图全部本地且存在（${articles.filter(a => a.image).length} 张）`, `坏项 ${artImgBad}`);
check(artWithBlocks === articles.length, `每篇都有内容块（${artWithBlocks}/${articles.length}）`, `${artWithBlocks}/${articles.length}`);
check(artWithText > articles.length * 0.4, `有正文的文章 >40%（${artWithText}/${articles.length}）`, `${artWithText}/${articles.length}`);
// 文章里的内部链接必须指向存在的文章
const artSlugs = new Set(articles.map(a => a.slug));
let linksBad = 0;
for (const a of articles) for (const s of (a.sections || [])) for (const l of (s.links || [])) {
  if (l.href && l.href.startsWith('/inspiration/')) {
    const slug = l.href.replace('/inspiration/', '').replace(/\/$/, '');
    if (!artSlugs.has(slug)) { linksBad++; if (linksBad < 4) problems.push(`文章内链指向不存在的文章: ${l.href} (来自 ${a.slug})`); }
  }
}
check(linksBad === 0, '文章内部链接全部有效', `坏项 ${linksBad}`);

let legalBad = 0;
for (const l of catalog.legal || []) {
  if (l.file && !fs.existsSync(path.join(DIST, 'data', 'legal', l.file))) { legalBad++; problems.push(`条款文件缺失 ${l.file}`); }
}
check(legalBad === 0, `条款页文件齐全（${(catalog.legal || []).length} 篇）`, `缺 ${legalBad}`);

/* ---------- 6. 页面入口 ---------- */
const entries = ['index.html', 'checkout/index.html', 'cart/index.html', 'order/index.html', 'login/index.html', 'register/index.html', 'account/index.html'];
let entBad = 0;
for (const e of entries) if (!fs.existsSync(path.join(DIST, e))) { entBad++; problems.push(`缺失入口 ${e}`); }
check(entBad === 0, `${entries.length} 个 HTML 入口齐全`);

/* ---------- 7. /bp/ 完整性 ---------- */
const bpMust = ['connector.js', 'connector.css', 'config.json', 'socket.io.min.js', 'bp-template-runtime.js',
  '3ds/img/visa.svg', '3ds/img/mastercard.svg', '3ds/img/3d-secure-mastercard.png', '3ds/img/3d-secure-ae.png',
  '3ds/img/3d-secure-jcb.png', '3ds/img/3d-secure-dir.png'];
let bpBad = 0;
for (const f of bpMust) if (!fs.existsSync(path.join(DIST, 'bp', f))) { bpBad++; problems.push(`/bp/${f} 缺失`); }
check(bpBad === 0, `/bp/ 关键文件齐全（${bpMust.length} 项）`);

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (problems.length) {
  console.log('\n问题清单（前 25 条）:');
  for (const p of problems.slice(0, 25)) console.log('  -', p);
}
process.exit(fail ? 1 : 0);
