// Pull design assets: CSS files, fonts, logo SVG, homepage structure
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { get, mapLimit, writeJson } = require('./lib');

const WORK = path.join(__dirname, 'work');
const RAW = path.join(WORK, 'raw');
fs.mkdirSync(RAW, { recursive: true });
const BASE = 'https://www.mathem.se';

function dl(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return dest;
  try {
    execFileSync('curl.exe', ['-sS', '-o', dest, '-L', '--max-time', '60', '-A', 'Mathem-Clone-Crawler-Bot/1.0', url]);
  } catch (e) { console.log('DL FAIL', url, e.message); return null; }
  return dest;
}

(async () => {
  // 1) homepage
  const home = dl(BASE + '/se/', path.join(RAW, 'home.html'));
  const html = fs.readFileSync(home, 'utf8');

  // 2) css files
  const cssUrls = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[A-Za-z0-9\.\-_]+\.css/g)].map(m => m[0]))];
  const cssDir = path.join(RAW, 'css');
  fs.mkdirSync(cssDir, { recursive: true });
  await mapLimit(cssUrls, 4, u => dl(BASE + u, path.join(cssDir, path.basename(u))));
  let cssAll = '';
  for (const f of fs.readdirSync(cssDir)) cssAll += fs.readFileSync(path.join(cssDir, f), 'utf8') + '\n';
  console.log('css bytes:', cssAll.length);

  // 3) fonts
  const fontUrls = [...new Set([...html.matchAll(/\/_next\/static\/media\/[A-Za-z0-9\.\-_]+\.woff2/g)].map(m => m[0]))];
  const fontDir = path.join(RAW, 'fonts');
  fs.mkdirSync(fontDir, { recursive: true });
  await mapLimit(fontUrls, 3, u => dl(BASE + u, path.join(fontDir, path.basename(u).replace(/\?.*$/, ''))));
  console.log('fonts:', fontUrls.length);

  // 4) homepage JSON-ish signals for rebuild
  const signals = {
    pinnedCategories: [...html.matchAll(/<img[^>]+alt="([^"]+)"[^>]*>/g)].length,
    navLinks: [...new Set([...html.matchAll(/href="(\/se\/(?:categories|products|about|legal|inspiration)[^"]*)"/g)].map(m => m[1]))],
    banners: [...new Set([...html.matchAll(/https:\/\/images\.mathem\.se\/prod\/campaigns\/[^"'&\\ ]+/g)].map(m => m[0]))].slice(0, 60),
  };
  writeJson(path.join(WORK, 'home-signals.json'), signals);
  console.log('nav links:', signals.navLinks.length, 'banners:', signals.banners.length);

  // 5) css design tokens: dump :root custom properties
  const tokens = {};
  for (const m of cssAll.matchAll(/--([a-zA-Z0-9\-_]+)\s*:\s*([^;{}]+);/g)) {
    if (!tokens[m[1]]) tokens[m[1]] = m[2].trim();
  }
  writeJson(path.join(WORK, 'css-tokens.json'), tokens);
  console.log('css custom properties:', Object.keys(tokens).length);

  // 6) color literals frequency
  const colors = {};
  for (const m of cssAll.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)/g)) colors[m[0]] = (colors[m[0]] || 0) + 1;
  const top = Object.entries(colors).sort((a, b) => b[1] - a[1]).slice(0, 60);
  writeJson(path.join(WORK, 'css-colors.json'), top);
  console.log('top colors:', top.slice(0, 12).map(x => x.join('*')).join(' '));
})().catch(e => { console.error(e); process.exit(1); });
