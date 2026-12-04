/**
 * 汇总 Inspiration 文章：正确解析 Sanity portable-text（textRaw）、LinkBlock（links_array）、
 * CardBlockNew（cards）、ProductBlock（products[].product.id）、RecipeRowBlock（recipe_ids）、cta/media。
 */
const fs = require('fs');
const path = require('path');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'raw', 'editorial');
const slugs = [
  ...JSON.parse(fs.readFileSync(path.join(WORK, 'inspiration-slugs.json'), 'utf8')),
  ...(fs.existsSync(path.join(WORK, 'seasonal-slugs.json'))
    ? JSON.parse(fs.readFileSync(path.join(WORK, 'seasonal-slugs.json'), 'utf8'))
    : []),
];
const uniqSlugs = [...new Set(slugs)];

const img = (o) => {
  if (!o) return null;
  if (typeof o === 'string') return o;
  if (o.url) return o.url;
  if (o.asset && o.asset.url) return o.asset.url;
  if (o.main_image) return img(o.main_image);
  if (o.image) return img(o.image);
  if (o.media) return img(o.media);
  return null;
};

/** Sanity portable text → 纯文本段落数组 */
const richText = (raw) => {
  if (!raw) return [];
  if (typeof raw === 'string') return [raw];
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const b of raw) {
    if (!b || !b.children) continue;
    const txt = b.children.map(c => (c && c.text) || '').join('').trim();
    if (txt) out.push(txt);
  }
  return out;
};

/** 内部/外部链接 → {text, href, image, title} */
const linkTo = (l) => {
  if (!l) return null;
  for (const x of (l.link || [])) {
    if (x && x.page) {
      const slug = x.page.slug && (x.page.slug.current || x.page.slug);
      return {
        text: l.link_display_text || x.page.title || null,
        href: slug ? '/inspiration/' + slug + '/' : null,
        title: x.page.title || null,
        image: img(x.page.main_image) || img(x.page),
      };
    }
    if (x && (x.url || x.uri)) {
      return { text: l.link_display_text || x.title || null, href: x.url || x.uri, title: x.title || null, image: img(x.image) };
    }
  }
  return { text: l.link_display_text || null, href: null, title: null, image: null };
};

const out = [];
let bad = 0;
const stats = { textBlocks: 0, productBlocks: 0, recipeBlocks: 0, linkBlocks: 0, cardBlocks: 0, withImages: 0, chars: 0 };

for (const s of uniqSlugs) {
  const f = path.join(RAW, s + '.json');
  if (!fs.existsSync(f)) { bad++; continue; }
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { bad++; continue; }
  const page = j && j.data && j.data.allEditorialPage && j.data.allEditorialPage[0];
  if (!page) { bad++; continue; }

  const blocks = [];
  for (const sec of (page.sections || [])) {
    for (const c of (sec.content || [])) {
      const t = c.__typename;
      if (t === 'TextBlock') {
        const paras = richText(c.textRaw);
        stats.textBlocks++;
        stats.chars += paras.join(' ').length;
        blocks.push({ type: 'text', title: c.title || null, paras, image: img(c.media) || img(c) });
      } else if (t === 'ProductBlock') {
        const ids = (c.products || []).map(p => (p && (p.product?.id ?? p.id))).filter(Boolean);
        stats.productBlocks++;
        blocks.push({ type: 'products', title: c.title || null, paras: richText(c.textRaw), ids: ids.slice(0, 24) });
      } else if (t === 'RecipeRowBlock') {
        const ids = (c.recipe_ids || []).map(r => (r && (r.recipe?.id ?? r.id))).filter(Boolean);
        stats.recipeBlocks++;
        blocks.push({ type: 'recipes', title: c.title || null, paras: richText(c.textRaw), ids: ids.slice(0, 24) });
      } else if (t === 'LinkBlock') {
        const links = (c.links_array || []).map(linkTo).filter(x => x && (x.href || x.text));
        stats.linkBlocks++;
        blocks.push({ type: 'links', title: c.title || null, links: links.slice(0, 12) });
      } else if (t === 'CardBlockNew') {
        const cards = (c.cards || []).map(cd => ({
          title: cd.title || null,
          paras: richText(cd.textRaw),
          image: img(cd),
          href: cd.link ? (cd.link.url || cd.link.uri || null) : null,
        })).filter(x => x.title || x.paras.length);
        stats.cardBlocks++;
        blocks.push({ type: 'cards', title: c.title || null, paras: richText(c.textRaw), cards: cards.slice(0, 12) });
      } else {
        blocks.push({ type: 'unknown', raw: t, title: c.title || null, paras: richText(c.textRaw) });
      }
    }
  }

  const article = {
    slug: s,
    url: '/inspiration/' + s + '/',
    title: page.heading || page.title || s.replace(/-/g, ' '),
    pageTitle: page.title || null,
    ingress: page.ingress || '',
    image: img(page.main_image),
    contentType: page.content_type || null,
    sections: blocks,
  };
  if (article.image) stats.withImages++;
  out.push(article);
}
console.log(`汇总: ${out.length} 篇（坏 ${bad}）  带主图 ${stats.withImages}`);
console.log('区块:', JSON.stringify(stats));
fs.writeFileSync(path.join(WORK, 'editorial.json'), JSON.stringify(out, null, 1));
console.log(`written work/editorial.json ${(fs.statSync(path.join(WORK, 'editorial.json')).size / 1024).toFixed(0)} KB`);
