/**
 * GET /api/cart —— 契约 §5.2
 * 结构必须与 window.__BP_CART__ 完全一致。
 * 优先用 ?cart=<base64url(JSON)> 精确回放（前端购物车来自 localStorage）；
 * 否则返回一个结构合法的空购物车（契约 §5.1：骨架为空时 connector 降级运行）。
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

export async function onRequestGet(context) {
  const { request } = context;
  const url = new URL(request.url);
  const raw = url.searchParams.get('cart');
  const body = raw ? b64urlDecode(raw) : null;

  if (body && typeof body === 'object') {
    return new Response(JSON.stringify({
      order_number: body.order_number || '',
      currency: body.currency || 'SEK',
      total: Number.isFinite(body.total) ? Math.round(body.total) : 0,
      total_amount: body.total_amount || '',
      items: Array.isArray(body.items) ? body.items.map(i => ({ name: String(i.name || ''), qty: Number(i.qty) || 1, price: Math.round(Number(i.price) || 0), id: i.id })) : [],
      locale: body.locale || 'zh-CN',
    }), { status: 200, headers: CORS });
  }

  return new Response(JSON.stringify({
    order_number: '',
    currency: 'SEK',
    total: 0,
    total_amount: '',
    items: [],
    locale: 'zh-CN',
  }), { status: 200, headers: CORS });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
}
