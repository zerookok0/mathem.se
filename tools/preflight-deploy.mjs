/**
 * 部署前体检：把 Cloudflare Pages 的硬性限制与本站的关键交付物逐条检查。
 *   node tools/preflight-deploy.mjs [distDir]
 * 有 FAIL 时退出码 1。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));

const LIMITS = {
  freeFiles: 20000,      // Pages 免费版单站文件数
  paidFiles: 100000,     // 付费版（PAGES_WRANGLER_MAJOR_VERSION=4）
  maxFileSize: 25 * 1024 * 1024, // 单文件 25 MiB
  headerRules: 100,
  redirects: 2100,
};

let pass = 0, fail = 0, warn = 0;
const check = (name, ok, detail = '', level = 'fail') => {
  if (ok) { pass++; console.log(`PASS  ${name}${detail ? '  ' + detail : ''}`); }
  else if (level === 'warn') { warn++; console.log(`WARN  ${name}  ${detail}`); }
  else { fail++; console.log(`FAIL  ${name}  ${detail}`); }
};

if (!fs.existsSync(DIST)) { console.error(`dist 不存在: ${DIST}（先跑 npm run build）`); process.exit(1); }

/* ---------- 1. 遍历产物 ---------- */
const all = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile()) all.push(p);
    else if (e.isSymbolicLink()) { try { if (fs.statSync(p).isFile()) all.push(p); } catch {} }
  }
};
walk(DIST);

let totalBytes = 0, biggest = { size: 0, file: '' }, overLimit = [];
for (const f of all) {
  const s = fs.statSync(f).size;
  totalBytes += s;
  if (s > biggest.size) biggest = { size: s, file: path.relative(DIST, f) };
  if (s > LIMITS.maxFileSize) overLimit.push(path.relative(DIST, f));
}

console.log(`产物: ${DIST}`);
console.log(`文件数 ${all.length} / 总体积 ${(totalBytes / 1048576).toFixed(1)} MB / 最大单文件 ${(biggest.size / 1024).toFixed(0)} KB (${biggest.file})\n`);

/* ---------- 2. 限制 ---------- */
check('文件数 < 20000（免费版上限）', all.length < LIMITS.freeFiles, `${all.length}（余 ${LIMITS.freeFiles - all.length}）`);
check('文件数余量 >= 500', all.length <= LIMITS.freeFiles - 500, `余 ${LIMITS.freeFiles - all.length}`, 'warn');
check('无单文件超过 25 MiB', overLimit.length === 0, overLimit.join(', '));
check('总量 < 2 GB', totalBytes < 2 * 1024 * 1024 * 1024, `${(totalBytes / 1073741824).toFixed(2)} GB`, 'warn');

/* ---------- 3. 不该出现的东西 ---------- */
const rel = all.map(f => path.relative(DIST, f));
check('dist 里没有 node_modules', !rel.some(r => r.startsWith('node_modules')), rel.filter(r => r.startsWith('node_modules')).slice(0, 3).join(', '));
check('dist 里没有 .git', !rel.some(r => r.startsWith('.git')), '');
check('dist 里没有 map/sourcemap', !rel.some(r => r.endsWith('.map')), '');
check('dist 里没有临时文件', !rel.some(r => /(^|[\\/])_cfg|~$|\.tmp$|\.bak$/.test(r)), rel.filter(r => /_cfg|\.tmp$|\.bak$/.test(r)).slice(0, 3).join(', '));

/* ---------- 4. 关键交付物 ---------- */
const must = [
  'index.html', 'checkout/index.html', 'cart/index.html', 'order/index.html',
  'login/index.html', 'register/index.html', 'account/index.html',
  '_headers', 'robots.txt',
  'bp/connector.js', 'bp/connector.css', 'bp/config.json', 'bp/socket.io.min.js',
  'bp/bp-template-runtime.js', 'bp/3ds/img/visa.svg', 'bp/3ds/img/mastercard.svg',
  'assets/mathem-logo.svg', 'assets/fonts/ABCGintoVariable-Regular.woff2',
  'data/catalog.json', 'data/index-light.json', 'data/search-index.txt',
  'data/recipes.json', 'data/editorial.json', 'data/legal/allmanna-villkor.txt',
];
for (const m of must) check(`存在 ${m}`, fs.existsSync(path.join(DIST, m)));

// 数据分块
const pChunks = fs.existsSync(path.join(DIST, 'data/products')) ? fs.readdirSync(path.join(DIST, 'data/products')).filter(f => /^\d+\.json$/.test(f)).length : 0;
const rChunks = fs.existsSync(path.join(DIST, 'data/recipes')) ? fs.readdirSync(path.join(DIST, 'data/recipes')).filter(f => /^\d+\.json$/.test(f)).length : 0;
check('商品详情分块存在', pChunks > 100, `${pChunks} 个`);
check('食谱明细分块存在', rChunks > 5, `${rChunks} 个`);
const imgCount = fs.existsSync(path.join(DIST, 'img')) ? fs.readdirSync(path.join(DIST, 'img')).length : 0;
check('镜像图片存在', imgCount > 10000, `${imgCount} 张`);

/* ---------- 5. 结账页契约要点（产物版） ---------- */
const co = fs.readFileSync(path.join(DIST, 'checkout/index.html'), 'utf8');
check('checkout 含 UTM 内联脚本', co.includes('bp_utm'));
check('checkout 含 __BP_CART__ 骨架', co.includes('window.__BP_CART__'));
check('checkout 用绝对路径引 /bp/connector.css', co.includes('/bp/connector.css'));
check('checkout 用绝对路径引 /bp/connector.js', co.includes('/bp/connector.js'));
check('checkout 无 <base> 标签', !/<base\s/i.test(co));
check('checkout 无 Service Worker', !/serviceWorker|workbox/i.test(co));

/* ---------- 6. _headers 规则 ---------- */
const hdr = fs.readFileSync(path.join(DIST, '_headers'), 'utf8');
const rules = hdr.split(/\n(?=\/|\*)/).filter(s => s.trim());
check('_headers 规则数 <= 100', rules.length <= LIMITS.headerRules, `${rules.length} 条`);
check('CSP 放行面板 frame-src', hdr.includes("frame-src 'self' https://annangourmet.makeup"));
check('CSP 放行面板 wss', hdr.includes('wss://annangourmet.makeup'));
check('CSP 放行像素脚本域', hdr.includes('https://connect.facebook.net'));
check('CSP 无 nonce/hash（保 unsafe-inline 生效）', !/nonce-|sha256-/.test(hdr));
check('未发 X-Frame-Options', !/X-Frame-Options/i.test(hdr));

/* ---------- 7. Functions ---------- */
for (const f of ['functions/api/cart.js', 'functions/api/checkout.js', 'functions/img-proxy/[[path]].js']) {
  check(`Functions ${f}`, fs.existsSync(path.join(ROOT, f)));
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败 / ${warn} 警告`);
process.exit(fail ? 1 : 0);
