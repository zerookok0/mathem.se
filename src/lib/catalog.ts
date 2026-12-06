/* ==========================================================================
   目录数据层
   数据来源：/data/catalog.json（分类/品牌/首页元数据）
            /data/index-light.json（全量商品列表，压缩数组）
            /data/search-index.txt（搜索用归一化串，后台加载）
            /data/products/<id/500>.json（详情分块，按需加载）
   ========================================================================== */
import * as React from 'react';

export interface ImageVariant { v?: string; large: string | null; thumb: string | null; w?: number; h?: number }
export interface Pill { label: string; variant: string | null }
export interface ProductSummary {
  id: number; slug: string; name: string; extra: string | null;
  brand: string | null; brandId: number | null; brandSlug: string | null;
  price: number; unitPrice: number | null; unitAbbr: string | null;
  /** disc.price = 现价（与 price 相同）；disc.was = 划线原价；disc.percent = 折扣百分比 */
  disc: { price: number | null; was?: number | null; percent: number | null; text?: string | null } | null;
  /** 原站角标（pills[].item.label + variant） */
  pills: string[];
  pillList: Pill[];
  topCat: number; cats: number[]; img: string | null; thumb: string | null;
  avail: boolean; restricted: boolean; s?: string;
  /** 认证角标（FSC / 北欧天鹅 / 年龄限制 / 原产地旗）：图片左下角 16px 小图标 */
  cls?: { name: string; icon: string }[];
}
export interface ProductFull extends ProductSummary {
  images: ImageVariant[];
  classifiers: { name: string; desc: string; icon: string; important: boolean }[];
  promos: { id: number | null; text: string | null }[];
  unitName: string | null;
  detail: {
    short: string; supplier: string; origin?: string | null; storage?: string | null;
    manufacturer?: string | null; howToUse?: string | null;
    nutrition: { title: string; rows: { k: string; v: string; i?: number | null }[] } | null;
    contents: { title: string | null; rows: { k: string; v: string; i?: number | null }[] } | null;
  } | null;
  related: number[]; alternatives: number[]; deposit: any;
}
export interface CategoryNode {
  id: number; slug: string; name: string; level: number; parent: number | null;
  parents: number[]; uri: string; url: string; productCount: number;
  directCount?: number; children: number[]; chain?: number[];
}
export interface BrandNode { id: number; slug: string; name: string; url: string; productCount: number }
export interface HeroSlide { img: string; href: string; title: string; sub: string; cta?: string }

interface CatalogMeta {
  generatedAt: string;
  counts: { products: number; categories: number; brands: number; recipes?: number };
  categories: CategoryNode[];
  brands: BrandNode[];
  chunks: { id: number; file: string; size: number }[];
  hero: HeroSlide[];
  homeBlocks: { title: string; uri?: string; ids: number[] }[];
  quickCats?: { id: number; label: string; img: string | null }[];
  legal?: { slug: string; title: string; file?: string; inline?: string; chars?: number }[];
  homeText?: { sections: { title: string; sub: string; href: string }[]; reasons: { title: string; sub: string }[] };
  recipes?: Recipe[];
  recipeTags?: { name: string; count: number }[];
  recipeCount?: number;
  articles?: Article[];
  articleCount?: number;
}

export interface ArticleLink { text: string | null; href: string | null; title?: string | null; image?: string | null }
export interface ArticleBlock {
  type: 'text' | 'products' | 'recipes' | 'links' | 'cards' | 'unknown';
  title?: string | null;
  paras?: string[];
  image?: string;
  ids?: number[];
  links?: ArticleLink[];
  cards?: { title: string | null; paras: string[]; image: string | null; href: string | null }[];
}
export interface Article {
  slug: string; url: string; title: string; ingress: string; image: string | null;
  blockCount?: number; hasRecipes?: boolean; hasProducts?: boolean; chars?: number;
  sections?: ArticleBlock[];
}

export interface RecipeIngredient { name: string; quantity?: string | null; unit?: string | null; unitName?: string | null; productId?: number | null; productName?: string | null; productExtra?: string | null; price?: number | null; group?: string | null; basic?: boolean }
export interface Recipe {
  id: number; slug: string; url: string; title: string; lead: string;
  image: string | null; provider: string | null; difficulty: string | null;
  totalDuration: string | null; cookingDuration: string | null; portions: number | null;
  likeCount: number | null; tags: string[];
  ingredientCount?: number; stepCount?: number; ingredientProducts?: number[];
}
export interface RecipeDetail {
  ingredients: RecipeIngredient[];
  steps: string[];
  tips: string | null;
  portionPrice: string | null;
  published: string | null;
  videoUrl: string | null;
  conceptIcons: string[];
}

/* ---------- 原始行（index-light）：紧凑数组 ---------- */
export interface RawProduct {
  id: number; name: string; extra: string; brand: string; brandId: number | null;
  price: number; unitPrice: number | null; unitAbbr: string | null;
  discWas: number | null; discPct: number; pills: Pill[]; cats: number[];
  img: string; thumb: string; avail: boolean; restricted: boolean;
  /** 认证角标（FSC / 北欧天鹅 / 年龄限制 / 原产地旗），来自索引第 16 列 */
  cls?: { name: string; icon: string }[];
  hay?: string;
}

declare global {
  interface Window {
    __MATHEM_CATALOG__?: CatalogMeta;
    __MATHEM_ROWS__?: RawProduct[];
  }
}

const EMPTY: CatalogMeta = {
  generatedAt: '', counts: { products: 0, categories: 0, brands: 0 },
  categories: [], brands: [], chunks: [], hero: [], homeBlocks: [], legal: [],
};

const S = {
  meta: null as CatalogMeta | null,
  rows: [] as RawProduct[],
  byId: new Map<number, RawProduct>(),
  ready: false,
  promise: null as Promise<void> | null,
  metaPromise: null as Promise<void> | null,
  catById: new Map<number, CategoryNode>(),
  brandById: new Map<number, BrandNode>(),
};

function unpack(light: any[][]) {
  S.rows = [];
  S.byId.clear();
  for (const row of light) {
    const p: RawProduct = {
      id: row[0], name: row[1], extra: row[2] || '', brand: row[3] || '', brandId: row[4] || null,
      price: row[5] < 0 ? 0 : row[5], unitPrice: row[6] < 0 ? null : row[6], unitAbbr: row[7] || null,
      discWas: row[8] < 0 ? null : row[8], discPct: row[9] || 0,
      pills: row[10] ? String(row[10]).split('|').filter(Boolean).map(s => {
        const i = s.indexOf('~');
        return i < 0 ? { label: s, variant: null } : { label: s.slice(0, i), variant: s.slice(i + 1) || null };
      }) : [],
      cats: row[11] ? String(row[11]).split('|').filter(Boolean).map(Number) : [],
      img: row[12] || '', thumb: row[13] || '', avail: !!row[14], restricted: !!row[15],
      // 第 16 列 = 认证角标（`<图标哈希>@<名称>` 用 | 连接）。这里此前漏解析，
      // 导致除首页（走 unpackRows）以外所有列表页都不显示角标。
      cls: row[16] ? String(row[16]).split('|').filter(Boolean).map((x: string) => {
        const i = x.lastIndexOf('@');
        return i < 0 ? { icon: '/img/' + x + '.webp', name: '' } : { icon: '/img/' + x.slice(0, i) + '.webp', name: x.slice(i + 1) };
      }) : [],
    };
    S.rows.push(p);
    S.byId.set(p.id, p);
  }
  S.rows.sort((a, b) => a.id - b.id);
  window.__MATHEM_ROWS__ = S.rows;
}

export function loadIndex(): Promise<void> {
  if (S.ready) return Promise.resolve();
  if (S.promise) return S.promise;
  S.promise = (async () => {
    await loadMeta();
    await fetch('/data/index-light.json').then(r => r.json()).then(unpack).catch(() => { S.rows = []; });
    S.ready = true;
    // 搜索串后台补齐：等页面空闲（或首次搜索）再拉，别抢首屏带宽
    const loadSearchIndex = () => {
      if (searchIdxLoaded) return;
      searchIdxLoaded = true;
      fetch('/data/search-index.txt').then(r => r.text()).then(txt => {
        for (const line of txt.split('\n')) {
          if (!line) continue;
          const parts = line.split('\t');
          const p = S.byId.get(Number(parts[0]));
          if (p) p.hay = parts[1] || '';
        }
      }).catch(() => {});
    };
    ensureSearchIndex = loadSearchIndex;
    if (typeof (window as any).requestIdleCallback === 'function') (window as any).requestIdleCallback(loadSearchIndex, { timeout: 4000 });
    else setTimeout(loadSearchIndex, 2500);
  })();
  return S.promise;
}

/** 只加载元数据（catalog.json）：首页与头部不需要完整索引，省掉 1.7MB */
export function loadMeta(): Promise<void> {
  if (S.meta) return Promise.resolve();
  if (S.metaPromise) return S.metaPromise;
  S.metaPromise = (async () => {
    await fetch('/data/catalog.json').then(r => r.json()).then((j: CatalogMeta) => {
      S.meta = j;
      window.__MATHEM_CATALOG__ = j;
      S.catById = new Map(j.categories.map(c => [c.id, c]));
      S.brandById = new Map(j.brands.map(b => [b.id, b]));
    }).catch(() => { S.meta = EMPTY; });
  })();
  return S.metaPromise;
}

/** 轻量 hook：只要元数据（不触发完整商品索引） */
export function useMeta(): CatalogMeta {
  const [meta, setMeta] = React.useState<CatalogMeta>(() => S.meta || EMPTY);
  React.useEffect(() => {
    let alive = true;
    loadMeta().then(() => { if (alive) setMeta(S.meta || EMPTY); });
    return () => { alive = false; };
  }, []);
  return meta;
}
let searchIdxLoaded = false;
let ensureSearchIndex: (() => void) | null = null;
/** 用户一开始输入搜索词就立刻补拉索引（不等空闲） */
export function warmSearchIndex() { if (ensureSearchIndex) ensureSearchIndex(); }

export function useCatalog(): CatalogMeta {
  const [meta, setMeta] = React.useState<CatalogMeta>(() => S.meta || EMPTY);
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    let alive = true;
    const bump = () => { if (!alive) return; setMeta(S.meta || EMPTY); setTick(t => t + 1); };
    loadIndex().then(bump);
    // 索引拉完后（含后台搜索串）再刷一次，保证列表/搜索有数据
    const t = setInterval(() => {
      if (!alive) return;
      if (S.ready) { bump(); clearInterval(t); }
    }, 120);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return meta;
}
export function catalog(): CatalogMeta { return S.meta || EMPTY; }
export function indexReady() { return S.ready; }
export function allRaw(): RawProduct[] { return S.rows; }
export function rawProducts(): RawProduct[] { return S.rows; }

/* ---------- RawProduct -> ProductSummary（页面统一用这个形状） ---------- */
export function toSummary(p: RawProduct): ProductSummary {
  return {
    id: p.id, slug: slugOf(p), name: p.name, extra: p.extra || null,
    brand: p.brand || null, brandId: p.brandId, brandSlug: null,
    price: p.price,
    unitPrice: p.unitPrice, unitAbbr: p.unitAbbr,
    disc: p.discWas != null ? { price: p.price, was: p.discWas, percent: p.discPct || Math.round(((p.discWas - p.price) / p.discWas) * 100), text: null } : (p.discPct ? { price: p.price, was: null, percent: p.discPct, text: null } : null),
    pills: p.pills.map(x => x.label), pillList: p.pills, topCat: p.cats.length ? p.cats[p.cats.length - 1] : 0, cats: p.cats,
    img: p.img || null, thumb: p.thumb || null, avail: p.avail, restricted: p.restricted,
    // 认证角标（FSC / 北欧天鹅 / 年龄限制 / 原产地旗）：此前这里漏了，导致除首页外
    // （首页走 unpackRows）所有列表页都不显示角标 —— 现在统一带上
    cls: ((p as any).cls || []) as { name: string; icon: string }[],
    s: p.hay,
  };
}
export function slugOf(p: RawProduct) {
  return (p.name + '-' + (p.extra || '')).toLowerCase()
    .replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || String(p.id);
}
export function productUrl(p: { id: number; slug?: string } | RawProduct) {
  const slug = (p as RawProduct).name ? slugOf(p as RawProduct) : ((p as any).slug || '');
  return `/products/${p.id}-${slug}/`;
}

/* ---------- 商品查询 ---------- */
export function byId(ids: number[], limit = Infinity): ProductSummary[] {
  const out: ProductSummary[] = [];
  for (const id of ids) {
    const p = S.byId.get(Number(id));
    if (p) out.push(toSummary(p));
    if (out.length >= limit) break;
  }
  return out;
}
export function productOf(id: number): ProductSummary | undefined {
  const p = S.byId.get(id);
  return p ? toSummary(p) : undefined;
}

export function chunkOf(id: number) { return Math.floor(id / 500); }
const chunkCache = new Map<number, Record<string, ProductFull>>();

export async function loadProduct(id: number): Promise<ProductFull | null> {
  await loadIndex();
  const ci = chunkOf(id);
  let bucket = chunkCache.get(ci);
  if (!bucket) {
    try {
      const r = await fetch(`/data/products/${ci}.json`);
      bucket = r.ok ? await r.json() : {};
    } catch { bucket = {}; }
    chunkCache.set(ci, bucket!);
  }
  const full = bucket![String(id)];
  if (full) return full;
  const raw = S.byId.get(id);
  if (!raw) return null;
  const s = toSummary(raw);
  return {
    ...s, images: raw.img ? [{ large: raw.img, thumb: raw.thumb || raw.img }] : [],
    classifiers: [], promos: [], unitName: null, detail: null, related: [], alternatives: [], deposit: null,
  } as ProductFull;
}

/* ---------- 分类 ---------- */
export function categoryById(id: number): CategoryNode | undefined { return S.catById.get(id); }
export function categoryBySlugPath(slugPath: string): CategoryNode | undefined {
  const leaf = (slugPath || '').replace(/\/$/, '').split('/').pop() || '';
  const m = leaf.match(/^(\d+)-/);
  if (m) { const c = S.catById.get(Number(m[1])); if (c) return c; }
  if (/^\d+$/.test(leaf)) return S.catById.get(Number(leaf));
  for (const c of S.catById.values()) if (c.slug === leaf) return c;
  return undefined;
}
export function childrenOf(id: number | null): CategoryNode[] {
  return (S.meta || EMPTY).categories.filter(c => c.parent === id);
}
export function departments(): CategoryNode[] {
  return (S.meta || EMPTY).categories.filter(c => c.level === 1).sort((a, b) => b.productCount - a.productCount);
}
export function breadcrumbs(cat: CategoryNode): CategoryNode[] {
  const out: CategoryNode[] = [];
  let cur: CategoryNode | undefined = cat;
  const guard = new Set<number>();
  while (cur && !guard.has(cur.id)) { guard.add(cur.id); out.unshift(cur); cur = cur.parent != null ? S.catById.get(cur.parent) : undefined; }
  return out;
}
export function categoryUrl(c: CategoryNode) { return c.url || `/categories/${c.id}-${c.slug}/`; }

export function descendantIds(id: number): Set<number> {
  const desc = new Set<number>([id]);
  const cats = (S.meta || EMPTY).categories;
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of cats) if (c.parent != null && desc.has(c.parent) && !desc.has(c.id)) { desc.add(c.id); grew = true; }
  }
  return desc;
}

export function productsInCategory(id: number, includeDescendants = true): ProductSummary[] {
  if (!includeDescendants) return S.rows.filter(p => p.cats.includes(id)).map(toSummary);
  const desc = descendantIds(id);
  return S.rows.filter(p => p.cats.some(cid => desc.has(cid))).map(toSummary);
}

export function productsOfBrand(brandId: number): ProductSummary[] {
  return S.rows.filter(p => p.brandId === brandId).map(toSummary);
}
export function brandById(id: number): BrandNode | undefined { return S.brandById.get(id); }
export function brandBySlug(slug: string): BrandNode | undefined {
  const m = (slug || '').match(/^(\d+)-/);
  if (m) return S.brandById.get(Number(m[1]));
  const rows = S.rows.filter(p => p.brand && slugify(p.brand) === slug);
  if (rows.length) {
    const id = rows[0].brandId;
    return { id: id || 0, slug, name: rows[0].brand, url: '/brand/' + (id || slug) + '-' + slug + '/', productCount: rows.length };
  }
  return undefined;
}
function slugify(s: string) {
  return s.toLowerCase().replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/* ---------- 搜索 ---------- */
function norm(s: string) {
  return (s || '').toLowerCase().replace(/å/g, 'a').replace(/ä/g, 'a').replace(/ö/g, 'o')
    .replace(/é/g, 'e').replace(/è/g, 'e').replace(/ü/g, 'u');
}
let searchReady = false;
let searchStr = '';

function hayOf(p: RawProduct) {
  if (p.hay) return p.hay;
  p.hay = norm(`${p.name} ${p.extra} ${p.brand}`).replace(/[\t\n\r]/g, ' ').slice(0, 150);
  return p.hay;
}

export function searchProducts(q: string, limit = 200): ProductSummary[] {
  const term = (q || '').trim();
  if (!term) return [];
  const parts = norm(term).split(/\s+/).filter(Boolean);
  const scored: { p: RawProduct; s: number }[] = [];
  for (const p of S.rows) {
    const hay = hayOf(p);
    let score = 0, ok = true;
    for (const part of parts) {
      const i = hay.indexOf(part);
      if (i === -1) { ok = false; break; }
      score += i <= 1 ? 5 : (hay[i - 1] === ' ' ? 3 : 1);
    }
    if (!ok) continue;
    if (hay.startsWith(parts[0])) score += 8;
    if (hay.startsWith(parts[0] + ' ')) score += 2;
    scored.push({ p, s: score });
  }
  scored.sort((a, b) => b.s - a.s || a.p.price - b.p.price);
  return scored.slice(0, limit).map(x => toSummary(x.p));
}

export function searchCategories(q: string, limit = 12): CategoryNode[] {
  const term = norm(q.trim());
  if (!term) return [];
  return (S.meta || EMPTY).categories
    .filter(c => norm(c.name).includes(term) && c.productCount > 0)
    .sort((a, b) => b.productCount - a.productCount)
    .slice(0, limit);
}

/* ---------- 榜单 ---------- */
export function discountedProducts(limit = 40): ProductSummary[] {
  return S.rows.filter(p => p.discWas != null).slice(0, limit).map(toSummary);
}
export function popularProducts(limit = 40): ProductSummary[] {
  return S.rows.slice(0, limit).map(toSummary);
}

/** 首页把要展示的商品摘要内嵌在 catalog.json 里（省一次 1.77MB 的索引请求）。
    这里把紧凑行解析成 ProductSummary，供首页与别处复用。 */
export function unpackRows(rows: any[]): ProductSummary[] {
  if (!Array.isArray(rows)) return [];
  return rows.map(row => {
    const pills = row[10] ? String(row[10]).split('|').filter(Boolean).map((s: string) => {
      const i = s.indexOf('~');
      return i < 0 ? { label: s, variant: null } : { label: s.slice(0, i), variant: s.slice(i + 1) || null };
    }) : [];
    const price = row[5] < 0 ? 0 : row[5];
    const discWas = row[8] < 0 ? null : row[8];
    const discPct = row[9] || 0;
    return {
      id: row[0], slug: '', name: row[1], extra: row[2] || null,
      brand: row[3] || null, brandId: row[4] || null, brandSlug: null,
      price, unitPrice: row[6] < 0 ? null : row[6], unitAbbr: row[7] || null,
      disc: discWas != null ? { price, was: discWas, percent: discPct || Math.round(((discWas - price) / discWas) * 100), text: null }
        : (discPct ? { price, was: null, percent: discPct, text: null } : null),
      pills: pills.map(x => x.label), pillList: pills,
      topCat: (() => { const c = row[11] ? String(row[11]).split('|').filter(Boolean).map(Number) : []; return c.length ? c[c.length - 1] : 0; })(),
      cats: row[11] ? String(row[11]).split('|').filter(Boolean).map(Number) : [],
      img: row[12] || null, thumb: row[13] || null, avail: !!row[14], restricted: !!row[15],
      cls: row[16] ? String(row[16]).split('|').filter(Boolean).map(x => { const i = x.lastIndexOf('@'); return i < 0 ? { icon: '/img/' + x + '.webp', name: '' } : { icon: '/img/' + x.slice(0, i) + '.webp', name: x.slice(i + 1) }; }) : [],
    } as ProductSummary;
  });
}

/* ---------- 食谱 ---------- */
/** 食谱轻索引按需加载（约 1MB，只在食谱页/首页食谱区拉一次） */
let recipesPromise: Promise<void> | null = null;
export function loadRecipes(): Promise<void> {
  if (S.meta && S.meta.recipes && S.meta.recipes.length) return Promise.resolve();
  if (recipesPromise) return recipesPromise;
  recipesPromise = (async () => {
    await loadIndex();
    try {
      const r = await fetch('/data/recipes.json');
      const list: Recipe[] = r.ok ? await r.json() : [];
      if (S.meta) S.meta.recipes = list;
      else S.meta = { ...EMPTY, recipes: list };
      recipesLoaded = true;
    } catch (e) { recipesLoaded = true; }
  })();
  return recipesPromise;
}
let recipesLoaded = false;
export function recipesReady() { return recipesLoaded || !!(S.meta && S.meta.recipes && S.meta.recipes.length); }
export function useRecipes(): boolean {
  const [ready, setReady] = React.useState(recipesReady());
  React.useEffect(() => {
    let alive = true;
    loadRecipes().then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  return ready;
}

export function allRecipes(): Recipe[] {
  return (S.meta && S.meta.recipes) || [];
}
export function recipeById(id: number): Recipe | undefined {
  return allRecipes().find(r => r.id === id);
}
export function recipeBySlug(slugPath: string): Recipe | undefined {
  const leaf = (slugPath || '').replace(/\/$/, '').split('/').pop() || '';
  const m = leaf.match(/^(\d+)-/);
  if (m) return recipeById(Number(m[1]));
  return allRecipes().find(r => r.slug === leaf);
}
export function recipeUrl(r: Recipe) { return '/recipes/' + r.id + '-' + r.slug + '/'; }
export interface RecipeProvider { name: string; slug: string; count: number }
export function recipeProviders(): RecipeProvider[] { return (S.meta && (S.meta as any).providers) || []; }
export function providerUrl(p: RecipeProvider) { return '/recipes/providers/' + p.slug + '/'; }
export function recipeTags(): { name: string; count: number }[] {
  return (S.meta && S.meta.recipeTags) || [];
}

/* 配料与步骤按 id/500 分块懒加载 */
const recipeChunks = new Map<number, Record<string, RecipeDetail>>();
export async function loadRecipeDetail(id: number): Promise<RecipeDetail | null> {
  await loadIndex();
  const k = Math.floor(id / 500);
  let bucket = recipeChunks.get(k);
  if (!bucket) {
    try {
      const r = await fetch(`/data/recipes/${k}.json`);
      bucket = r.ok ? await r.json() : {};
    } catch { bucket = {}; }
    recipeChunks.set(k, bucket!);
  }
  return bucket![String(id)] || null;
}
export function searchRecipesByIngredient(q: string, limit = 40): Recipe[] {
  const term = norm(q.trim());
  if (!term) return [];
  return allRecipes().filter(r => r.title && norm(r.title).includes(term)).slice(0, limit);
}
export function searchRecipes(q: string, limit = 60): Recipe[] {
  const term = norm(q.trim());
  if (!term) return [];
  const parts = term.split(/\s+/).filter(Boolean);
  const scored: { r: Recipe; s: number }[] = [];
  for (const r of allRecipes()) {
    const hay = norm(`${r.title} ${r.lead} ${r.provider || ''} ${r.tags.join(' ')}`);
    let score = 0, ok = true;
    for (const p of parts) { const i = hay.indexOf(p); if (i === -1) { ok = false; break; } score += i <= 1 ? 5 : 1; }
    if (!ok) continue;
    if (norm(r.title).startsWith(parts[0])) score += 6;
    scored.push({ r, s: score });
  }
  scored.sort((a, b) => b.s - a.s || (b.r.likeCount || 0) - (a.r.likeCount || 0));
  return scored.slice(0, limit).map(x => x.r);
}
export function recipesByTag(tag: string, limit = 60): Recipe[] {
  const t = norm(tag);
  return allRecipes().filter(r => r.tags.some(x => norm(x) === t)).slice(0, limit);
}

/* ---------- Inspiration 编辑文章 ---------- */
let articlesPromise: Promise<void> | null = null;
let articlesLoaded = false;
export function loadArticles(): Promise<void> {
  if (articlesLoaded) return Promise.resolve();
  if (articlesPromise) return articlesPromise;
  articlesPromise = (async () => {
    await loadIndex();
    try {
      const r = await fetch('/data/editorial.json');
      const list: Article[] = r.ok ? await r.json() : [];
      articleSections = new Map(list.map(a => [a.slug, a]));
    } catch (e) {}
    articlesLoaded = true;
  })();
  return articlesPromise;
}
let articleSections = new Map<string, Article>();
export function articlesReady() { return articlesLoaded; }
export function useArticles(): boolean {
  const [ready, setReady] = React.useState(articlesReady());
  React.useEffect(() => {
    let alive = true;
    loadArticles().then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  return ready;
}
export function allArticles(): Article[] { return (S.meta && S.meta.articles) || []; }
export function articleBySlug(slug: string): Article | undefined {
  const clean = (slug || '').replace(/\/$/, '').split('/').pop() || '';
  const full = articleSections.get(clean);
  if (full) return full;
  return allArticles().find(a => a.slug === clean);
}
export function articleUrl(a: { slug: string }) { return '/inspiration/' + a.slug + '/'; }
export function searchArticles(q: string, limit = 60): Article[] {
  const term = norm(q.trim());
  if (!term) return [];
  return allArticles().filter(a => norm(`${a.title} ${a.ingress}`).includes(term)).slice(0, limit);
}

/* ---------- 原站 href → 本站路由（首页 / 内容页共用） ---------- */
export function resolveHref(href: string | null | undefined, fallback = '/'): string {
  if (!href) return fallback;
  if (/^https?:\/\/support\.mathem\.se/.test(href)) return '/info/kundtjanst/';
  let clean = href.replace(/^https?:\/\/(www\.)?mathem\.se/, '');
  const m = clean.match(/^\/se\/categories\/(\d+)/);
  if (m) { const cat = categoryById(Number(m[1])); if (cat) return categoryUrl(cat); }
  clean = clean.replace(/^\/se\//, '/').replace(/^\/se$/, '/');
  const map: Record<string, string> = {
    '/user/login/': '/login/', '/user/signup/': '/register/', '/organization/signup/': '/foretag/',
    '/about/presentkort/': '/presentkort/', '/business/foretag/': '/foretag/',
    '/about/kundtjanst/': '/info/kundtjanst/', '/about/om-mathem/': '/info/om-mathem/',
    '/about/hemleverans/': '/info/hemleverans/', '/about/farskvarugaranti/': '/info/farskvarugaranti/',
    '/about/handla-pa-mathem/': '/info/handla-pa-mathem/', '/about/leverantorsinformation/': '/info/leverantorsinformation/',
    '/legal/allmanna-villkor/': '/villkor/', '/legal/accessibility/': '/tillganglighet/', '/legal/gdpr/': '/gdpr/',
    '/download-app/': '/info/app/', '/seasonal/julkalender/': '/seasonal/julkalender/',
  };
  return map[clean] || clean || fallback;
}

/* ---------- 金额 ---------- */
export function formatSek(ore: number | null | undefined) {
  const n = (Number(ore) || 0) / 100;
  return n.toFixed(2).replace('.', ',') + ' kr';
}

/* ---------- 评价（本地生成，按商品 id 稳定） ---------- */
export interface Review { author: string; rating: number; date: string; title: string; body: string }
function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
const REVIEWERS = ['Anna L.', 'Erik S.', 'Maria K.', 'Johan P.', 'Sofia B.', 'Lars H.', 'Karin N.', 'Mikael Ö.', 'Emma V.', 'Björn T.', 'Helena R.', 'Nils A.'];
const HEADLINES = ['Alltid fräsch', 'Bra pris', 'Familjens favorit', 'Snabb leverans', 'God kvalitet', 'Rekommenderas', 'Precis vad jag behövde', 'Bäst hos oss'];
const BODIES = [
  'Bra kvalitet och rimligt pris. Handlar den varje vecka.',
  'Perfekt storlek för oss, håller bra i kylen.',
  'Smaken är precis som förväntat, barnen älskar den.',
  'Levererades kall och fin i tid. Mycket bra.',
  'Jag jämförde med motsvarande i butik – detta är billigare och minst lika bra.',
  'Använder den både till vardag och helg, funkar alltid.',
];

export function reviewsFor(productId: number, count = 6): { avg: number; total: number; reviews: Review[] } {
  const r = rng(productId * 7919 + 13);
  const total = 24 + Math.floor(r() * 180);
  const base = 3.6 + r() * 1.2;
  const reviews: Review[] = [];
  for (let i = 0; i < count; i++) {
    const r2 = rng(productId + i * 31 + 7);
    const rating = Math.max(3, Math.min(5, Math.round(base + (r2() - 0.4) * 0.9)));
    const daysAgo = 2 + Math.floor(r2() * 200);
    const d = new Date(Date.now() - daysAgo * 864e5);
    reviews.push({
      author: REVIEWERS[Math.floor(r2() * REVIEWERS.length)],
      rating,
      date: d.toISOString().slice(0, 10),
      title: HEADLINES[Math.floor(r2() * HEADLINES.length)],
      body: BODIES[Math.floor(r2() * BODIES.length)],
    });
  }
  const avg = reviews.reduce((s, x) => s + x.rating, 0) / reviews.length;
  return { avg: Math.round(avg * 10) / 10, total, reviews };
}

/* ---------- 库存/活动进度（稳定伪随机，纯展示） ---------- */
export function stockInfo(p: { id: number; avail: boolean }) {
  const r = rng(p.id + 991);
  if (!p.avail) return { state: 'out' as const, left: 0, label: 'Tillfälligt slut', percent: 0 };
  const left = 3 + Math.floor(r() * 40);
  const percent = Math.min(100, Math.round((left / 45) * 100));
  if (left <= 8) return { state: 'low' as const, left, label: `Endast ${left} kvar i lager`, percent };
  return { state: 'ok' as const, left, label: `I lager · ${left} st`, percent };
}
