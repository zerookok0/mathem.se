// Discovery: category tree, brand list, product id list (from sitemaps)
const fs = require('fs');
const path = require('path');
const { get, mapLimit, writeJson, CACHE } = require('./lib');

const WORK = path.join(__dirname, 'work');

function parseSitemap(xml) {
  const out = [];
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) out.push(m[1].trim());
  return out;
}

function catFromUrl(u) {
  // https://www.mathem.se/se/categories/78-mejeri-ost-juice/91-mjolk/
  const m = u.match(/\/se\/categories\/(.*?)\/?$/);
  if (!m) return null;
  const parts = m[1].split('/').filter(Boolean);
  const segs = parts.map(p => {
    const mm = p.match(/^(\d+)-(.+)$/);
    return mm ? { id: Number(mm[1]), slug: mm[2], seg: p } : { id: null, slug: p, seg: p };
  });
  if (!segs.length || segs[0].id == null) return null;
  const leaf = segs[segs.length - 1];
  return {
    id: leaf.id,
    slug: leaf.slug,
    path: segs.map(s => s.seg).join('/'),
    depth: segs.length,
    ancestors: segs.slice(0, -1).map(s => s.id),
    url: 'https://www.mathem.se/se/categories/' + segs.map(s => s.seg).join('/') + '/'
  };
}

(async () => {
  console.log('== sitemap index ==');
  const idx = await get('https://www.mathem.se/sitemap.xml', { accept: 'application/xml,text/xml,*/*' });
  const sms = parseSitemap(idx.body);
  const catSm = sms.filter(u => u.includes('/product-categories/'));
  const prodSm = sms.filter(u => u.includes('/products/'));
  const brandSm = sms.filter(u => u.includes('/brands/'));
  console.log('categories sitemaps:', catSm.length, 'product sitemaps:', prodSm.length, 'brand sitemaps:', brandSm.length);

  console.log('== categories ==');
  const catLists = await mapLimit(catSm, 3, u => get(u, { accept: 'application/xml,text/xml,*/*' }));
  const catUrls = [];
  for (const r of catLists) for (const u of parseSitemap(r.body || '')) catUrls.push(u);
  const cats = catUrls.map(catFromUrl).filter(Boolean);
  const uniq = new Map();
  for (const c of cats) uniq.set(c.id, c);
  const categories = [...uniq.values()].sort((a, b) => a.id - b.id);
  console.log('unique categories:', categories.length, 'max depth:', Math.max(...categories.map(c => c.depth)));
  writeJson(path.join(WORK, 'categories.json'), categories);

  console.log('== brands ==');
  const brandLists = await mapLimit(brandSm, 2, u => get(u, { accept: 'application/xml,text/xml,*/*' }));
  const brandUrls = [];
  for (const r of brandLists) for (const u of parseSitemap(r.body || '')) brandUrls.push(u);
  const brands = brandUrls.map(u => {
    const m = u.match(/\/se\/products\/brand\/(\d+)-([^/]+)\/?$/);
    return m ? { id: Number(m[1]), slug: m[2], url: u } : null;
  }).filter(Boolean);
  console.log('brands:', brands.length);
  writeJson(path.join(WORK, 'brands.json'), brands);

  console.log('== product ids ==');
  const prodLists = await mapLimit(prodSm, 3, u => get(u, { accept: 'application/xml,text/xml,*/*' }));
  const prodUrls = [];
  for (const r of prodLists) for (const u of parseSitemap(r.body || '')) prodUrls.push(u);
  const products = prodUrls.map(u => {
    const m = u.match(/\/se\/products\/(\d+)-([^/]+)\/?$/);
    return m ? { id: Number(m[1]), slug: m[2], url: u } : null;
  }).filter(Boolean);
  console.log('product urls:', products.length);
  writeJson(path.join(WORK, 'product-ids.json'), products);
})().catch(e => { console.error(e); process.exit(1); });
