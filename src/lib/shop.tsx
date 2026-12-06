import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { formatSek, loadIndex, productOf as productById } from './catalog';

/* ==========================================================================
   购物车 / 收藏 / 用户 / 提示 —— 全局状态（localStorage 持久化）
   + 契约 §5.2：把购物车摘要同步进 bp_cart cookie，好让 GET /api/cart 返回**同一份**数据
     （connector 会无条件 fetchCartOnce() 并用响应覆盖 #bp-total 的 data-amount；
     若不桥接，服务端只能回空骨架，就会出现「文本 10,00 kr / data-amount 0」的三处不同源。）
   ========================================================================== */

const LS_CART = 'mathem.cart.v1';
const LS_FAV = 'mathem.favorites.v1';
const LS_USER = 'mathem.user.v1';
const LS_POPUP = 'mathem.popupSeen.v1';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
}

/* ---------- 购物车 → __BP_CART__ 同构摘要（给 cookie 用） ---------- */
function b64urlEncode(obj) {
  try {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (e) { return ''; }
}

export function cartSummaryForCookie(cart: { items: any[]; orderNumber?: string }) {
  const total = cart.items.reduce((n, it) => n + it.qty * it.price, 0);
  const base = {
    order_number: cart.orderNumber || '',
    currency: 'SEK',
    total,
    total_amount: total > 0 ? formatSek(total) : '',
    locale: 'sv-SE',
    items: cart.items.map(it => ({ name: `${it.name} ${it.extra || ''}`.trim(), qty: it.qty, price: it.price, id: it.id })),
  };
  // cookie 上限 ~4KB：太长就退回只带汇总（面板显示够用）
  if (b64urlEncode(base).length > 3600) return { ...base, items: [] };
  return base;
}

export function syncCartCookie(cart: { items: any[]; orderNumber?: string }) {
  try {
    const sum = cartSummaryForCookie(cart);
    const enc = b64urlEncode(sum);
    if (!enc) return;
    document.cookie = `bp_cart=${enc}; path=/; max-age=604800; SameSite=Lax`;
  } catch (e) {}
}

const ShopCtx = createContext(null);

export function ShopProvider({ children }) {
  const [cart, setCart] = useState(() => read(LS_CART, { items: [], orderNumber: '' }));
  const [favorites, setFavorites] = useState(() => read(LS_FAV, []));
  const [user, setUser] = useState(() => read(LS_USER, null));
  const [toast, setToast] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const toastTimer = useRef(null);

  useEffect(() => { write(LS_CART, cart); syncCartCookie(cart); }, [cart]);
  useEffect(() => { if (!cart.orderNumber) { setCart(c => ({ ...c, orderNumber: newOrderNumber() })); } }, []);
  useEffect(() => { write(LS_FAV, favorites); }, [favorites]);
  useEffect(() => { write(LS_USER, user); }, [user]);

  /* 兼容历史购物车：早前从列表页加购的商品 img 被存成了 null（slim() 读错字段），
     这里在索引到位后按 id 回填一次，用户无需重新加购即可看到图片。 */
  useEffect(() => {
    if (!cart.items.some((it: any) => !it.img)) return;
    let alive = true;
    loadIndex().then(() => {
      if (!alive) return;
      setCart((c: any) => {
        let changed = false;
        const items = c.items.map((it: any) => {
          if (it.img) return it;
          const p = productById(it.id);
          const img = p ? (p.thumb || p.img) : null;
          if (!img) return it;
          changed = true;
          return { ...it, img };
        });
        return changed ? { ...c, items } : c;
      });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.items.map((i: any) => i.id + ':' + (i.img || '-')).join(',')]);

  const showToast = useCallback((msg, ms = 2200) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);

  const addItem = useCallback((product, qty = 1) => {
    setCart(c => {
      const items = c.items.slice();
      const i = items.findIndex(it => it.id === product.id);
      if (i >= 0) items[i] = { ...items[i], qty: Math.min(99, items[i].qty + qty) };
      else items.push(slim(product, qty));
      return { ...c, items };
    });
    setCartOpen(true);
    showToast(`${product.name} · tillagd i varukorgen`);
  }, [showToast]);

  const setQty = useCallback((id, qty) => {
    setCart(c => {
      const items = c.items.map(it => (it.id === id ? { ...it, qty: Math.max(0, Math.min(99, qty)) } : it)).filter(it => it.qty > 0);
      return { ...c, items };
    });
  }, []);

  const removeItem = useCallback((id) => {
    setCart(c => ({ ...c, items: c.items.filter(it => it.id !== id) }));
  }, []);

  const clearCart = useCallback(() => {
    setCart(c => ({ ...c, items: [], orderNumber: newOrderNumber() }));
  }, []);

  const toggleFavorite = useCallback((id) => {
    setFavorites(f => (f.includes(id) ? f.filter(x => x !== id) : f.concat(id)));
  }, []);

  const login = useCallback((profile) => {
    setUser({ ...profile, loggedInAt: Date.now() });
  }, []);
  const logout = useCallback(() => setUser(null), []);

  const totals = useMemo(() => {
    const count = cart.items.reduce((n, it) => n + it.qty, 0);
    const amount = cart.items.reduce((n, it) => n + it.qty * it.price, 0); // öre
    return { count, amount };
  }, [cart.items]);

  const value = {
    cart, totals, favorites, user, toast, cartOpen,
    setCartOpen, addItem, setQty, removeItem, clearCart, toggleFavorite, login, logout, showToast, setCart,
  };
  return <ShopCtx.Provider value={value}>{children}</ShopCtx.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopCtx);
  if (!ctx) throw new Error('useShop must be used inside ShopProvider');
  return ctx;
}

export function newOrderNumber() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = Math.random().toString(16).slice(2, 6).toUpperCase();
  return `ORD-${ymd}-${rand}`;
}

export function slim(p, qty) {
  // 列表页给的是 ProductSummary（只有 img/thumb 字符串），详情页给的是 ProductFull（有 images[]）。
  // 这里此前只读 p.images ⇒ 从列表页加购的商品 img 存成 null，购物车里就没图（用户实测发现）。
  // 现在两条路径都覆盖：优先 img/thumb，其次 images[0].thumb/large。
  const fromImages = p.images && p.images[0] ? (p.images[0].thumb || p.images[0].large) : null;
  return {
    id: p.id, slug: p.slug, name: p.name, extra: p.extra, brand: p.brand,
    price: p.price, unitPrice: p.unitPrice, unitAbbr: p.unitAbbr,
    img: p.thumb || p.img || fromImages || null,
    qty, restricted: !!p.restricted,
  };
}

/* ---------- 金额工具（内部一律用整数 öre） ---------- */
export function formatSek(ore: number | null | undefined) {
  const n = (Number(ore) || 0) / 100;
  return n.toFixed(2).replace('.', ',') + ' kr';
}
export function formatUnitPrice(ore: number | null | undefined, abbr?: string | null) {
  if (ore == null) return '';
  return formatSek(ore) + (abbr ? ' /' + abbr : '');
}
export function oreToAmountString(ore) {
  return formatSek(ore);
}

export { LS_POPUP, read as lsRead, write as lsWrite };
