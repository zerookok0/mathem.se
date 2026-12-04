/**
 * 抓原站首页真实模块（hero / Allt-du-kan-behöva 卡片 / 求职 / Redo / Fler anledningar）
 * 输出 tools/crawl/work/home-modules.json；配图登记进 img-extra-map.json
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HOME = 'https://www.mathem.se/se/';

const raw = execFileSync('curl.exe', ['-sS', '-L', '--max-time', '45', '-A', UA, '-H', 'Accept-Language: sv-SE,sv;q=0.9', HOME], { encoding: 'utf8', maxBuffer: 64 << 20 });
console.log('HTML 长度:', raw.length);

const clean = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const unesc = (s) => clean(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const imgsIn = (seg) => {
  const out = [];
  for (const m of seg.matchAll(/<img[^>]*>/g)) {
    const src = m[0].match(/\ssrc="([^"]+)"/)?.[1];
    const alt = m[0].match(/\salt="([^"]*)"/)?.[1];
    if (src) out.push({ src: unesc(src), alt: clean(alt || '') });
  }
  return out;
};

/* ---------- ① hero：SSR 里 k-grid-span-5（文案） + k-grid-span-7（图）成对出现 ---------- */
const heroPairs = [];
const re5 = /<div class="k-grid-span-12 lg:k-grid-span-5[^"]*"[^>]*>(.*?)<\/div><div class="k-grid-span-12 lg:k-grid-span-7[^"]*"[^>]*>(.*?)<\/div>/g;
for (const m of raw.matchAll(re5)) {
  const left = m[1], right = m[2];
  const h = left.match(/<(h1|h2)[^>]*>(.*?)<\/\1>/);
  if (!h) continue;
  const paras = [...left.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map(x => clean(x[1].replace(/<[^>]+>/g, ''))).filter(Boolean);
  const cta = left.match(/<a class="k-button[^"]*"[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/);
  heroPairs.push({
    headingTag: h[1],
    heading: clean(h[2].replace(/<[^>]+>/g, '')),
    texts: paras,
    ctaText: cta ? clean(cta[2].replace(/<[^>]+>/g, '')) : null,
    ctaHref: cta ? unesc(cta[1]) : null,
    images: imgsIn(right),
  });
}
console.log('hero 幻灯片:', heroPairs.length, heroPairs.map(p => p.heading.slice(0, 24)).join(' | '));

/* ---------- ② "Allt du kan behöva" 4 张卡片 ---------- */
const alltIdx = raw.indexOf('Allt du kan behöva');
const alltCards = [];
if (alltIdx > 0) {
  const seg = raw.slice(alltIdx, alltIdx + 24000);
  const reCard = /<div class="k-card o92Wpa_hugeCard[^"]*"[^>]*>(.*?)(?=<div class="k-card o92Wpa_hugeCard|$)/g;
  for (const m of seg.matchAll(reCard)) {
    const body = m[1];
    const t = body.match(/<(h2|h3|strong)[^>]*>(.*?)<\/\1>/);
    const ps = [...body.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map(x => clean(x[1].replace(/<[^>]+>/g, ''))).filter(Boolean);
    const img = imgsIn(body)[0];
    const href = body.match(/<a[^>]*href="([^"]+)"/)?.[1];
    if (t || img) alltCards.push({ title: t ? clean(t[2].replace(/<[^>]+>/g, '')) : null, text: ps[0] || null, image: img || null, href: href ? unesc(href) : null });
  }
}
console.log('Allt 卡片:', alltCards.length, alltCards.map(c => c.title).join(' | '));

/* ---------- ③ 求职 / Redo / Fler anledningar ---------- */
const grabModule = (anchor, len = 12000) => {
  const i = raw.indexOf(anchor);
  return i < 0 ? null : raw.slice(Math.max(0, i - 2500), i + len);
};
const jobSeg = grabModule('Handla till jobbet');
const redoSeg = grabModule('Redo för ett nytt sätt att handla');
const flerSeg = grabModule('Fler anledningar');

const job = jobSeg ? {
  heading: 'Handla till jobbet. Få gratis leverans i tre månader.',
  texts: [...jobSeg.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map(x => clean(x[1].replace(/<[^>]+>/g, ''))).filter(t => t.length > 20).slice(0, 2),
  ctaText: jobSeg.match(/<a class="k-button[^"]*"[^>]*>(.*?)<\/a>/)?.[1]?.replace(/<[^>]+>/g, '').trim() || null,
  ctaHref: jobSeg.match(/<a class="k-button[^"]*"[^>]*href="([^"]+)"/)?.[1] || null,
  images: imgsIn(jobSeg).slice(0, 3),
} : null;

const redo = redoSeg ? {
  heading: 'Redo för ett nytt sätt att handla?',
  texts: [...redoSeg.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map(x => clean(x[1].replace(/<[^>]+>/g, ''))).filter(t => t.length > 20).slice(0, 2),
  ctas: [...redoSeg.matchAll(/<a class="k-button[^"]*"[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(m => ({ text: clean(m[2].replace(/<[^>]+>/g, '')), href: unesc(m[1]) })).slice(0, 3),
  images: imgsIn(redoSeg).slice(0, 2),
} : null;

const fler = flerSeg ? {
  heading: 'Fler anledningar',
  items: [...flerSeg.matchAll(/<h3[^>]*>(.*?)<\/h3>(?:.*?)<p[^>]*>(.*?)<\/p>/g)].map(m => ({ title: clean(m[1].replace(/<[^>]+>/g, '')), text: clean(m[2].replace(/<[^>]+>/g, '')) })).slice(0, 6),
  ctaText: flerSeg.match(/<a class="k-button[^"]*"[^>]*>(.*?)<\/a>/)?.[1]?.replace(/<[^>]+>/g, '').trim() || null,
  ctaHref: flerSeg.match(/<a class="k-button[^"]*"[^>]*href="([^"]+)"/)?.[1] || null,
} : null;

console.log('job:', job && job.texts[0]?.slice(0, 40), '| redo:', redo && redo.ctas.length, '个按钮 | fler:', fler && fler.items.length, '项');

const out = { hero: heroPairs, allt: alltCards, job, redo, fler, fetchedAt: new Date().toISOString() };
fs.writeFileSync(path.join(WORK, 'home-modules.json'), JSON.stringify(out, null, 1));
console.log('written work/home-modules.json', fs.statSync(path.join(WORK, 'home-modules.json')).size, 'bytes');

/* ---------- ④ 配图登记 ---------- */
const hashOf = (u) => crypto.createHash('sha1').update(String(u).split('?')[0]).digest('hex').slice(0, 16);
const mapPath = path.join(WORK, 'img-extra-map.json');
const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
let added = 0;
const collect = (o) => {
  if (!o) return;
  if (typeof o === 'string') { if (/^https?:/.test(o) && !map[o]) { map[o] = hashOf(o); added++; } return; }
  if (Array.isArray(o)) return o.forEach(collect);
  for (const v of Object.values(o)) collect(v);
};
collect(out);
fs.writeFileSync(mapPath, JSON.stringify(map, null, 1));
console.log(`新登记配图 ${added} 张（共 ${Object.keys(map).length}）`);
