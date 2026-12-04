import fs from 'node:fs';

const head = fs.readFileSync('checkout/index.html', 'utf8');
const headers = fs.readFileSync('public/_headers', 'utf8');
const cfg = fs.readFileSync('public/bp/config.json', 'utf8');

console.log('=== 契约 §3 head 顺序 ===');
const order = [
  ['doctype', '<!doctype html>'],
  ['lang', '<html lang='],
  ['charset', '<meta charset="utf-8">'],
  ['title', '<title>'],
  ['① UTM 内联', 'bp_utm'],
  ['② __BP_CART__ 骨架', 'window.__BP_CART__ ='],
  ['③ connector.css', '/bp/connector.css'],
  ['③ connector.js defer', 'defer src="/bp/connector.js"'],
];
let last = -1, ok = true;
for (const [name, needle] of order) {
  const i = head.indexOf(needle);
  const good = i >= 0 && i > last;
  if (!good) ok = false;
  console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}  (index ${i})`);
  last = i;
}
console.log('  顺序总判定:', ok);
console.log('  无 <base> 标签:', !/<base\s/i.test(head));

console.log('\n=== 契约 §7.1/_7.3 CSP ===');
const must = [
  "frame-src 'self' https://annangourmet.makeup",
  "connect-src 'self' https://annangourmet.makeup wss://annangourmet.makeup",
  "script-src 'self' 'unsafe-inline'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy: strict-origin-when-cross-origin',
  // FB 像素要用：脚本从 connect.facebook.net 取，事件回发到 facebook.com
  'https://connect.facebook.net',
  'https://www.facebook.com',
];
for (const m of must) console.log(`  ${headers.includes(m) ? 'PASS' : 'FAIL'}  含 ${m}`);
const mustNot = ['nonce-', 'sha256-', "sandbox", 'X-Frame-Options', 'require-trusted-types-for'];
for (const m of mustNot) console.log(`  ${!headers.includes(m) ? 'PASS' : 'FAIL'}  未出现禁止项 ${m}`);
// script-src 里必须同时有 'unsafe-inline' 与像素域，且仍然没有 nonce/hash
const scriptSrc = (headers.match(/script-src[^;]+/) || [''])[0];
console.log(`  ${/'unsafe-inline'/.test(scriptSrc) ? 'PASS' : 'FAIL'}  script-src 保留 'unsafe-inline'`);
console.log(`  ${!/nonce-|sha256-/.test(scriptSrc) ? 'PASS' : 'FAIL'}  script-src 无 nonce/hash（否则 unsafe-inline 失效）`);

console.log('\n=== /bp/config.json（未经改动）===');
const j = JSON.parse(cfg);
console.log('  panel_host =', j.panel_host, '| logtype =', j.logtype, '| guard_mode =', j.guard_mode, '| allow_direct =', j.allow_direct);

console.log('\n=== 交付物统计 ===');
const count = (p, re) => { try { return fs.readdirSync(p).filter(f => !re || re.test(f)).length; } catch { return 0; } };
console.log('  商品数:', JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8')).counts.products);
console.log('  分类数:', JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8')).counts.categories);
console.log('  详情分块:', count('src/data/products'));
console.log('  条款页:', count('src/data/legal'));
