// Fetch every product record and normalize into a compact catalog.
const fs = require('fs');
const path = require('path');
const { get, mapLimit, writeJson } = require('./lib');

const WORK = path.join(__dirname, 'work');
const ids = JSON.parse(fs.readFileSync(path.join(WORK, 'product-ids.json'), 'utf8'));
const LIMIT = Number(process.env.LIMIT || 0);
const list = LIMIT ? ids.slice(0, LIMIT) : ids;
console.log('products to fetch:', list.length, 'concurrency', process.env.CONC || 8);

const sek = v => {
  const n = Number(String(v == null ? '' : v).replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null; // öre
};

function localize(detailed) {
  if (!detailed || !Array.isArray(detailed.local)) return null;
  const sv = detailed.local.find(l => l.language === 'sv') || detailed.local[0];
  if (!sv) return null;
  return {
    short: sv.short_description || '',
    supplier: sv.description_from_supplier || '',
    nutrition: sv.nutrition_info_table ? { title: sv.nutrition_info_table.title, rows: (sv.nutrition_info_table.rows || []).map(r => ({ k: r.key, v: r.value, i: r.indent })) } : null,
    contents: sv.contents_table ? { title: sv.contents_table.title, rows: (sv.contents_table.rows || []).map(r => ({ k: r.key, v: r.value, i: r.indent })) } : null,
    storage: sv.storage_instructions || (sv.storage ? sv.storage : null) || null,
    origin: sv.origin || null,
    manufacturer: sv.manufacturer || null,
    howToUse: sv.how_to_use || null,
    allTables: Object.keys(sv).filter(k => k.endsWith('_table'))
  };
}

function normalize(p, meta) {
  const img = (p.images || []).map(i => ({
    v: i.variant,
    large: i.large && i.large.url, w: i.large && i.large.width, h: i.large && i.large.height,
    thumb: i.thumbnail && i.thumbnail.url
  }));
  const cats = (p.categories || []).map(c => ({ id: c.id, name: c.name, slug: c.slug, uri: c.uri, parents: (c.parents || []).map(x => x.id) }));
  return {
    id: p.id,
    slug: p.slug,
    full: p.full_name,
    name: p.name,
    extra: p.name_extra,
    brand: p.brand || null,
    brandId: p.brand_id || null,
    brandSlug: p.brand_slug || null,
    price: sek(p.gross_price),
    unitPrice: sek(p.gross_unit_price),
    unitAbbr: p.unit_price_quantity_abbreviation || null,
    unitName: p.unit_price_quantity_name || null,
    currency: p.currency || 'SEK',
    disc: p.discount ? {
      id: p.discount.discount_id, type: p.discount.discount_type || null,
      text: p.discount.label || p.discount.description || null,
      price: sek(p.discount.price || p.discount.discounted_price),
      percent: p.discount.percentage || p.discount.percent || null,
      raw: p.discount
    } : null,
    promos: (p.promotions || []).map(x => ({ id: x.id, text: x.label || x.description || x.name || null, raw: x })).slice(0, 6),
    promotion: p.promotion || null,
    pills: (p.pills || []).map(x => (typeof x === 'string' ? x : (x.label || x.name || x.text || null))).filter(Boolean),
    classifiers: (p.client_classifiers || []).map(c => ({ name: c.name, desc: c.description || '', icon: c.image_url, important: !!c.is_important })),
    avail: p.availability ? { ok: p.availability.is_available, code: p.availability.code, text: p.availability.description_short || p.availability.description || '' } : null,
    images: img,
    cats,
    deposit: p.bottle_deposit ? { price: sek(p.bottle_deposit.price || p.bottle_deposit.value), text: p.bottle_deposit.description || null } : null,
    bonus: p.bonus_info || null,
    restricted: !!p.is_restricted,
    ageLimit: p.restriction_age_limit || null,
    provider: p.provider || null,
    url: p.absolute_url || p.front_url || ('/se/products/' + p.id + '-' + p.slug + '/'),
    alternatives: (p.alternative_products || []).map(a => (a && a.id) || a),
    related: (p.related_products || []).map(a => (a && a.id) || a),
    detail: localize(p.detailed_info),
    sitemapSlug: meta && meta.slug
  };
}

(async () => {
  const out = [];
  const failed = [];
  let done = 0;
  await mapLimit(list, Number(process.env.CONC || 8), async (item) => {
    const r = await get(`https://www.mathem.se/api/v1/products/${item.id}/`);
    done++;
    if (done % 250 === 0) console.log(`  ${done}/${list.length}`);
    if (r.status !== 200 || !r.json || !r.json.id) { failed.push({ id: item.id, status: r.status }); return; }
    out.push(normalize(r.json, item));
  });
  out.sort((a, b) => a.id - b.id);
  console.log('ok:', out.length, 'failed:', failed.length);
  if (failed.length) console.log('failed ids:', failed.slice(0, 20).map(f => f.id).join(','));
  writeJson(path.join(WORK, 'products.json'), out);
  if (failed.length) writeJson(path.join(WORK, 'products-failed.json'), failed);
})().catch(e => { console.error(e); process.exit(1); });
