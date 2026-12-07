// ============================================================================
// 由抓取结果生成站点目录数据：src/data/**（构建时运行，npm run build 会先执行）
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, 'tools', 'crawl', 'work');
const RAW = path.join(WORK, 'raw', 'products');
const OUT = path.join(ROOT, 'src', 'data');
const OUT_PRODUCTS = path.join(OUT, 'products');

const CHUNK_SIZE = 500;

/* ----------------------------------------------------------------------------
 * 运营指定的「6 折专区」商品（原价的 60% ⇒ 支付 6 折 = -40%）
 * 这是**刻意的本地价格夹具**：上游抓取数据里这些商品本来没有原价/折扣，
 * 这里把它们的当前普通价当原价，折后价取 60%，并让比较价同比例缩放，
 * 目的就是按操作者要求做一个只含这 11 件商品的 40 % 折扣专区。
 * 顺序即专区里的展示顺序。
 * -------------------------------------------------------------------------- */
const SIX_FOLD_IDS = new Set([12936, 69746, 16822, 63047, 68789, 3396, 12, 69091, 3332, 9262, 2212]);

const readJson = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } };
/* 抓来的文案里含原始 HTML（<br /> 之类）与实体 —— 统一清洗成纯文本；
   截断时按词边界收尾，避免出现 "...ingår i Mathems koncept - recept m" 这种半个词（用户实测过）。 */
const stripRich = (s) => String(s || '')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ')
  .trim();
const truncateWords = (s, n) => {
  const t = stripRich(s);
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  const sp = cut.lastIndexOf(' ');
  return (sp > n * 0.6 ? cut.slice(0, sp) : cut).trim() + '…';
};
const slugify = (s) => String(s || '').toLowerCase().replace(/å/g, 'a').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* `--copy-only`：只把 src/data 复制到 dist/data（vite build 会清空 dist，所以放在构建之后跑） */
const COPY_ONLY = process.argv.includes('--copy-only');
if (COPY_ONLY) {
  const from = path.join(ROOT, 'src', 'data');
  const to = path.join(ROOT, 'dist', 'data');
  fs.rmSync(to, { recursive: true, force: true });
  (function copyDir(src, dest) {
    fs.mkdirSync(dest, { recursive: true });
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      const s = path.join(src, e.name);
      const d = path.join(dest, e.name);
      if (e.isDirectory()) copyDir(s, d);
      else fs.copyFileSync(s, d);
    }
  })(from, to);
  console.log(`copied data -> dist/data (copy-only)`);
  process.exit(0);
}

/* ---------- 商品原始记录：优先目录，其次 gz 归档（仓库里只放归档，省体积） ---------- */
const RAW_DIR = path.join(WORK, 'raw', 'products');
const RAW_GZ = path.join(WORK, 'raw', 'products.ndjson.gz');

function loadRawProducts() {
  const out = new Map();
  if (fs.existsSync(RAW_DIR) && fs.readdirSync(RAW_DIR).some(f => /^\d+\.json$/.test(f))) {
    for (const f of fs.readdirSync(RAW_DIR)) {
      if (!/^\d+\.json$/.test(f)) continue;
      const t = fs.readFileSync(path.join(RAW_DIR, f), 'utf8');
      try { const j = JSON.parse(t); if (j && j.id) out.set(j.id, j); } catch {}
    }
    return out;
  }
  if (fs.existsSync(RAW_GZ)) {
    const buf = zlib.gunzipSync(fs.readFileSync(RAW_GZ));
    for (const line of buf.toString('utf8').split('\n')) {
      if (!line.trim()) continue;
      try { const j = JSON.parse(line); if (j && j.id) out.set(j.id, j); } catch {}
    }
  }
  return out;
}

const toOre = (v) => {
  if (v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};
const norm = (s) => (s || '').toLowerCase()
  .replace(/å/g, 'a').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/é/g, 'e').replace(/ü/g, 'u');

const clean = (url) => (url || '').replace(/&amp;/g, '&').replace(/&#x2F;/g, '/');

// 缩略图 / 大图：把原站的 width 参数改成适合本站的尺寸
function sized(url, w) {
  if (!url) return null;
  const u = clean(url);
  if (/width=\d+/.test(u)) return u.replace(/width=\d+/, 'width=' + w);
  return u + (u.includes('?') ? '&' : '?') + 'width=' + w;
}

// ---------------------------------------------------------------- 载入原始抓取
console.log('reading crawl results ...');
const rawIds = readJson(path.join(WORK, 'product-ids.json'), []);
const catSeed = readJson(path.join(WORK, 'categories.json'), []);     // sitemap 分类（含层级）
const brandSeed = readJson(path.join(WORK, 'brands.json'), []);        // sitemap 品牌
const homeSignals = readJson(path.join(WORK, 'home-signals.json'), {});
const banners = readJson(path.join(WORK, 'home-banners.json'), []);
const officialCatNames = readJson(path.join(WORK, 'category-names.json'), {}); // 抓自分类页面包屑的官方名（带 ä/ö/å）

const products = [];
let missing = 0;
{
  const raw = loadRawProducts();
  for (const item of rawIds) {
    const p = raw.get(item.id);
    if (!p) { missing++; continue; }
    products.push(p);
  }
  if (!raw.size) {
    // 兜底：没有原始记录时退回逐文件读取
    for (const item of rawIds) {
      const f = path.join(RAW_DIR, item.id + '.json');
      if (!fs.existsSync(f)) { missing++; continue; }
      try { const p = JSON.parse(fs.readFileSync(f, 'utf8')); if (p && p.id) products.push(p); else missing++; } catch { missing++; }
    }
  }
}
console.log(`products loaded: ${products.length} (missing ${missing})`);

// ---------------------------------------------------------------- 目录（分类 / 品牌）
const catMeta = new Map();   // id -> {id,slug,name,uri,parents[]}
const addCat = (c) => {
  if (!c || c.id == null) return;
  const prev = catMeta.get(c.id);
  const name = c.name || (prev && prev.name) || '';
  const uri = clean(c.uri || (prev && prev.uri) || '');
  const parents = (c.parents && c.parents.length) ? c.parents : (prev ? prev.parents : []);
  catMeta.set(c.id, { id: c.id, slug: c.slug || (prev && prev.slug) || '', name, uri, parents: parents.map(x => (x && x.id != null ? x.id : x)) });
};

// 先从 sitemap（有完整父子层级）
const byId = new Map(catSeed.map(c => [c.id, c]));
for (const c of catSeed) addCat({ id: c.id, slug: c.slug, name: c.name || '', uri: c.url, parents: c.ancestors });
// 再用商品自带的分类（补名字、补 uri、补 parents）
for (const p of products) for (const c of (p.categories || [])) addCat(c);
// 名字优先：先用商品带来的名字建立 name 表
const nameById = new Map();
for (const p of products) for (const c of (p.categories || [])) if (c.name && !nameById.has(c.id)) nameById.set(c.id, c.name);

// sitemap slug -> 名称（标题化兜底；slugs 里 "-o-" 实际是 "&"，"-kott-" 等保持原样）
function prettify(slug) {  const raw = String(slug || '').replace(/-o-/g, ' & ');
  const words = raw.split(/[-\s]+/).filter(Boolean);
  return words.map((w, i) => {
    if (w === '&') return '&';
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(' ').replace(/\s&\s/g, ' & ');
}

// 每个分类的商品数（商品记录里带的 categories 是**含祖先**的数组，用 Set 去重后直接计数）
const catCount = new Map();
const catDirect = new Map();
for (const p of products) {
  const ids = [...new Set((p.categories || []).map(c => c.id))];
  // 直属：只算「叶子」那个分类（数组最后一个才是商品真正挂载的分类）
  const leaf = (p.categories || [])[0];
  if (leaf && leaf.id != null) catDirect.set(leaf.id, (catDirect.get(leaf.id) || 0) + 1);
  for (const id of ids) catCount.set(id, (catCount.get(id) || 0) + 1);
}

const categories = [];
for (const [id, m] of catMeta) {
  const official = officialCatNames[id];
  // 名字优先级：分类页面包屑官方名（原站真实写法，带 ä/ö/å）→ 商品界面名 → slug 标题化兜底
  const name = (official && official.name) || m.name || nameById.get(id) || (byId.get(id)?.slug ? prettify(byId.get(id).slug) : ('Kategori ' + id));
  const uri = m.uri || (byId.get(id)?.url) || '';
  let slugPath = '';
  if (uri) {
    const mm = uri.match(/\/se\/categories\/(.+?)\/?$/);
    if (mm) slugPath = mm[1];
  }
  categories.push({
    id,
    slug: m.slug || (byId.get(id)?.slug) || '',
    name: name.replace(/&amp;/g, '&'),
    level: 1,
    parent: null,
    parents: [],
    uri: uri || ('https://www.mathem.se/se/categories/' + slugPath),
    url: slugPath ? '/categories/' + slugPath + '/' : '/categories/' + id + '/',
    productCount: 0,
    directCount: catDirect.get(id) || 0,
    children: [],
  });
}
categories.sort((a, b) => a.id - b.id);
const catIndex = new Map(categories.map(c => [c.id, c]));

/* 父子关系**从 url 路径自回归推导**（sitemap 的 ancestors 会跳过中间层，不能用）：
   /categories/911-prismatch/912-prismatch-frukt-gront/916-prismatch-frukt/
   → 916 的父级是 912，912 的父级是 911 —— 与站点真实面包屑一致。 */
for (const c of categories) {
  const segs = c.url.replace(/^\/categories\//, '').replace(/\/$/, '').split('/').filter(Boolean);
  const chain = [];
  for (const seg of segs) {
    const mm = seg.match(/^(\d+)-/);
    if (mm && catIndex.has(Number(mm[1]))) chain.push(Number(mm[1]));
  }
  c.chain = chain;
  c.level = chain.length ? chain.length : 1;
  c.parent = chain.length > 1 ? chain[chain.length - 2] : null;
  c.parents = chain.slice(0, -1);
}
for (const c of categories) if (c.parent != null) catIndex.get(c.parent).children.push(c.id);

/* 祖先链：顺着 parent 指针向上走。比从 URL 段推的 chain 可靠 ——
   很多子分类的 URL 只有一段（/categories/1134-julgodis/），用 URL 推会把它们当成 level-1。
   分类计数与商品行的 cats 展开都统一用这套（否则会出现「写着 829 varor、实际 692」的错位）。 */
const ancestorsOf = (cid) => {
  const out = [];
  let n = catIndex.get(cid);
  let guard = 0;
  while (n && n.parent != null && guard++ < 12) {
    out.push(n.parent);
    n = catIndex.get(n.parent);
  }
  return out;
};
const expandCats = (cats) => {
  const ancestors = new Set();
  for (const cid of cats) for (const a of ancestorsOf(cid)) ancestors.add(a);
  const out = [...ancestors, ...cats];
  return [...new Set(out)].filter(cid => catIndex.has(cid));
};

/* 商品数：与商品行完全同一套展开逻辑，保证「计数 == 页面能查到的商品数」 */
for (const p of products) {
  const cats = expandCats((p.categories || []).map(c => c.id).filter(Boolean));
  for (const cid of cats) catCount.set(cid, (catCount.get(cid) || 0) + 1);
}
for (const c of categories) c.productCount = catCount.get(c.id) || 0;

// 品牌
const brandCount = new Map();
const brandName = new Map();
for (const p of products) {
  if (p.brand_id == null) continue;
  brandCount.set(p.brand_id, (brandCount.get(p.brand_id) || 0) + 1);
  if (p.brand && !brandName.has(p.brand_id)) brandName.set(p.brand_id, p.brand);
}
const brands = [];
for (const b of brandSeed) {
  const id = b.id;
  brands.push({ id, slug: b.slug, name: brandName.get(id) || prettify(b.slug), url: '/brand/' + id + '-' + b.slug + '/', productCount: brandCount.get(id) || 0 });
}
for (const [id, name] of brandName) if (!brands.find(x => x.id === id)) {
  const p = products.find(x => x.brand_id === id);
  brands.push({ id, slug: p.brand_slug || String(id), name, url: '/brand/' + id + '-' + (p.brand_slug || id) + '/', productCount: brandCount.get(id) || 0 });
}
brands.sort((a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name));

// 图片：抓取时保存的是**原始带签名 URL**；已镜像到 public/img/<hash>.webp 时统一改用本地路径。
// hash 规则与 tools/crawl/07-images.cjs · 10-images-extra.cjs 完全一致：sha1(去掉 query 的图址) 前 16 位
//   → 同一张图的 large/thubnail（只有 width/s 不同）共用同一个本地文件。
const IMG_DIR = path.join(ROOT, 'public', 'img');
const imgHashMap = readJson(path.join(WORK, 'img-extra-map.json'), {}); // 含 sanity 等外站图
// 键可能带不同的 query（同一个文件被记录成多种参数），所以再做一层「去 query 主体」索引
const imgStemHash = new Map();
for (const [k, v] of Object.entries(imgHashMap)) imgStemHash.set(String(k).split('?')[0], v);

function localImg(u) {
  if (!u) return u;
  const link = String(u).replace(/&amp;/g, '&');
  if (!/^https?:/i.test(link)) return link;
  const stem = link.split('?')[0];
  const hash = imgHashMap[link] || imgStemHash.get(stem)
    || crypto.createHash('sha1').update(stem).digest('hex').slice(0, 16);
  const rel = '/img/' + hash + '.webp';
  return fs.existsSync(path.join(IMG_DIR, hash + '.webp')) ? rel : link;
}
function imgRawOf(i, which) {
  if (!i) return null;
  const t = which === 'thumb' ? (i.thumbnail || i.large) : (i.large || i.thumbnail);
  return t ? localImg(clean(t.url)) : null;
}

// ---------------------------------------------------------------- 商品：索引 + 分块详情
const summaries = [];
const details = new Map();
for (const p of products) {
  const cats = (p.categories || []).map(c => c.id).filter(Boolean);
  const topCat = cats.length ? cats[cats.length - 1] : (cats[0] ?? 0);
  const imgWrap = (p.images || [])[0] || null;
  const bigRaw = imgRawOf(imgWrap, 'large');
  const thumbRaw = imgRawOf(imgWrap, 'thumb');
  /* 折扣：原站 discount 对象里**没有**折后价字段 —— gross_price 就是现价，
     undiscounted_gross_price 才是原价。 */
  const nowPrice0 = toOre(p.gross_price);

  /* 运营指定的本地价格夹具：这 11 件改为「原价的 6 折」（=支付 60%，即 -40%）。
     做法：把它们的当前普通价当作原价，折后价 = 原价 × 0.6，比较价（kr/kg 等）同比例缩放。
     这是操作者要求的价格覆盖，与上游抓取数据无关（上游这些商品没有原价/折扣）。 */
  const SIX_FOLD = SIX_FOLD_IDS.has(p.id) && nowPrice0 != null && nowPrice0 > 0;
  const basePrice = SIX_FOLD ? Math.round(nowPrice0 * 0.6) : nowPrice0;

  const isDisc = SIX_FOLD ? true : !!(p.discount && p.discount.is_discounted);
  const wasPrice = SIX_FOLD ? nowPrice0 : (isDisc ? toOre(p.discount.undiscounted_gross_price) : null);
  const nowPrice = basePrice;
  const disc = (isDisc && wasPrice != null && nowPrice != null && wasPrice > nowPrice) ? {
    id: SIX_FOLD ? 'fixture-six-fold' : (p.discount.discount_id ?? null),
    type: SIX_FOLD ? 'shared_discount' : (p.discount.discount_type || null),
    price: nowPrice,                 // 现价（= gross_price）
    was: wasPrice,                   // 原价（划线价）
    percent: Math.round(((wasPrice - nowPrice) / wasPrice) * 100),
    text: SIX_FOLD ? '40 % rabatt' : (p.discount.description_short || null),
  } : null;
  /* 角标：原站结构是 {type:'badge', placement, item:{label, variant, size, accessibility_text}} */
  const pillList = [];
  for (const pl of (p.pills || [])) {
    if (typeof pl === 'string') { pillList.push({ label: pl, variant: null }); continue; }
    const it = pl.item || pl;
    const label = it.label || pl.label || pl.name || pl.text;
    if (!label) continue;
    pillList.push({ label: String(label), variant: it.variant || pl.variant || pl.type || null });
  }
  if (p.client_classifiers) {
    for (const c of p.client_classifiers) {
      if (!c || !c.name) continue;
      if (/^prismatch$/i.test(c.name) && !pillList.some(x => /prismatch/i.test(x.label))) pillList.push({ label: 'Prismatch', variant: 'promotion-3' });
    }
  }
  const pills = [];
  const seenPill = new Set();
  /* 库存属性已按要求全部去掉：
     - 数据里不再保留「库存/可售性受限」类标签（Slut i lager / Slut hos leverantör 等）
     - 用户可见文案里也不再出现任何库存数量或售罄提示
     保留下来的都是非库存类（Prismatch / Extrapris / Noga utvald / Nyhet / 2 för 30 kr / -N% / I säsong …）。 */
  const STOCK_PILL = /slut\s+(i|hos)|^slut$|i\s*lager|lager\s*saldo|utgått|utgången/i;
  for (const x of pillList) {
    if (STOCK_PILL.test(x.label || '')) continue;
    const k = x.label.toLowerCase();
    if (seenPill.has(k)) continue;
    seenPill.add(k);
    pills.push(x);
    if (pills.length >= 4) break;
  }
  const s = norm(`${p.name || ''} ${p.name_extra || ''} ${p.brand || ''} ${p.full_name || ''}`);
  const summary = {
    id: p.id,
    slug: p.slug,
    name: p.name || p.full_name || String(p.id),
    extra: p.name_extra || null,
    brand: p.brand || null,
    brandId: p.brand_id ?? null,
    brandSlug: p.brand_slug || null,
    price: basePrice,
    unitPrice: SIX_FOLD && toOre(p.gross_unit_price) > 0 ? Math.round(toOre(p.gross_unit_price) * 0.6) : toOre(p.gross_unit_price),
    unitAbbr: p.unit_price_quantity_abbreviation || null,
    unitName: p.unit_price_quantity_name || null,
    disc,
    pills,
    topCat,
    cats,
    img: bigRaw,
    thumb: thumbRaw,
    // 库存已整体移除：不再从上游的 availability 取值，所有商品一律可售、无库存限制
    avail: true,
    restricted: !!p.is_restricted,
    // 商品卡左下角那排认证/产地图标（瑞典国旗、KRAV、MSC、保鲜期…）：轻索引行要用到
    classifiers: (p.client_classifiers || [])
      .map(c => ({ name: c.name || '', icon: localImg(clean(c.image_url)) }))
      .filter(c => c.icon),
    s,
  };
  summaries.push(summary);

  const det = p.detailed_info && Array.isArray(p.detailed_info.local)
    ? (p.detailed_info.local.find(l => l.language === 'sv') || p.detailed_info.local[0])
    : null;
  const detail = {
    ...summary,
    images: (p.images || []).map(i => ({
      v: i.variant,
      large: localImg(clean(i.large?.url || '')),
      thumb: localImg(clean(i.thumbnail?.url || i.large?.url || '')),
      w: i.large?.width, h: i.large?.height,
    })).filter(i => i.large),
    unitName: p.unit_price_quantity_name || null,
    classifiers: (p.client_classifiers || []).map(c => ({ name: c.name || '', desc: c.description || '', icon: localImg(clean(c.image_url)), important: !!c.is_important })),
    promos: (p.promotions || []).map(x => ({ id: x.id ?? null, text: x.label || x.description || x.name || null })),
    detail: det ? {
      short: det.short_description || '',
      supplier: det.description_from_supplier || '',
      origin: det.origin || null,
      storage: det.storage_instructions || null,
      manufacturer: det.manufacturer || null,
      howToUse: det.how_to_use || null,
      nutrition: det.nutrition_info_table ? { title: det.nutrition_info_table.title || 'Näringsvärde', rows: (det.nutrition_info_table.rows || []).map(r => ({ k: r.key, v: r.value, i: r.indent })) } : null,
      contents: det.contents_table ? { title: det.contents_table.title || null, rows: (det.contents_table.rows || []).map(r => ({ k: r.key, v: r.value, i: r.indent })) } : null,
    } : null,
    related: (p.related_products || []).map(x => (x && x.id) || x).filter(x => typeof x === 'number'),
    alternatives: (p.alternative_products || []).map(x => (x && x.id) || x).filter(x => typeof x === 'number'),
    deposit: p.bottle_deposit || null,
  };
  details.set(p.id, detail);
}
summaries.sort((a, b) => a.id - b.id);

// 分块写出详情
fs.mkdirSync(OUT_PRODUCTS, { recursive: true });
for (const f of fs.readdirSync(OUT_PRODUCTS)) if (/^\d+\.json$/.test(f)) fs.unlinkSync(path.join(OUT_PRODUCTS, f));
const chunks = [];
// 分块按 id / 500 分桶，保证加载时能按 id 直接算文件名
const buckets = new Map();
for (const [id, d] of details) {
  const k = Math.floor(id / CHUNK_SIZE);
  if (!buckets.has(k)) buckets.set(k, {});
  buckets.get(k)[String(id)] = d;
}
for (const [k, obj] of buckets) {
  fs.writeFileSync(path.join(OUT_PRODUCTS, k + '.json'), JSON.stringify(obj));
  chunks.push({ id: k, file: k + '.json', size: Object.keys(obj).length });
}
chunks.sort((a, b) => a.id - b.id);

// ---------------------------------------------------------------- 首页内容
const departments = categories.filter(c => c.level === 1 && c.productCount > 0).sort((a, b) => b.productCount - a.productCount);
const deptNames = ['Frukt & grönt', 'Mejeri, ost & juice', 'Bröd & bageri', 'Kött, chark & fågel', 'Dryck', 'Skafferi', 'Fisk & skaldjur', 'Hem & hushåll', 'Fryst', 'Färdigmat & mellanmål', 'Glass, godis & snacks', 'Barn & baby', 'Apotek, skönhet & hälsa', 'Kryddor & smaksättare', 'Djurmat & tillbehör', 'Kiosk & tidningar', 'Fyndhörnan', 'Blommor & plantering'];
const quickCats = departments.map(d => ({ id: d.id, label: d.name, img: null }));

// 首页板块选品
const pick = (fn, n) => summaries.filter(fn).slice(0, n).map(p => p.id);
const homeBlocks = [
  { title: 'Extrapris', uri: '/products/discounts/', ids: pick(p => p.disc && p.disc.was != null, 30) },
  { title: 'Nyheter!', uri: '/products/news/', ids: summaries.slice(-30).map(p => p.id) },
  { title: 'Populära varor', uri: '/products/', ids: summaries.slice(0, 30).map(p => p.id) },
  { title: 'Prismatch', uri: '/categories/911-prismatch/', ids: pick(p => p.pills.includes('Prismatch'), 30) },
  { title: 'Frukt & grönt', uri: '/categories/1-frukt-gront/', ids: pick(p => p.cats.includes(1), 30) },
  { title: 'Mejeri, ost & juice', uri: '/categories/78-mejeri-ost-juice/', ids: pick(p => p.cats.includes(78), 30) },
  { title: 'Bröd & bageri', uri: '/categories/155-brod-bageri/', ids: pick(p => p.cats.includes(155), 30) },
  { title: 'Kött, chark & fågel', uri: '/categories/199-kott-chark-fagel/', ids: pick(p => p.cats.includes(199), 30) },
  { title: 'Skafferi', uri: '/categories/329-skafferi/', ids: pick(p => p.cats.includes(329), 30) },
  { title: 'Glass, godis & snacks', uri: '/categories/630-glass-godis-snacks/', ids: pick(p => p.cats.includes(630), 30) },
  { title: 'Fryst', uri: '/categories/1259-fryst/', ids: pick(p => p.cats.includes(1259), 30) },
  { title: 'Dryck', uri: '/categories/264-dryck/', ids: pick(p => p.cats.includes(264), 30) },
];

// hero 轮播：原站首页用 sanity 图 + 促销磁贴
const hero = [
  { img: 'https://cdn.sanity.io/images/1teetjp9/production/f468b54456ec1c38463a5556e86d0ad43f313ddf-500x300.png?rect=0%2C0%2C500%2C281&w=1600&auto=format', href: '/products/discounts/', title: 'Ny deal varje dag fram till jul', sub: 'Klicka hem populära varor med upp till 80% rabatt och leverans direkt till dörren.', cta: 'Fynda nu' },
  { img: 'https://cdn.sanity.io/images/1teetjp9/production/3d8fccefdf7c5e73576646f18f749e97caa40cfc-1243x844.png?rect=0%2C0%2C1243%2C794&w=1600&auto=format', href: '/categories/1130-jul/', title: 'Julfeeling i butiken', sub: 'Skippa julrushen, köerna och bångstyriga kundvagnar. Slå dig ner och få julen till dörren.', cta: 'Handla jul' },
  { img: banners[0] || null, href: '/categories/1130-jul/', title: 'Allt du kan behöva finns ett klick bort', sub: 'Här hittar du allt du kan köpa i den fysiska matbutiken – utan labyrinter och köer.', cta: 'Utforska sortimentet' },
  { img: banners[4] || null, href: '/categories/1231-var-delikatessdisk/', title: 'Vår delikatessdisk', sub: 'Duka upp för myskväll med extra god ost- och charkbricka.', cta: 'Klicka hem favoriter' },
  { img: banners[1] || null, href: '/categories/911-prismatch/', title: 'Prismatch med garanti', sub: 'Samma varor till samma lägsta pris som i matbutiken – utan att gå dit.', cta: 'Se prismatch' },
].map(h => ({ ...h, img: localImg(clean(h.img)) })).filter(h => h.img);

// 条款页
const legalFiles = fs.existsSync(path.join(WORK, 'raw', 'pages')) ? fs.readdirSync(path.join(WORK, 'raw', 'pages')) : [];
const legalMap = [
  { slug: 'allmanna-villkor', title: 'Försäljnings- och användarvillkor', file: 'se__legal__allmanna-villkor.txt' },
  { slug: 'accessibility', title: 'Tillgänglighetsredogörelse', file: 'se__legal__accessibility.txt' },
  { slug: 'gdpr', title: 'GDPR', file: 'se__legal__gdpr.txt' },
  { slug: 'om-mathem', title: 'Om Mathem', file: 'se__about__om-mathem.txt' },
  { slug: 'handla-pa-mathem', title: 'Så handlar du på Mathem', file: 'se__about__handla-pa-mathem.txt' },
  { slug: 'hemleverans', title: 'Hemleverans', file: 'se__about__hemleverans.txt' },
  { slug: 'farskvarugaranti', title: 'Färskvarugaranti', file: 'se__about__farskvarugaranti.txt' },
  { slug: 'kundtjanst', title: 'Hjälp och kundservice', file: 'se__about__kundtjanst.txt' },
  { slug: 'leverantorsinformation', title: 'Leverantörsinformation', file: 'se__about__leverantorsinformation.txt' },
  { slug: 'presentkort', title: 'Presentkort', file: 'se__about__presentkort.txt' },
  { slug: 'foretag', title: 'Mathem för företag', file: 'se__business__foretag.txt' },
  { slug: 'inspiration', title: 'Inspiration', file: 'se__inspiration__inspiration.txt' },
  { slug: 'recept', title: 'Recept', file: 'se__inspiration__inspiration.txt' },
  { slug: 'produkter', title: 'Alla varor', file: 'se__products.txt' },
  { slug: 'extrapriser', title: 'Extrapriser', file: 'se__products__discounts.txt' },
  { slug: 'nyheter', title: 'Nya varor', file: 'se__products__news.txt' },
  { slug: 'app', title: 'Ladda ner Mathem-appen', file: 'se__download-app.txt' },
];

// 长文条款（>8000 字）单独存文件，短文案内联
const legalOut = [];
fs.mkdirSync(path.join(OUT, 'legal'), { recursive: true });
for (const l of legalMap) {
  if (!legalFiles.includes(l.file)) continue;
  const text = fs.readFileSync(path.join(WORK, 'raw', 'pages', l.file), 'utf8');
  if (text.length > 6000) {
    fs.writeFileSync(path.join(OUT, 'legal', l.slug + '.txt'), text);
    legalOut.push({ slug: l.slug, title: l.title, file: l.slug + '.txt', chars: text.length });
  } else {
    legalOut.push({ slug: l.slug, title: l.title, inline: text, chars: text.length });
  }
}

// ---------------------------------------------------------------- 食谱
const recipeRaw = readJson(path.join(WORK, 'recipes.json'), []);
const RECIPE_DETAILS = path.join(OUT, 'recipes');
fs.mkdirSync(RECIPE_DETAILS, { recursive: true });
for (const f of fs.readdirSync(RECIPE_DETAILS)) if (/^\d+\.json$/.test(f)) fs.unlinkSync(path.join(RECIPE_DETAILS, f));

const recipes = [];
const recipeBuckets = new Map();
for (const r of recipeRaw) {
  const ingredients = r.ingredients || [];
  const steps = (r.instructions && r.instructions.steps) || [];
  recipes.push({
    id: r.id,
    slug: r.slug,
    url: '/recipes/' + r.id + '-' + r.slug + '/',
    title: r.title,
    lead: truncateWords(r.lead, 220),
    image: localImg(clean(r.image || '')),
    provider: r.provider,
    difficulty: r.difficulty,
    totalDuration: r.totalDuration,
    cookingDuration: r.cookingDuration,
    portions: r.portions,
    likeCount: r.likeCount,
    tags: r.tags || [],
    ingredientCount: ingredients.length,
    stepCount: steps.length,
    ingredientProducts: [...new Set(ingredients.map(i => i.productId).filter(Boolean))].slice(0, 12),
  });
  const k = Math.floor(r.id / 500);
  if (!recipeBuckets.has(k)) recipeBuckets.set(k, {});
  recipeBuckets.get(k)[String(r.id)] = {
    ingredients,
    steps,
    tips: (r.instructions && r.instructions.tips) || null,
    portionPrice: r.portionPrice || null,
    published: r.published || null,
    videoUrl: r.videoUrl || null,
    conceptIcons: r.conceptIcons || [],
  };
}
for (const [k, obj] of recipeBuckets) fs.writeFileSync(path.join(RECIPE_DETAILS, k + '.json'), JSON.stringify(obj));
const recipeTags = new Map();
for (const r of recipes) for (const t of r.tags) recipeTags.set(t, (recipeTags.get(t) || 0) + 1);
// 食谱提供者聚合（原站有 /se/recipes/providers/<id>/ 页面）
const providerMap = new Map();
for (const r of recipes) {
  if (!r.provider) continue;
  const key = r.provider;
  const cur = providerMap.get(key) || { name: key, slug: slugify(key), count: 0 };
  cur.count++;
  providerMap.set(key, cur);
}
const providers = [...providerMap.values()].sort((a, b) => b.count - a.count);
console.log(`recipes: ${recipes.length}  标签 ${recipeTags.size}  提供者 ${providers.length}  配料/步骤分块 ${recipeBuckets.size}`);

// 食谱轻索引单独成文件（只在食谱相关页面按需拉取，避免每个页面都背 1MB）
fs.writeFileSync(path.join(OUT, 'recipes.json'), JSON.stringify(recipes));
console.log(`recipes.json: ${(fs.statSync(path.join(OUT, 'recipes.json')).size / 1024).toFixed(0)} KB`);

// 首页只需十来条食谱：放进 catalog.json，省掉首页加载 3.4MB 的完整 recipes.json
const homeRecipes = recipes
  .slice()
  .sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0))
  .filter(r => r.image)
  .slice(0, 12)
  .map(r => ({ id: r.id, slug: r.slug, url: r.url, title: r.title, image: r.image, difficulty: r.difficulty, totalDuration: r.totalDuration, cookingDuration: r.cookingDuration }));

// ---------------------------------------------------------------- Inspiration 编辑文章
// 内容页里补一页「Cookies och spårning」：直接从抓到的 GDPR 正文里抽对应章节
// （原站的「Hantera cookies」是个按钮而不是页面，这里只作为弹窗里的「阅读政策」入口）
const pagesDir = path.join(ROOT, 'src', 'data', 'pages');
if (fs.existsSync(path.join(pagesDir, 'gdpr.json'))) {
  const gdpr = readJson(path.join(pagesDir, 'gdpr.json'), { blocks: [] });
  const start = gdpr.blocks.findIndex(b => b.type === 'h' && /cookies och spå/i.test(b.text || ''));
  if (start >= 0) {
    const next = gdpr.blocks.findIndex((b, i) => i > start && b.type === 'h' && (b.level || 2) <= 2);
    const slice = gdpr.blocks.slice(start, next > start ? next : undefined);
    fs.writeFileSync(path.join(pagesDir, 'cookies.json'), JSON.stringify({
      slug: 'cookies', title: 'Cookies och spårning', source: 'mathem.se /se/legal/gdpr',
      blocks: slice,
    }));
    console.log(`cookies.json: 从 GDPR 抽出 ${slice.length} 块（章节「Cookies och spårning」）`);
  }
}

const editorialRaw = readJson(path.join(WORK, 'editorial.json'), []);const seasonalSlugs = new Set(readJson(path.join(WORK, 'seasonal-slugs.json'), []));
const articles = editorialRaw.map(a => ({
  slug: a.slug,
  url: '/inspiration/' + a.slug + '/',
  seasonalUrl: seasonalSlugs.has(a.slug) ? '/seasonal/' + a.slug + '/' : null,
  title: a.title,
  ingress: (a.ingress || '').slice(0, 300),
  image: localImg(clean(a.image || '')),
  blockCount: (a.sections || []).length,
  hasRecipes: (a.sections || []).some(s => s.type === 'recipes' && s.ids && s.ids.length),
  hasProducts: (a.sections || []).some(s => s.type === 'products' && s.ids && s.ids.length),
  chars: (a.sections || []).reduce((n, s) => n + (s.paras ? s.paras.join(' ').length : 0), 0),
}));
fs.writeFileSync(path.join(OUT, 'editorial.json'), JSON.stringify(editorialRaw.map(a => ({
  ...a,
  image: localImg(clean(a.image || '')),
  sections: (a.sections || []).map(s => ({
    ...s,
    image: s.image ? localImg(clean(s.image)) : undefined,
    links: s.links ? s.links.map(l => ({ ...l, image: l.image ? localImg(clean(l.image)) : null })) : undefined,
    cards: s.cards ? s.cards.map(c => ({ ...c, image: c.image ? localImg(clean(c.image)) : null })) : undefined,
  })),
}))));
console.log(`articles: ${articles.length}  有图 ${articles.filter(a => a.image && a.image.startsWith('/img/')).length}  有正文 ${articles.filter(a => a.chars > 200).length}`);

// ---------------------------------------------------------------- 首页专用商品摘要
// 首页要展示的商品（3 个板块 + 8 个部门滑轨，去重）直接嵌进 catalog.json，
// 让首页不必再拉 1.77MB 的 index-light.json；其它页面照旧按需拉索引。
const lightRowOf = (p) => {
  const cats = expandCats(p.cats);
  // 认证/产地图标（原站商品卡左下角那排 12px 小图标：瑞典国旗、KRAV、MSC、保鲜期…）
  const cls = (p.classifiers || []).filter(c => c.icon).slice(0, 3).map(c => `${c.icon.replace('/img/', '').replace('.webp', '')}~${c.name}`.replace(/~/g, '@'));
  return [p.id, p.name, p.extra || '', p.brand || '', p.brandId ?? 0, p.price ?? -1, p.unitPrice ?? -1, p.unitAbbr || '',
    p.disc && p.disc.was != null ? p.disc.was : -1, p.disc ? (p.disc.percent || 0) : 0,
    p.pills.slice(0, 3).map(x => `${x.label}~${x.variant || ''}`).join('|'), cats.join('|'), p.img || '', p.thumb || '', p.avail ? 1 : 0, p.restricted ? 1 : 0, cls.join('|')];
};
const homeIds = new Set();
for (const b of homeBlocks) for (const id of b.ids) homeIds.add(id);
for (const d of departments.slice(0, 8)) {
  for (const p of summaries.filter(x => x.cats.some(c => catIndex.has(c) && (c === d.id || catIndex.get(c).chain?.includes(d.id)))) .slice(0, 24)) homeIds.add(p.id);
}
const homeProducts = summaries.filter(p => homeIds.has(p.id)).map(lightRowOf);
console.log(`homeProducts: ${homeProducts.length} 条（首页免拉 index-light）`);

// ---------------------------------------------------------------- 首页真实模块（原站 DOM 抓取）
const homeModulesRaw = readJson(path.join(WORK, 'home-modules.json'), {});
const loc = (u) => (u ? localImg(clean(u)) : null);
const modImgs = (list) => (list || []).map(im => ({ src: loc(im.src), alt: im.alt || '', use: im.use || null })).filter(im => im.src);
const splitMod = (m) => (m ? {
  headingTag: m.headingTag || 'h1', heading: m.heading,
  texts: m.texts || [], ctaText: m.ctaText, ctaHref: m.ctaHref,
  images: modImgs(m.images),
} : null);
const homeModules = {
  hero: splitMod((homeModulesRaw.hero || [])[0]),
  job: splitMod(homeModulesRaw.job),
  allt: {
    heading: 'Allt du kan behöva finns ett klick bort',
    intro: 'Här hittar du allt du kan köpa i den fysiska matbutiken, men utan labyrinter, köer och blodsockerfall.',
    cta: { text: 'Se alla kategorier', href: '/categories/' },
    cards: (homeModulesRaw.allt || []).map(c => ({
      title: c.title, text: c.text,
      href: c.href ? c.href.replace(/^https:\/\/www\.mathem\.se\/se/, '').replace(/^\/se/, '') : null,
      image: c.image ? loc(c.image.src) : null, alt: (c.image && c.image.alt) || '',
    })),
  },
  redo: homeModulesRaw.redo ? {
    heading: homeModulesRaw.redo.heading,
    texts: homeModulesRaw.redo.texts || [],
    ctas: (homeModulesRaw.redo.ctas || []).map(c => ({ text: c.text, href: (c.href || '').replace(/^https:\/\/www\.mathem\.se\/se/, '').replace(/^\/se/, '') })),
    image: homeModulesRaw.redo.images && homeModulesRaw.redo.images[0] ? loc(homeModulesRaw.redo.images[0].src) : null,
  } : null,
  fler: homeModulesRaw.fler ? {
    heading: homeModulesRaw.fler.heading,
    items: homeModulesRaw.fler.items || [],
    cta: { text: homeModulesRaw.fler.ctaText || 'Vanliga frågor', href: '/info/kundtjanst/' },
  } : null,
};
console.log(`homeModules: hero ${homeModules.hero ? homeModules.hero.images.length + ' 图' : '-'} · job ${homeModules.job ? homeModules.job.images.length + ' 图' : '-'} · allt ${homeModules.allt.cards.length} 卡 · redo ${homeModules.redo && homeModules.redo.image ? '有图' : '无图'} · fler ${homeModules.fler ? homeModules.fler.items.length : 0} 项`);

// 首页专用：Extrapris 的商品行（原站首页第二块）
/* Extrapris 模块：真实站折扣商品（排除 6 折专区那 11 件，避免两个区块重复） */
const homeDeals = summaries.filter(p => p.disc && p.disc.was != null && !SIX_FOLD_IDS.has(p.id))
  .sort((a, b) => (b.disc?.percent || 0) - (a.disc?.percent || 0)).slice(0, 36).map(lightRowOf);

/* 首页「40 % rabatt」专区（= 原价 6 折）：按 SIX_FOLD_IDS 的顺序输出这 11 件 */
const homeSix = [...SIX_FOLD_IDS].map(id => summaries.find(p => p.id === id)).filter(Boolean).map(lightRowOf);

// ---------------------------------------------------------------- 搜索索引（独立、可流式解析）
// 行格式：id \t 归一化搜索串 \t 价格(öre)
const lines = summaries.map(p => {
  const hay = norm(`${p.name} ${p.extra || ''} ${p.brand || ''}`).replace(/[\t\n\r]/g, ' ').slice(0, 150);
  return `${p.id}\t${hay}\t${p.price == null ? -1 : p.price}`;
});
fs.writeFileSync(path.join(OUT, 'search-index.txt'), lines.join('\n'));

// 列表页用的精简索引（首页轮播/分类页只要 45KB 级别）
const lightOrder = catSeed.map(c => c.id);
const light = summaries.map(lightRowOf);   // 与首页同一套行构造（含祖先分类展开，见 lightRowOf）
fs.writeFileSync(path.join(OUT, 'index-light.json'), JSON.stringify(light));

// 汇总输出（不含大索引，页面运行时按需拉取）
const catalog = {
  generatedAt: new Date().toISOString(),
  counts: { products: summaries.length, categories: categories.length, brands: brands.filter(b => b.productCount > 0).length },
  categories,
  brands: brands.filter(b => b.productCount > 0),
  chunks,
  hero,
  homeBlocks,
  homeProducts,
  homeModules,
  homeDeals,
  homeSix,
  quickCats,
  legal: legalOut,
  recipeTags: [...recipeTags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([name, count]) => ({ name, count })),
  providers,
  recipeCount: recipes.length,
  homeRecipes,
  articles,
  articleCount: articles.length,
  homeText: {
    sections: [
      { title: 'Planera veckans middagar', sub: 'Tusentals recept att klicka hem', href: '/recipes/' },
      { title: 'Handla till jobbet', sub: 'Få gratis leverans i tre månader.', href: '/foretag/' },
    ],
    reasons: [
      { title: 'Garanterat fräscht', sub: 'Vi garanterar alltid fräscha varor. De slipper dessutom ta omvägen genom butiken.' },
      { title: 'Panta hemifrån', sub: 'Beställ en pantpåse, fyll den och lämna till vår chaufför och få pantpengarna på Mathemkontot.' },
      { title: 'Billig och bra mat i låda', sub: 'Lådor skyddar dina varor och gör att vi kan leverera effektivare, och därför pressa prisen.' },
      { title: 'Schyssta leveranser', sub: 'Boka en leverans som passar dig. Välj efter bästa tid, lägsta pris eller snällast mot klimatet.' },
    ],
  },
};

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify(catalog));

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

const DIST_DATA = path.join(ROOT, 'dist', 'data');
const distReady = process.argv.includes('--to-dist') || fs.existsSync(path.join(ROOT, 'dist', 'index.html'));
if (distReady) {
  fs.rmSync(DIST_DATA, { recursive: true, force: true });
  copyDir(OUT, DIST_DATA);
  console.log('copied data -> dist/data');
}

console.log(`catalog.json: ${(fs.statSync(path.join(OUT, 'catalog.json')).size / 1024).toFixed(0)} KB (meta only)`);
console.log(`index-light.json: ${(fs.statSync(path.join(OUT, 'index-light.json')).size / 1024 / 1024).toFixed(2)} MB`);
console.log(`search-index.txt: ${(fs.statSync(path.join(OUT, 'search-index.txt')).size / 1024).toFixed(0)} KB`);
console.log(`products=${summaries.length} categories=${categories.length} brands=${catalog.brands.length} chunks=${chunks.length}`);
console.log('departments:', departments.slice(0, 20).map(d => `${d.name}(${d.productCount})`).join(', '));
