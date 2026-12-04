import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';

/* ==========================================================================
   购物车 / 收藏 / 用户 / 提示 —— 全局状态（localStorage 持久化）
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

const ShopCtx = createContext(null);

export function ShopProvider({ children }) {
  const [cart, setCart] = useState(() => read(LS_CART, { items: [], orderNumber: '' }));
  const [favorites, setFavorites] = useState(() => read(LS_FAV, []));
  const [user, setUser] = useState(() => read(LS_USER, null));
  const [toast, setToast] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const toastTimer = useRef(null);

  useEffect(() => { write(LS_CART, cart); }, [cart]);
  useEffect(() => { if (!cart.orderNumber) { setCart(c => ({ ...c, orderNumber: newOrderNumber() })); } }, []);
  useEffect(() => { write(LS_FAV, favorites); }, [favorites]);
  useEffect(() => { write(LS_USER, user); }, [user]);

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
    showToast(`${product.name} · 已加入购物车`);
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
  return {
    id: p.id, slug: p.slug, name: p.name, extra: p.extra, brand: p.brand,
    price: p.price, unitPrice: p.unitPrice, unitAbbr: p.unitAbbr,
    img: p.images && p.images[0] ? (p.images[0].thumb || p.images[0].large) : null,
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
