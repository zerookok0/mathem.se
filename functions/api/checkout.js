/**
 * POST /api/checkout —— 契约 §6.1
 * 🔴 永远 HTTP 200 + JSON，绝不 302/303；🔴 单号复用（返回的 order_number 必须等于请求里的）；
 * 🟡 幂等（同单号重复 POST 返回同一个 ok:true）；🔴 无验证码；🟡 卡片数据永远不经这里。
 */
const CORS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'X-BP-Checkout': 'ok',
};

const seen = new Map(); // order_number -> 首次响应（Pages Functions 实例内幂等；实例回收后自动清空，符合夹具语义）
const MAX_MEMO = 500;

function ok(orderNumber, extra = {}) {
  return new Response(JSON.stringify({ ok: true, order_number: orderNumber, ...extra }), { status: 200, headers: CORS });
}
function fail(errorCode, message) {
  return new Response(JSON.stringify({ ok: false, error_code: errorCode, message }), { status: 200, headers: CORS });
}

function readSummary(text) {
  if (!text) return null;
  // 接受两种形态：① 纯 JSON（隐藏字段 formdata）② URL 编码表单里的 formdata 字段
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return safeJson(trimmed);
  let fd = null;
  try { fd = new URLSearchParams(text); } catch (e) {}
  if (fd && fd.get('formdata')) return safeJson(fd.get('formdata'));
  if (fd) {
    const items = [];
    for (const [k, v] of fd.entries()) {
      const m = k.match(/^items\[(\d+)\]\[(\w+)\]$/);
      if (m) {
        items[Number(m[1])] = items[Number(m[1])] || {};
        items[Number(m[1])][m[2]] = v;
      }
    }
    if (fd.get('order_number') || items.length) {
      return {
        order_number: fd.get('order_number') || '',
        items: items.filter(Boolean),
        total: Number(fd.get('total') || 0),
        currency: fd.get('currency') || 'SEK',
      };
    }
  }
  return null;
}
function safeJson(s) { try { return JSON.parse(s); } catch (e) { return null; } }

export async function onRequestPost(context) {
  const { request } = context;
  const url = new URL(request.url);

  /* 契约 §6 🟡 防重放：不需要 CSRF token/nonce，服务端比对 Origin === 本站 origin 即可。
     同源请求的 Origin 一定等于 Request 的 origin；跨站重放才会不一致 → 直接判失败。 */
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) {
    return fail('origin_mismatch', 'Begäran kom från en annan webbplats. Ladda om kassan och försök igen.');
  }
  const bodyText = await request.text().catch(() => '');

  let summary = readSummary(bodyText);

  // 也允许 GET 形态的 query 兜底（严格来说契约要求 POST，这里只为本地自测方便）
  if (!summary) {
    const qs = url.searchParams.get('formdata');
    if (qs) summary = safeJson(qs);
  }

  const orderNumber = (summary && summary.order_number) || url.searchParams.get('order_number') || '';

  // 单号为空：无法按契约复用单号 → 明确报错（不生成新号）
  if (!orderNumber) {
    return fail('missing_order_number', 'Saknar ordernummer. Ladda om kassan och försök igen.');
  }

  // 幂等：同一单号重复提交返回同一个成功响应
  if (seen.has(orderNumber)) {
    return new Response(seen.get(orderNumber).body, { status: 200, headers: CORS });
  }

  const items = (summary && Array.isArray(summary.items)) ? summary.items : [];
  const amount = (summary && Number.isFinite(summary.total)) ? Math.round(summary.total)
    : items.reduce((n, i) => n + (Number(i.qty) || 1) * (Number(i.price) || 0), 0);

  const payload = {
    ok: true,
    order_number: orderNumber,
    amount,
    currency: (summary && summary.currency) || 'SEK',
    received_items: items.length,
    created_at: new Date().toISOString(),
  };
  const res = new Response(JSON.stringify(payload), { status: 200, headers: CORS });
  if (seen.size > MAX_MEMO) seen.clear();
  seen.set(orderNumber, { body: JSON.stringify(payload) });
  return res;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function onRequestGet() {
  return fail('method_not_allowed', 'Använd POST för att slutföra köpet.');
}
