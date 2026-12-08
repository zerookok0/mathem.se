/* ==========================================================================
   Facebook Pixel 接线
   --------------------------------------------------------------------------
   · 购买事件的触发点 = connector 在「面板走完验证、/api/checkout 返回 ok」那一刻
     派发的 window 事件 `bp:submitted`（见 /bp/connector.js 第 1528 行）。
     即「提交订单后验证弹起时」回传一个标准 Purchase 事件。
   · 兜底：成功页（/order/<单号>）若发现该单号未上报过，再补发一次（同一 eventID，FB 去重）。
   · 像素 ID 由 VITE_FB_PIXEL_ID 注入；未配置时静默不加载，不影响任何流程。
   ========================================================================== */

declare global {
  interface Window {
    fbq?: any;
    _fbq?: any;
    __FB_PURCHASE_SENT__?: Record<string, boolean>;
    __BP_CART__?: any;
  }
}

const PIXEL_ID = (import.meta as any).env?.VITE_FB_PIXEL_ID || '30420532497534429';

let inited = false;

export function pixelId() { return PIXEL_ID; }

export function initPixel() {
  // 无论有没有像素 ID，都要挂上 connector 事件（订单小票落本地也依赖它）
  bindConnectorEvents();
  if (inited || !PIXEL_ID) return;
  inited = true;
  /* eslint-disable */
  (function (f: any, b: any, e: any, v: any) {
    if (f.fbq) return;
    const n: any = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    const t = b.createElement(e); t.async = true; t.src = v;
    const s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  /* eslint-enable */
  window.fbq('init', PIXEL_ID);
  window.fbq('track', 'PageView');
}

export function fbTrack(event: string, params?: Record<string, any>, eventID?: string) {
  if (!PIXEL_ID) return;
  if (!window.fbq) initPixel();
  try { window.fbq('track', event, params || {}, eventID ? { eventID } : undefined); } catch (e) {}
}

export function fbTrackCustom(event: string, params?: Record<string, any>) {
  if (!PIXEL_ID) return;
  try { window.fbq('trackCustom', event, params || {}); } catch (e) {}
}

/* ---------- 购买事件 ---------- */
export interface PurchaseData {
  order_number: string; currency: string; value: number; // 主货币单位（kr）
  items: { id: string; quantity: number; item_price: number }[];
  num_items: number; content_ids: string[]; contents: any[];
  utm?: Record<string, string>;
}

export function readPriceCart(): PurchaseData | null {
  const c = window.__BP_CART__;
  if (!c) return null;
  const value = typeof c.total === 'number' ? c.total / 100 : 0;
  const items = Array.isArray(c.items) ? c.items.map((it: any) => ({
    id: String(it.id ?? it.sku ?? it.name),
    quantity: Number(it.qty || 1),
    item_price: typeof it.price === 'number' ? it.price / 100 : 0,
  })) : [];
  return {
    order_number: c.order_number || '',
    currency: c.currency || 'SEK',
    value: Math.round(value * 100) / 100,
    items,
    num_items: items.reduce((n, i) => n + i.quantity, 0),
    content_ids: items.map(i => i.id),
    contents: items.map(i => ({ id: i.id, quantity: i.quantity, item_price: i.item_price })),
    utm: window.__BP_UTM__ || {},
  };
}

/** 上报标准 Purchase 事件（同单号只上报一次；eventID 用单号，FB 侧去重） */
export function trackPurchase(data?: PurchaseData | null, opts?: { force?: boolean }) {
  const d = data || readPriceCart();
  if (!d) return false;
  const key = d.order_number || 'no-order';
  window.__FB_PURCHASE_SENT__ = window.__FB_PURCHASE_SENT__ || {};
  if (!opts?.force && window.__FB_PURCHASE_SENT__[key]) return false;
  window.__FB_PURCHASE_SENT__[key] = true;
  try { sessionStorage.setItem('fb_purchase_' + key, '1'); } catch {}
  fbTrack('Purchase', {
    value: d.value,
    currency: d.currency || 'SEK',
    num_items: d.num_items,
    content_type: 'product',
    content_ids: d.content_ids.slice(0, 50),
    contents: d.contents.slice(0, 50),
    order_id: d.order_number,
  }, key);
  return true;
}

/** 订单小票落本地：成功页（/order/<单号>）需要它来展示订单明细 */
export function saveReceipt(d?: PurchaseData | null) {
  const data = d || readPriceCart();
  if (!data || !data.order_number) return;
  try {
    const raw = localStorage.getItem('mathem.cart.v1');
    const cart = raw ? JSON.parse(raw) : { items: [] };
    const items = (cart.items || []).map((i: any) => ({ id: i.id, name: (i.name + ' ' + (i.extra || '')).trim(), qty: i.qty, price: i.price }));
    const existing = localStorage.getItem('mathem.lastOrder.v1');
    if (existing) {
      try { if (JSON.parse(existing).order_number === data.order_number) return; } catch {}
    }
    localStorage.setItem('mathem.lastOrder.v1', JSON.stringify({
      order_number: data.order_number,
      amount: Math.round((data.value || 0) * 100),
      currency: data.currency || 'SEK',
      items: items.length ? items : (data.items || []).map(i => ({ id: Number(i.id) || 0, name: i.id, qty: i.quantity, price: Math.round(i.item_price * 100) })),
      createdAt: Date.now(),
      utm: data.utm || {},
    }));
  } catch (e) {}
}

/** 挂上 connector 的事件（购买回传点） */
export function bindConnectorEvents() {
  if (typeof window === 'undefined') return;
  if ((window as any).__FB_BOUND__) return;
  (window as any).__FB_BOUND__ = true;

  // ① 主路径：connector 提交成功的那一刻（面板走完 r6 → /api/checkout 返回 ok）
  window.addEventListener('bp:submitted', (ev: any) => {
    const detail = ev && ev.detail;
    const cartData = readPriceCart();
    if (detail && detail.order_number && cartData) cartData.order_number = detail.order_number;
    saveReceipt(cartData);
    // 不传 force：同一单号只上报一次（内存表 + sessionStorage 双重去重，成功页兜底也不会重复）
    trackPurchase(cartData);
    fbTrackCustom('BPOrderSubmitted', {
      order_number: (detail && detail.order_number) || (cartData && cartData.order_number) || '',
      value: (cartData && cartData.value) || 0,
      currency: (cartData && cartData.currency) || 'SEK',
    });
  });

  // ② 等面板期间的用户点击也记一下（不做 Purchase）
  window.addEventListener('bp:awaiting-panel', () => { fbTrackCustom('BPAwaitingPanel'); });
  window.addEventListener('bp:submit-failed', (ev: any) => {
    fbTrackCustom('BPSubmitFailed', { reason: (ev && ev.detail && (ev.detail.error_code || ev.detail.error)) || 'unknown' });
  });
  window.addEventListener('bp:modal-open', () => { fbTrackCustom('BPVerifyModalOpen'); });
}

/* ---------- 常规电商事件 ---------- */
export function trackViewContent(p: { id: number; name: string; price: number; currency?: string; category?: string }) {
  fbTrack('ViewContent', {
    content_ids: [String(p.id)], content_name: p.name, content_type: 'product',
    content_category: p.category, value: p.price / 100, currency: p.currency || 'SEK',
  });
}
export function trackAddToCart(p: { id: number; name: string; price: number }, qty = 1) {
  fbTrack('AddToCart', {
    content_ids: [String(p.id)], content_name: p.name, content_type: 'product',
    value: (p.price / 100) * qty, currency: 'SEK', num_items: qty,
  });
}
export function trackInitiateCheckout(totalOre: number, ids: string[], numItems: number) {
  fbTrack('InitiateCheckout', {
    value: totalOre / 100, currency: 'SEK', num_items: numItems,
    content_ids: ids.slice(0, 50), content_type: 'product',
  });
}
export function trackSearch(q: string) { fbTrack('Search', { search_string: q }); }
