// 契约 §6.1 单元验证：/api/checkout 与 /api/cart 的响应形态
import { onRequestPost, onRequestGet } from '../functions/api/checkout.js';
import { onRequestGet as cartGet } from '../functions/api/cart.js';

const base = 'https://site.example.com';
let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; console.log('  FAIL', name, extra); }
}

const formdata = JSON.stringify({
  order_number: 'ORD-20261204-TEST',
  currency: 'SEK',
  items: [{ id: 16822, name: 'Färsk Lättmjölk 0,5% 1 l', qty: 2, price: 1450 }],
  delivery_fee: 0,
  discount: 0,
  total: 2900,
});

// ① 成功 + 单号复用 + 200 JSON
{
  const req = new Request(base + '/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'formdata=' + encodeURIComponent(formdata) + '&name=Anna&email=a%40b.se',
  });
  const res = await onRequestPost({ request: req });
  const j = await res.json();
  check('POST /api/checkout -> 200', res.status === 200, res.status);
  check('响应是 JSON', (res.headers.get('content-type') || '').includes('application/json'));
  check('ok:true', j.ok === true, JSON.stringify(j));
  check('单号复用（等于请求里的号）', j.order_number === 'ORD-20261204-TEST', j.order_number);
  check('没有 Location 头（不 302/303）', !res.headers.get('location'));
  check('金额由服务端按行项目重算', j.amount === 2900, j.amount);
}

// ② 幂等
{
  const req = new Request(base + '/api/checkout', { method: 'POST', body: 'formdata=' + encodeURIComponent(formdata) });
  const res = await onRequestPost({ request: req });
  const j = await res.json();
  check('重复 POST 同一单号 -> 同一个 ok:true', res.status === 200 && j.ok === true && j.order_number === 'ORD-20261204-TEST');
}

// ③ 纯 JSON body（隐藏字段直传）
{
  const req = new Request(base + '/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: formdata });
  const res = await onRequestPost({ request: req });
  const j = await res.json();
  check('JSON body 形态也能落单', res.status === 200 && j.ok === true, JSON.stringify(j));
}

// ④ 缺单号 -> 明确失败，但仍 200 + JSON
{
  const req = new Request(base + '/api/checkout', { method: 'POST', body: 'x=1' });
  const res = await onRequestPost({ request: req });
  const j = await res.json();
  check('缺单号 -> 200 + ok:false', res.status === 200 && j.ok === false);
  check('带 error_code 与 message', !!j.error_code && !!j.message);
}

// ⑤ GET 不该落单
{
  const res = await onRequestGet();
  const j = await res.json();
  check('GET /api/checkout -> ok:false', res.status === 200 && j.ok === false);
}

// ⑥ /api/cart 结构（空骨架 + 回放）
{
  const res = await cartGet({ request: new Request(base + '/api/cart') });
  const j = await res.json();
  check('GET /api/cart -> 200 JSON', res.status === 200 && (res.headers.get('content-type') || '').includes('application/json'));
  check('空骨架字段齐全', ['order_number', 'currency', 'total', 'total_amount', 'items', 'locale'].every(k => k in j), JSON.stringify(j));
  const payload = { order_number: 'ORD-1', currency: 'SEK', total: 12990, total_amount: '129,90 kr', items: [{ name: 'x', qty: 1, price: 12990 }], locale: 'zh-CN' };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const res2 = await cartGet({ request: new Request(base + '/api/cart?cart=' + b64) });
  const j2 = await res2.json();
  check('回放模式与 __BP_CART__ 结构一致', j2.order_number === 'ORD-1' && j2.total === 12990 && j2.total_amount === '129,90 kr', JSON.stringify(j2));
}

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
