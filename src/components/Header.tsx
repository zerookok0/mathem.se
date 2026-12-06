import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IconCart, IconClose, IconHeart, IconMenu, IconSearch, IconUser, IconChevronDown, IconPlus, IconMinus, IconTrash, IconTruck, IconClock, IconGift,
} from './Icons';
import { useShop } from '../lib/shop';
import {
  departments, childrenOf, searchProducts, searchCategories, categoryUrl, formatSek, productUrl,
  useMeta, rawProducts, toSummary, indexReady, ProductSummary, warmSearchIndex, loadIndex,
} from '../lib/catalog';
import { useLockBodyScroll } from '../lib/hooks';

const TOP_NAV = [
  { label: 'Kategorier', to: '/categories/', cats: true },
  { label: 'Extrapriser', to: '/products/discounts/' },
  { label: 'Recept', to: '/recipes/' },
  { label: 'Köp presentkort', to: '/presentkort/' },
  { label: 'Jul', to: '/categories/1130-jul/' },
  { label: 'För företag', to: '/foretag/' },
];

export function Logo({ height = 30 }: { height?: number }) {
  return (
    <span style={{ color: 'var(--color-semantic-logo-default)', display: 'inline-flex' }}>
      <svg viewBox="0 0 1321 330" height={height} style={{ height, width: 'auto', fill: 'currentColor' }} aria-label="Mathem" role="img">
        <path d="M457.075 139.713c-3.012-7.362-6.755-13.572-11.255-18.617-5.243-5.887-11.651-10.325-19.236-13.312s-16.374-4.474-26.377-4.474c-13.708 0-25.855 3.26-36.415 9.804-10.573 6.532-18.754 15.568-24.555 27.095-5.8 11.54-8.713 24.48-8.713 38.833s2.826 27.219 8.466 38.597 13.634 20.291 23.959 26.736 22.261 9.68 35.808 9.68c15.32 0 27.988-3.433 37.99-10.287 9.135-6.26 15.903-15.048 20.328-26.352v31.793h55.888V109.358h-55.888zm-16.089 66.672c-5.243 2.9-11.328 4.35-18.27 4.35-6.941 0-12.543-1.413-17.786-4.239s-9.284-6.693-12.097-11.613c-2.826-4.921-4.239-10.61-4.239-17.056 0-6.445 1.413-12.134 4.239-17.055s6.854-8.751 12.097-11.49 11.329-4.115 18.27-4.115 12.977 1.326 18.146 3.991c5.156 2.665 9.147 6.458 11.973 11.366 2.826 4.921 4.239 10.523 4.239 16.82 0 6.296-1.45 12.184-4.35 17.179-2.901 5.008-6.979 8.949-12.222 11.862m354.008-95.7c-8.713-4.921-19.361-7.375-31.941-7.375-11.614 0-21.257 1.896-28.917 5.689s-13.672 8.713-18.022 14.762c-3.855 5.367-7.09 11.391-9.681 18.084V75h-55.652v174.209h55.652V182.19c0-7.412 1.166-13.746 3.508-18.989 2.33-5.243 5.801-9.147 10.399-11.738 4.599-2.578 10.201-3.867 16.82-3.867 6.123 0 11.255 1.252 15.37 3.756s7.213 6.296 9.321 11.378c2.094 5.082 3.148 11.329 3.148 18.754v67.75h56.136v-79.6c0-14.836-2.182-27.132-6.532-36.899-4.351-9.755-10.895-17.092-19.596-22.013zm166.747.967c-11.775-5.566-26.376-8.342-43.791-8.342s-33.106 3.111-46.096 9.321-22.906 14.836-29.76 25.892c-6.854 11.057-10.288 23.749-10.288 38.114 0 14.366 3.756 28.397 11.255 40.172s18.307 20.935 32.425 27.467 30.764 9.804 49.963 9.804c12.903 0 25.285-1.611 37.135-4.834s21.74-7.499 29.636-12.829v-40.171c-7.747 5.007-15.89 8.751-24.443 11.254-8.552 2.504-17.985 3.756-28.309 3.756q-17.421 0-29.636-4.351c-8.144-2.9-14.279-7.176-18.394-12.828a31.6 31.6 0 0 1-3.235-5.565h108.851v-15.965c0-14.353-2.95-26.698-8.825-37.023-5.888-10.325-14.725-18.27-26.5-23.835zm-60.003 34.482c5.156-2.417 11.453-3.632 18.877-3.632 6.78 0 12.544 1.054 17.303 3.148s8.354 5.169 10.771 9.197c1.5 2.517 2.541 5.33 3.111 8.466h-64.576a29 29 0 0 1 2.788-6.656c2.665-4.598 6.57-8.106 11.738-10.523zm358.332-14.998c-4.03-9.197-9.96-16.126-17.79-20.811-7.82-4.673-17.53-7.015-29.15-7.015-15.33 0-27.5 4.078-36.54 12.221-6.54 5.9-11.5 14.229-14.91 24.988-2.63-10.052-7.04-18.134-13.27-24.257-8.79-8.626-20.62-12.94-35.45-12.94-14.84 0-27.38 4.202-36.17 12.581-5.96 5.689-10.68 13.684-14.16 23.971v-30.503h-55.4v139.85h55.65v-67.985c0-6.78.97-12.668 2.9-17.663 1.94-4.995 4.73-8.912 8.34-11.738 3.64-2.826 7.95-4.239 12.94-4.239 7.27 0 12.71 2.504 16.34 7.499 3.63 5.008 5.44 11.936 5.44 20.811v73.315h55.66v-70.898c0-6.123.88-11.527 2.66-16.212 1.77-4.673 4.44-8.268 7.98-10.771 3.55-2.504 7.98-3.756 13.31-3.756 7.27 0 12.71 2.665 16.34 7.982s5.44 12.903 5.44 22.745v70.898h55.89v-83.715c0-13.708-2.02-25.161-6.05-34.358m-637.884 74.989c-4.599 0-8.069-1.327-10.412-3.992-2.206-2.503-3.359-5.974-3.483-10.411v-41.969h31.495v-40.395h-31.495V75h-55.888v34.358h-28.285v40.407h28.285v55.727c0 9.966 2.38 18.642 7.127 26.029 4.884 7.524 11.279 13.127 19.2 16.82 1.648.781 3.334 1.45 5.032 2.07 6.557 2.368 13.51 3.57 20.897 3.57 6.334 0 12.73-.855 19.2-2.578 3.173-.856 6.086-1.86 8.763-3.025 2.677-1.152 5.057-2.454 7.177-3.904v-48.6c-4.834 6.817-10.709 10.226-17.601 10.226zM225.181 75l-38.747 108.628L147.688 75H55v174.209h55.405V120.786l46.567 128.423h58.925l46.567-128.423v128.423h55.417V75z" />
      </svg>
    </span>
  );
}

/* 原站二级导航的真实图标（直接从 www.mathem.se 的 svg path 抓取，1:1） */
const NAV_ICONS: Record<string, string> = {
  Kategorier: 'M15.6 21q-2.25 0-3.825-1.575T10.2 15.6t1.575-3.825T15.6 10.2t3.825 1.575T21 15.6t-1.575 3.825T15.6 21m0-1.8q1.485 0 2.542-1.058Q19.2 17.086 19.2 15.6t-1.058-2.543Q17.086 12 15.6 12t-2.543 1.057T12 15.6t1.057 2.542Q14.115 19.2 15.6 19.2m-10.8 0q-.743 0-1.271-.529A1.73 1.73 0 0 1 3 17.4v-6.84q0-.18.034-.36.033-.18.101-.36l1.8-4.14H4.8a.87.87 0 0 1-.641-.259A.87.87 0 0 1 3.9 4.8v-.9a.87.87 0 0 1 .259-.641A.87.87 0 0 1 4.8 3h6.3a.87.87 0 0 1 .641.259A.87.87 0 0 1 12 3.9v.9a.87.87 0 0 1-.259.641.87.87 0 0 1-.641.259h-.135l1.485 3.42q-.427.225-.81.473a5 5 0 0 0-.72.562L9.03 5.7H6.87L4.8 10.56v6.84h3.825q.112.472.304.934.19.46.461.866zm10.8-9.9q-.945 0-1.598-.652a2.17 2.17 0 0 1-.652-1.598q0-.945.652-1.598A2.17 2.17 0 0 1 15.6 4.8z',
  Extrapriser: 'M8.65 20H6q-.824 0-1.412-.587A1.93 1.93 0 0 1 4 18v-2.65L2.075 13.4q-.275-.3-.425-.662T1.5 12t.15-.738.425-.662L4 8.65V6q0-.824.588-1.412A1.93 1.93 0 0 1 6 4h2.65l1.95-1.925q.3-.275.662-.425T12 1.5t.738.15.662.425L15.35 4H18q.824 0 1.413.588Q20 5.175 20 6v2.65l1.925 1.95q.275.3.425.662t.15.738-.15.738-.425.662L20 15.35V18q0 .824-.587 1.413A1.93 1.93 0 0 1 18 20h-2.65l-1.95 1.925q-.3.275-.662.425T12 22.5t-.738-.15a2.3 2.3 0 0 1-.662-.425zm.85-2 2.5 2.5 2.5-2.5H18v-3.5l2.5-2.5L18 9.5V6h-3.5L12 3.5 9.5 6H6v3.5L3.5 12 6 14.5V18z',
  Recept: 'M7.6 9.3V3.9q0-.383.25-.641A.82.82 0 0 1 8.466 3q.368 0 .617.259.25.258.25.641v5.4h.866V3.9q0-.383.25-.641A.82.82 0 0 1 11.066 3q.368 0 .617.259.25.258.25.641v5.4q0 1.26-.748 2.205-.747.945-1.853 1.26V20.1a.9.9 0 0 1-.249.641.82.82 0 0 1-.617.259.82.82 0 0 1-.618-.259.9.9 0 0 1-.249-.641v-7.335q-1.105-.315-1.852-1.26T5 9.3V3.9q0-.383.25-.641A.82.82 0 0 1 5.866 3q.368 0 .617.259.25.258.25.641v5.4zm8.667 4.5h-1.734a.82.82 0 0 1-.617-.259.9.9 0 0 1-.25-.641V7.5q0-1.575 1.117-3.037Q15.898 3 17.09 3a.81.81 0 0 1 .65.315q.26.315.26.743V20.1a.9.9 0 0 1-.25.641.82.82 0 0 1-.617.259.82.82 0 0 1-.617-.259.9.9 0 0 1-.25-.641z',
  'Köp presentkort': 'M4 17v2h16v-2zM4 6h2.2a1.4 1.4 0 0 1-.163-.475A3.5 3.5 0 0 1 6 5q0-1.25.875-2.125A2.9 2.9 0 0 1 9 2q.75 0 1.387.388.638.387 1.113.962L12 4l.5-.65q.45-.6 1.1-.975T15 2q1.25 0 2.125.875T18 5q0 .274-.038.525-.037.25-.162.475H20q.824 0 1.413.588Q22 7.175 22 8v11q0 .824-.587 1.413A1.93 1.93 0 0 1 20 21H4q-.824 0-1.412-.587A1.93 1.93 0 0 1 2 19V8q0-.824.587-1.412A1.93 1.93 0 0 1 4 6m0 8h16V8h-5.1l1.5 2.05q.25.35.2.737a.9.9 0 0 1-.4.638.97.97 0 0 1-.737.188.98.98 0 0 1-.638-.388L12 7.4l-2.825 3.825a.98.98 0 0 1-.638.388.97.97 0 0 1-.737-.188.95.95 0 0 1-.412-.638.97.97 0 0 1 .187-.737L9.05 8H4z',
  Jul: 'M12.575 21.4q-.6.6-1.425.6t-1.425-.6l-7.15-7.15A1.92 1.92 0 0 1 2 12.838q0-.838.575-1.413l8.8-8.825q.275-.276.65-.437a2 2 0 0 1 .8-.163h7.15q.825 0 1.412.587.588.588.588 1.413v7.15q0 .425-.163.8-.162.375-.437.65zm4.9-13.4q.625 0 1.063-.437.437-.438.437-1.063t-.437-1.062A1.45 1.45 0 0 0 17.475 5q-.625 0-1.062.438a1.45 1.45 0 0 0-.438 1.062q0 .624.438 1.063.436.437 1.062.437M11.15 20l8.825-8.85V4h-7.15L4 12.85z',
  'För företag': 'M4 21q-.824 0-1.412-.587A1.93 1.93 0 0 1 2 19V8q0-.824.587-1.412A1.93 1.93 0 0 1 4 6h4V4q0-.824.588-1.412A1.93 1.93 0 0 1 10 2h4q.825 0 1.412.587Q16 3.176 16 4v2h4q.824 0 1.413.588Q22 7.175 22 8v11q0 .824-.587 1.413A1.93 1.93 0 0 1 20 21zm0-2h16V8H4zm6-13h4V4h-4z',
};

function NavIcon({ d }: { d?: string }) {
  if (!d) return null;
  return (
    <span className="header__navicon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width={20} height={20} role="presentation"><path d={d} /></svg>
    </span>
  );
}

/* ---------------------------------------------------------------- 搜索框 */
function SearchBox({ compact }: { compact?: boolean }) {
  useMeta();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const ready = indexReady();

  const prods: ProductSummary[] = q.trim() && ready ? searchProducts(q, 8) : [];
  const cats = q.trim() && ready ? searchCategories(q, 4) : [];
  const recent = rawProducts().slice(6, 12).map(toSummary);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    setFocus(false);
    nav('/search/?q=' + encodeURIComponent(q.trim()));
  };

  return (
    <form className="searchbar" onSubmit={submit} role="search">
      <span className="searchbar__icon"><IconSearch size={18} /></span>
      <input
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); warmSearchIndex(); }}
        onFocus={() => { setFocus(true); setOpen(true); warmSearchIndex(); loadIndex(); }}
        onBlur={() => setTimeout(() => { setOpen(false); setFocus(false); }, 180)}
        placeholder="Sök"
        aria-label="Sök"
        enterKeyHint="search"
      />
      {open && (
        <div className="searchbar__suggest">
          {!q.trim() && (
            <>
              <div className="suggest__empty" style={{ fontWeight: 700 }}>Populärt just nu</div>
              {recent.map(p => (
                <Link key={p.id} to={productUrl(p)} className="suggest__item" onMouseDown={e => e.preventDefault()}>
                  {p.thumb ? <img className="suggest__img" src={p.thumb} alt="" loading="lazy" /> : <span className="suggest__img" />}
                  <span className="grow">
                    <span className="suggest__name">{p.name} {p.extra}</span>
                    <span className="suggest__meta">{p.brand} · {formatSek(p.price)}</span>
                  </span>
                </Link>
              ))}
            </>
          )}
          {q.trim() && cats.map(c => (
            <Link key={'c' + c.id} to={categoryUrl(c)} className="suggest__item" onMouseDown={e => e.preventDefault()}>
              <span className="suggest__img" style={{ display: 'grid', placeItems: 'center' }}>🗂</span>
              <span className="grow">
                <span className="suggest__name">{c.name}</span>
                <span className="suggest__meta">Kategori · {c.productCount} varor</span>
              </span>
            </Link>
          ))}
          {q.trim() && prods.map(p => (
            <Link key={p.id} to={productUrl(p)} className="suggest__item" onMouseDown={e => e.preventDefault()}>
              {p.thumb ? <img className="suggest__img" src={p.thumb} alt="" loading="lazy" /> : <span className="suggest__img" />}
              <span className="grow">
                <span className="suggest__name">{p.name} {p.extra}</span>
                <span className="suggest__meta">{p.brand} · {formatSek(p.price)}</span>
              </span>
              <span style={{ fontWeight: 700, fontSize: 14 }}>{formatSek(p.price)}</span>
            </Link>
          ))}
          {q.trim() && !prods.length && !cats.length && (
            <div className="suggest__empty">Inga träffar på “{q}”. Prova ett annat ord.</div>
          )}
          {q.trim() && (
            <button type="submit" className="btn btn--secondary btn--sm" style={{ margin: 6, width: 'calc(100% - 12px)' }}>
              Visa alla träffar för “{q}”
            </button>
          )}
        </div>
      )}
    </form>
  );
}

/* ---------------------------------------------------------------- Mega 菜单 */
function MegaMenu({ onClose }: { onClose: () => void }) {
  const deps = departments();
  const [active, setActive] = useState<number>(deps[0]?.id);
  const activeDept = deps.find(d => d.id === active) || deps[0];
  const kids = activeDept ? childrenOf(activeDept.id) : [];
  return (
    <div className="megamenu" onMouseLeave={onClose}>
      <div className="container">
        <div className="megamenu__inner">
          <div className="megamenu__depts">
            {deps.map(d => (
              <Link
                key={d.id}
                to={categoryUrl(d)}
                className={'megamenu__dept' + (d.id === active ? ' active' : '')}
                onMouseEnter={() => setActive(d.id)}
                onClick={onClose}
              >
                <span className="grow">{d.name}</span>
                <span style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{d.productCount}</span>
              </Link>
            ))}
          </div>
          <div className="megamenu__cols">
            {kids.map(k => (
              <div key={k.id}>
                <Link to={categoryUrl(k)} className="section__link" style={{ display: 'block', marginBottom: 8, fontWeight: 700, color: 'inherit' }} onClick={onClose}>
                  {k.name}
                </Link>
                <ul>
                  {childrenOf(k.id).slice(0, 8).map(g => (
                    <li key={g.id}>
                      <Link to={categoryUrl(g)} onClick={onClose} style={{ display: 'block', padding: '3px 0', fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>
                        {g.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!kids.length && (
              <div>
                <p style={{ color: 'var(--color-semantic-text-subdued)' }}>Utforska alla {activeDept?.productCount} varor i {activeDept?.name}.</p>
                {activeDept && <Link className="btn btn--secondary btn--sm" to={categoryUrl(activeDept)} onClick={onClose}>Visa kategorin</Link>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- 移动端分类抽屉 */
function CategoryDrawer({ onClose }: { onClose: () => void }) {
  const deps = departments();
  const [openId, setOpenId] = useState<number | null>(null);
  useLockBodyScroll(true);
  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer" role="dialog" aria-label="Kategorier">
        <div className="drawer__head">
          <strong>Kategorier</strong>
          <button className="btn btn--icon" onClick={onClose} aria-label="Stäng"><IconClose /></button>
        </div>
        <div className="drawer__body">
          <Link to="/products/" onClick={onClose} style={{ display: 'block', padding: '10px 0', fontWeight: 700 }}>Alla varor</Link>
          <Link to="/products/discounts/" onClick={onClose} style={{ display: 'block', padding: '10px 0', fontWeight: 700 }}>Extrapriser</Link>
          {deps.map(d => {
            const kids = childrenOf(d.id);
            const open = openId === d.id;
            return (
              <div key={d.id} style={{ borderTop: '1px solid var(--color-semantic-divider-subdued)' }}>
                <button
                  onClick={() => setOpenId(open ? null : d.id)}
                  style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, background: 'none', border: 0, padding: '12px 0', cursor: 'pointer', fontWeight: 700, textAlign: 'left' }}
                >
                  <span className="grow">{d.name}</span>
                  {!!kids.length && <IconChevronDown style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />}
                </button>
                {open && (
                  <ul style={{ paddingBottom: 8 }}>
                    <li><Link to={categoryUrl(d)} onClick={onClose} style={{ display: 'block', padding: '6px 0', fontSize: 14 }}>Visa allt i {d.name}</Link></li>
                    {kids.map(k => <li key={k.id}><Link to={categoryUrl(k)} onClick={onClose} style={{ display: 'block', padding: '6px 0 6px 12px', fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>{k.name}</Link></li>)}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- 购物车抽屉 */
export function CartDrawer({ onClose }: { onClose: () => void }) {
  const { cart, totals, setQty, removeItem } = useShop();
  useLockBodyScroll(true);
  const freeLimit = 60000; // 600 kr 免运费门槛
  const pct = Math.min(100, Math.round((totals.amount / freeLimit) * 100));
  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer drawer--right" role="dialog" aria-label="Varukorg">
        <div className="drawer__head">
          <strong>Varukorg ({totals.count})</strong>
          <button className="btn btn--icon" onClick={onClose} aria-label="Stäng"><IconClose /></button>
        </div>
        <div className="drawer__body">
          {!cart.items.length && <p style={{ color: 'var(--color-semantic-text-subdued)' }}>Din varukorg är tom.</p>}
          {!!cart.items.length && (
            <div style={{ marginBottom: 16 }}>
              <div className="row" style={{ justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span>{totals.amount >= freeLimit ? 'Gratis leverans!' : `Fri frakt från 600 kr`}</span>
                <span style={{ fontWeight: 700 }}>{formatSek(totals.amount)}</span>
              </div>
              <div className="progress"><div className="progress__bar" style={{ width: pct + '%' }} /></div>
              {totals.amount < freeLimit && (
                <div style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)', marginTop: 6 }}>
                  Handla för {formatSek(freeLimit - totals.amount)} mer för gratis leverans
                </div>
              )}
            </div>
          )}
          <ul style={{ display: 'grid', gap: 12 }}>
            {cart.items.map(it => (
              <li key={it.id} className="row gap-3" style={{ alignItems: 'flex-start' }}>
                <Link to={`/products/${it.id}-${it.slug}/`} onClick={onClose}>
                  {it.img ? <img src={it.img} alt="" width={56} height={56} style={{ objectFit: 'contain', background: '#fff', border: '1px solid var(--color-semantic-divider-subdued)', borderRadius: 8 }} /> : null}
                </Link>
                <div className="grow">
                  <Link to={`/products/${it.id}-${it.slug}/`} onClick={onClose} style={{ fontWeight: 700, fontSize: 14 }}>{it.name} {it.extra}</Link>
                  <div style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{it.brand}</div>
                  <div className="row gap-2" style={{ marginTop: 6 }}>
                    <span className="stepper">
                      <button onClick={() => setQty(it.id, it.qty - 1)} aria-label="Minska"><IconMinus size={14} /></button>
                      <span className="stepper__qty">{it.qty}</span>
                      <button onClick={() => setQty(it.id, it.qty + 1)} aria-label="Öka"><IconPlus size={14} /></button>
                    </span>
                    <button className="btn btn--icon" onClick={() => removeItem(it.id)} aria-label="Ta bort"><IconTrash size={16} /></button>
                  </div>
                </div>
                <div style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatSek(it.price * it.qty)}</div>
              </li>
            ))}
          </ul>
        </div>
        <div className="drawer__foot">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <span>Summa</span><strong style={{ fontSize: 20 }}>{formatSek(totals.amount)}</strong>
          </div>
          <div className="stack gap-2">
            <Link to="/checkout/" className="btn btn--primary btn--block btn--lg" onClick={onClose} style={{ opacity: cart.items.length ? 1 : .5, pointerEvents: cart.items.length ? 'auto' : 'none' }}>
              Till kassan
            </Link>
            <Link to="/cart/" className="btn btn--secondary btn--block" onClick={onClose}>Visa varukorg</Link>
          </div>
          <div className="row gap-4" style={{ marginTop: 12, fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>
            <span className="row gap-1"><IconTruck size={16} /> Gratis över 600 kr</span>
            <span className="row gap-1"><IconClock size={16} /> Leverans samma dag</span>
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- 头部 */
export function Header() {
  const { totals, setCartOpen, user, favorites } = useShop();
  const [megaOpen, setMegaOpen] = useState(false);
  const [catDrawer, setCatDrawer] = useState(false);

  return (
    <>
      <header className="header">
        <div className="container">
          <div className="header__bar">
            <button className="btn btn--icon show-mobile" onClick={() => setCatDrawer(true)} aria-label="Meny"><IconMenu /></button>
            <Link to="/" className="header__logo" aria-label="Mathem startsida"><Logo /></Link>
            <div className="grow hide-mobile" style={{ display: 'flex' }}>
              <SearchBox />
            </div>
            <nav className="header__actions">
              <Link className="header__action hide-mobile" to={user ? '/account/' : '/login/'}>
                <IconUser /><span>{user ? (user.name || 'Mitt konto') : 'Logga in'}</span>
              </Link>
              <Link className="header__action hide-mobile" to="/account/favorites/">
                <IconHeart /><span>Favoriter</span>
              </Link>
              <button className="header__action" onClick={() => setCartOpen(true)} style={{ position: 'relative' }}>
                <IconCart />
                <span>{formatSek(totals.amount)}</span>
                {totals.count > 0 && <span className="header__cart-count">{totals.count}</span>}
              </button>
              {/* 原站右上角是橙色的「Skapa konto」按钮（k-button--small k-button--primary） */}
              <Link className="btn btn--primary btn--sm header__signup hide-mobile" to="/register/">Skapa konto</Link>
            </nav>
          </div>
          <div className="show-mobile" style={{ paddingBottom: 10 }}><SearchBox /></div>
          <nav className="header__nav">
            <button
              className="header__navitem"
              onMouseEnter={() => setMegaOpen(true)}
              onClick={() => setMegaOpen(o => !o)}
            >
              <NavIcon d={NAV_ICONS['Kategorier']} />
              <span>Kategorier</span>
              <IconChevronDown size={16} />
            </button>
            {TOP_NAV.filter(n => !n.cats).map(n => (
              <Link key={n.to} to={n.to} className="header__navitem" onMouseEnter={() => setMegaOpen(false)}>
                {NAV_ICONS[n.label] && <NavIcon d={NAV_ICONS[n.label]} />}
                <span>{n.label}</span>
              </Link>
            ))}
            <span className="grow" />
            <Link to="/register/" style={{ color: 'var(--color-semantic-text-interactive)' }}>Ny kund? Gratis leverans i 3 månader</Link>
          </nav>
        </div>
        {megaOpen && <MegaMenu onClose={() => setMegaOpen(false)} />}
      </header>
      {catDrawer && <CategoryDrawer onClose={() => setCatDrawer(false)} />}
    </>
  );
}

/* ---------------------------------------------------------------- 底部标签栏（移动端） */
export function TabBar() {
  const { totals, setCartOpen, user } = useShop();
  const items = [
    { icon: <IconMenu size={22} />, label: 'Kategorier', to: '/categories/' },
    { icon: <IconSearch size={22} />, label: 'Sök', to: '/search/' },
    { icon: <IconHeart size={22} />, label: 'Favoriter', to: '/account/favorites/' },
    { icon: <IconUser size={22} />, label: 'Konto', to: user ? '/account/' : '/login/' },
  ];
  return (
    <nav className="tabbar" aria-label="Snabbnavigering">
      {items.map(i => <Link key={i.label} to={i.to} className="tabbar__item">{i.icon}<span>{i.label}</span></Link>)}
      <button className="tabbar__item" onClick={() => setCartOpen(true)}>
        <span style={{ position: 'relative' }}><IconCart size={22} />
          {totals.count > 0 && <span className="header__cart-count" style={{ transform: 'translate(10px,-26px)' }}>{totals.count}</span>}
        </span>
        <span>Varukorg</span>
      </button>
    </nav>
  );
}
