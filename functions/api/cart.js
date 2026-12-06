/**
 * GET /api/cart —— 契约 §5.2
 * 结构必须与 window.__BP_CART__ 完全一致。
 * 取数顺序（保证与站点同一份数据）：
 *   ① cookie `bp_cart`（站点每次购物车变化都会写，base64url JSON）← 默认路径
 *   ② ?cart=<base64url(JSON)>（显式回放）
 *   ③ 结构合法的空购物车（契约 §5.1：骨架为空时 connector 降级运行）
 *
 * ⚠️ 一定要返回真实购物车：connector 会无条件 fetchCartOnce() 并用响应里的 total
 *    覆盖 #bp-total 的 data-amount；服务端若回空骨架，就会出现「文本 10,00 kr /
 *    data-amount 0」的三处不同源（本地实测过）。
 */
const CORS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
};

function b64urlDecode(s) {
  try {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder('utf-8').decode(bytes));
  } catch (e) {
    return null;
  }
}

function cookieOf(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function shape(body) {
  return {
    order_number: body.order_number || '',
    currency: body.currency || 'SEK',
    total: Number.isFinite(body.total) ? Math.round(body.total) : 0,
    total_amount: body.total_amount || '',
    items: Array.isArray(body.items) ? body.items.map(i => ({ name: String(i.name || ''), qty: Number(i.qty) || 1, price: Math.round(Number(i.price) || 0), id: i.id })) : [],
    locale: body.locale || 'sv-SE',
  };
}

export async function onRequestGet(context) {
  const { request } = context;
  const url = new URL(request.url);

  const fromCookie = b64urlDecode(cookieOf(request, 'bp_cart'));
  const body = (fromCookie && typeof fromCookie === 'object')
    ? fromCookie
    : (() => { const raw = url.searchParams.get('cart'); return raw ? b64urlDecode(raw) : null; })();

  if (body && typeof body === 'object') {
    return new Response(JSON.stringify(shape(body)), { status: 200, headers: CORS });
  }

  return new Response(JSON.stringify({
    order_number: '',
    currency: 'SEK',
    total: 0,
    total_amount: '',
    items: [],
    locale: 'sv-SE',
  }), { status: 200, headers: CORS });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
}
