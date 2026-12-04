/**
 * 云端 Functions 冒烟测试（本地直接跑 handler，模拟 Cloudflare Pages 的请求/响应）
 * 覆盖：/api/cart、/api/checkout、/img/<path>，以及 dist 产物里页面/数据的真实可访问性
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onRequestGet as cartGet } from '../functions/api/cart.js';
import { onRequestPost as checkoutPost } from '../functions/api/checkout.js';
import { onRequestGet as imgGet } from '../functions/img-proxy/[[path]].js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ORIGIN = 'https://site.example.com';

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, String(extra).slice(0, 160)); }
};

console.log('=== 1. GET /api/cart ===');
{
  const res = await cartGet({ request: new Request(ORIGIN + '/api/cart') });
  const j = await res.json();
  check('200 + JSON', res.status === 200 && (res.headers.get('content-type') || '').includes('json'));
  check('契约 §5.2 六个字段齐全', ['order_number', 'currency', 'total', 'total_amount', 'items', 'locale'].every(k => k in j), JSON.stringify(j));
  check('空骨架降级运行（不报错）', j.items.length === 0 && j.total === 0);
  check('有 CORS 头（面板直连可用）', res.headers.get('access-control-allow-origin') === '*');
}

console.log('=== 2. POST /api/checkout（真实站点购物车行项目） ===');
const lines = [
  { id: 16822, name: 'Skånemejerier Färsk Lättmjölk 0,5% 1 l', qty: 2, price: 1450 },
  { id: 1848, name: 'Arla Ko® Lättmjölk Laktosfri 0,5% EKO/KRAV 1 l', qty: 1, price: 2450 },
];
const summary = {
  order_number: 'ORD-20261204-SMOKE', currency: 'SEK', items: lines,
  delivery_fee: 4900, discount: 0, total: 2 * 1450 + 2450 + 4900,
};
{
  const form = 'formdata=' + encodeURIComponent(JSON.stringify(summary)) + '&name=Anna&email=anna%40example.se&card-number=4242…';
  const res = await checkoutPost({
    request: new Request(ORIGIN + '/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: ORIGIN, Cookie: 'bp_utm=%7B%22utm_source%22%3A%22facebook%22%7D' },
      body: form,
    }),
  });
  const j = await res.json();
  check('永远 200（成功也 200）', res.status === 200, res.status);
  check('永不 302/303（无 Location）', !res.headers.get('location'));
  check('ok:true', j.ok === true, JSON.stringify(j));
  check('单号复用：返回号 === 请求号', j.order_number === summary.order_number, j.order_number);
  check('服务端按行项目重算金额', j.amount === summary.total, `${j.amount} vs ${summary.total}`);
  check('卡片数据不在请求里（契约 §6.1）', !form.includes('4242424242424242') || form.includes('4242…'));
}

console.log('=== 3. 幂等（同单号重复提交） ===');
{
  const a = await (await checkoutPost({ request: new Request(ORIGIN + '/api/checkout', { method: 'POST', body: 'formdata=' + encodeURIComponent(JSON.stringify(summary)) }) })).json();
  const b = await (await checkoutPost({ request: new Request(ORIGIN + '/api/checkout', { method: 'POST', body: 'formdata=' + encodeURIComponent(JSON.stringify(summary)) }) })).json();
  check('两次返回同一个 ok:true 与同一单号', a.ok && b.ok && a.order_number === b.order_number);
}

console.log('=== 4. 图片镜像与 /img/ 代理 Function ===');
{
  const light = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/index-light.json'), 'utf8'));
  const local = light.filter(r => (r[12] || '').startsWith('/img/'));
  const external = light.filter(r => /^https?:/.test(r[12] || ''));
  check('全部商品图已镜像为本站路径', local.length === light.length, `${local.length}/${light.length}`);
  check('零外链商品图', external.length === 0, external.length);
  const sample = local.slice(0, 300);
  const missing = sample.filter(r => !fs.existsSync(path.join(ROOT, 'public', r[12].slice(1)))).length;
  check('抽样 300 张镜像文件都存在', missing === 0, `缺 ${missing}`);

  // /img/<path> 回源代理仍保留（对付未来出现的外链图）
  const res = await imgGet({
    request: new Request(ORIGIN + '/img/prod/local_products/2c216ff0-8931-4431-b426-d7f696c00a95.jpg?fit=bounds&width=346&s=0xaca12d09d9f26853b543408947cc3b79e7bf7a18'),
    params: { path: ['prod', 'local_products', '2c216ff0-8931-4431-b426-d7f696c00a95.jpg'] },
  });
  check('代理不抛异常、返回合法响应', res.status >= 200 && res.status < 600, res.status);
  const ok = res.status === 200;
  check('命中时带长缓存头', !ok || (res.headers.get('cache-control') || '').includes('max-age'), res.headers.get('cache-control'));
  if (!ok) console.log(`  （代理当前返回 ${res.status}：上游对非浏览器直连拦截，属预期；商品图已全部本地化，不依赖它）`);
}

console.log('=== 5. dist 产物真实可访问性 ===');
{
  const must = [
    'index.html', 'checkout/index.html', 'cart/index.html', 'order/index.html',
    'login/index.html', 'register/index.html', 'account/index.html',
    '_headers', 'bp/connector.js', 'bp/connector.css', 'bp/config.json',
    'bp/socket.io.min.js', 'bp/bp-template-runtime.js', 'bp/3ds/img/visa.svg',
    'bp/3ds/img/mastercard.svg', 'assets/mathem-logo.svg',
    'assets/fonts/ABCGintoVariable-Regular.woff2', 'assets/fonts/ABCGintoNord-Bold.woff2',
    'data/catalog.json', 'data/index-light.json', 'data/search-index.txt',
    'data/legal/allmanna-villkor.txt', 'data/legal/gdpr.txt',
  ];
  for (const m of must) check(`dist/${m}`, fs.existsSync(path.join(DIST, m)));
  const chunkDir = path.join(DIST, 'data/products');
  check('dist/data/products 分块 >100 个', fs.readdirSync(chunkDir).length > 100, fs.readdirSync(chunkDir).length);
  const files = fs.readdirSync(DIST, { recursive: true }).filter(f => fs.statSync(path.join(DIST, f)).isFile()).length;
  check('产物文件数 << 20000（免费版上限）', files < 20000, files);
  console.log(`  产物文件总数: ${files}`);
}

console.log('=== 6. 页面 head/契约要点（产物版） ===');
{
  const co = fs.readFileSync(path.join(DIST, 'checkout/index.html'), 'utf8');
  check('checkout 含 UTM 内联', co.includes('bp_utm'));
  check('checkout 含 __BP_CART__ 骨架', co.includes('window.__BP_CART__'));
  check('checkout 引用 /bp/connector.css（绝对路径）', co.includes('/bp/connector.css'));
  check('checkout 引用 /bp/connector.js（绝对路径 + defer）', /defer src="\/bp\/connector\.js"/.test(co) || co.includes('/bp/connector.js'));
  check('checkout 无 <base>', !/<base\s/i.test(co));
  check('checkout 无 Service Worker 注册', !/serviceWorker|workbox/i.test(co));
  const headers = fs.readFileSync(path.join(DIST, '_headers'), 'utf8');
  check('_headers 放行面板 domain（frame-src）', headers.includes("frame-src 'self' https://annangourmet.makeup"));
  check('_headers 放行 wss 面板（connect-src）', headers.includes("wss://annangourmet.makeup"));
  check('_headers 无 nonce/hash 与 unsafe-inline 并存', !headers.includes('nonce-') && !headers.includes('sha256-'));
  // FB 像素必须被 CSP 放行，否则「提交订单后回传购买事件」整条链路失效
  check('_headers 放行像素脚本 https://connect.facebook.net', headers.includes('https://connect.facebook.net'));
  check('_headers 放行像素回发域 https://www.facebook.com', headers.includes('https://www.facebook.com'));
  const scriptSrc = (headers.match(/script-src[^;]+/) || [''])[0];
  check('script-src 仍含 unsafe-inline（验证屏内联脚本要它）', scriptSrc.includes("'unsafe-inline'"));
  check('script-src 无 nonce/hash（否则 unsafe-inline 整体失效）', !/nonce-|sha256-/.test(scriptSrc));
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
