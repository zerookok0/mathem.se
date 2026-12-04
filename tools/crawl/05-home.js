// Pull homepage content inventory + category tree (from megamenu API) + header/footer nav
const fs = require('fs');
const path = require('path');
const { get, writeJson } = require('./lib');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'raw');

function collectBanners(html) {
  const out = new Set();
  for (const m of html.matchAll(/https:\/\/images\.mathem\.se\/prod\/(campaigns|banners|pinned_categories)\/[^"'\\ )]+/g)) out.add(m[0]);
  return [...out];
}

function collectCatLinks(html) {
  const out = new Map();
  for (const m of html.matchAll(/href="(\/se\/categories\/[^"]+)"[^>]*>([^<]{0,80})/g)) {
    const u = m[1];
    const id = (u.match(/\/(\d+)-[^\/]+\/?$/) || [])[1];
    if (id && !out.has(Number(id))) out.set(Number(id), { id: Number(id), url: u, name: m[2].trim() });
  }
  return [...out.values()];
}

(async () => {
  const home = await get('https://www.mathem.se/se/', { accept: 'text/html' });
  fs.writeFileSync(path.join(RAW, 'home-se.html'), home.body);
  console.log('home bytes', home.body.length);

  const banners = collectBanners(home.body);
  console.log('banner/campaign images:', banners.length);
  fs.writeFileSync(path.join(WORK, 'home-banners.json'), JSON.stringify(banners, null, 1));

  const catLinks = collectCatLinks(home.body);
  console.log('category links on home:', catLinks.length);
  fs.writeFileSync(path.join(WORK, 'home-catlinks.json'), JSON.stringify(catLinks, null, 1));

  // footer + header text
  const stripped = home.body.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, '\n').replace(/\n{2,}/g, '\n');
  fs.writeFileSync(path.join(WORK, 'home-text.txt'), stripped);
  console.log('home text chars', stripped.length);

  // megamenu tree
  const mm = await get('https://www.mathem.se/api/v1/app-components/megamenu/');
  fs.writeFileSync(path.join(WORK, 'megamenu.json'), JSON.stringify(mm.json, null, 1));
  console.log('megamenu status', mm.status, 'bytes', JSON.stringify(mm.json || {}).length);

  // app components that feed the home page
  const comps = ['popular-products', 'new-products', 'app-products-discounted', 'staples-shelf-v1', 'unique-for-you', 'segmented-for-you', 'feed', 'how-to-order', 'welcome-incentive'];
  const got = {};
  for (const c of comps) {
    const r = await get(`https://www.mathem.se/api/v1/app-components/${c}/`);
    got[c] = r.status;
    if (r.status === 200) fs.writeFileSync(path.join(WORK, `comp-${c}.json`), JSON.stringify(r.json, null, 1));
  }
  console.log('components:', JSON.stringify(got));
})().catch(e => { console.error(e); process.exit(1); });
