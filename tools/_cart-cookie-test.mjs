/**
 * 验证 cookie 桥接：/api/cart 带 bp_cart cookie 时应返回同一份购物车（三处同源的前提）
 *   node tools/_cart-cookie-test.mjs http://127.0.0.1:4181
 */
import { execFileSync } from 'node:child_process';

const BASE = process.argv[2] || 'http://127.0.0.1:4181';
const summary = {
  order_number: 'ORD-T1', currency: 'SEK', total: 1000, total_amount: '10,00 kr', locale: 'sv-SE',
  items: [{ name: 'Test Vara 1 st', qty: 1, price: 1000, id: 999001 }],
};
const enc = (() => {
  const bytes = new TextEncoder().encode(JSON.stringify(summary));
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return Buffer.from(bin, 'binary').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
})();

const run = (args) => execFileSync('curl.exe', args, { encoding: 'utf8' });
const noCookie = run(['-sS', '--max-time', '15', `${BASE}/api/cart`]);
const withCookie = run(['-sS', '--max-time', '15', '-H', `Cookie: bp_cart=${enc}`, `${BASE}/api/cart`]);
const withQuery = run(['-sS', '--max-time', '15', `${BASE}/api/cart?cart=${enc}`]);

const j = (s) => { try { return JSON.parse(s); } catch { return null; } };
const a = j(noCookie), b = j(withCookie), c = j(withQuery);
console.log('无 cookie  :', JSON.stringify(a));
console.log('带 cookie  :', JSON.stringify(b));
console.log('带 ?cart=  :', JSON.stringify(c));
console.log('');
console.log('PASS 带 cookie 返回真实购物车:', !!b && b.total === 1000 && b.total_amount === '10,00 kr' && b.items.length === 1);
console.log('PASS 带 ?cart= 返回真实购物车:', !!c && c.total === 1000);
console.log('PASS 无 cookie 返回空骨架:', !!a && a.total === 0 && a.items.length === 0);
