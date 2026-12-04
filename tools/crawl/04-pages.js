// Pull legal / content pages verbatim + homepage banner inventory
const fs = require('fs');
const path = require('path');
const { get, mapLimit, writeJson } = require('./lib');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'raw');

const PAGES = [
  '/se/legal/allmanna-villkor/',
  '/se/legal/accessibility/',
  '/se/legal/gdpr/',
  '/se/about/om-mathem/',
  '/se/about/handla-pa-mathem/',
  '/se/about/hemleverans/',
  '/se/about/farskvarugaranti/',
  '/se/about/kundtjanst/',
  '/se/about/leverantorsinformation/',
  '/se/about/presentkort/',
  '/se/business/foretag/',
  '/se/download-app/',
  '/se/inspiration/inspiration/',
  '/se/products/',
  '/se/products/discounts/',
  '/se/products/news/',
  '/se/user/login/',
  '/se/user/signup/',
  '/se/checkout/',
];

function strip(html) {
  let t = html;
  t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  t = t.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  t = t.replace(/<!--[\s\S]*?-->/g, ' ');
  // keep heading structure
  t = t.replace(/<\/(h1|h2|h3|h4|p|li|div|section|tr)>/gi, '\n');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<[^>]+>/g, ' ');
  t = t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&ouml;/g, 'ö').replace(/&auml;/g, 'ä').replace(/&aring;/g, 'å')
    .replace(/&Ouml;/g, 'Ö').replace(/&Auml;/g, 'Ä').replace(/&Aring;/g, 'Å');
  t = t.replace(/[ \t\u00a0]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return t;
}

(async () => {
  const outDir = path.join(RAW, 'pages');
  fs.mkdirSync(outDir, { recursive: true });
  const index = [];
  await mapLimit(PAGES, 4, async (p) => {
    const url = 'https://www.mathem.se' + p;
    const r = await get(url, { accept: 'text/html,application/xhtml+xml' });
    if (r.status !== 200) { index.push({ p, status: r.status }); return; }
    const text = strip(r.body);
    const name = p.replace(/^\/|\/$/g, '').replace(/\//g, '__') + '.txt';
    fs.writeFileSync(path.join(outDir, name), text);
    const title = (r.body.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [, ''])[1].trim();
    const desc = (r.body.match(/<meta name="description" content="([^"]*)"/) || [, ''])[1];
    index.push({ p, status: 200, title, desc, chars: text.length, file: name, h1: [...r.body.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map(m => strip(m[1])).slice(0, 3) });
  });
  writeJson(path.join(WORK, 'pages-index.json'), index);
  console.log(index.map(i => `${i.p} ${i.status} ${i.chars || ''} ${i.title || ''}`).join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
