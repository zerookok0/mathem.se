import React from 'react';
import { Link } from 'react-router-dom';
import { IconHeart, IconPlus, IconMinus, IconCheck } from './Icons';
import { formatSek, productUrl, ProductSummary, ProductFull, stockInfo } from '../lib/catalog';
import { useShop } from '../lib/shop';

/* 图片：数据里已经是 images.mathem.se 的**带签名永久 URL**（width 写死在签名里，
   所以不能改尺寸）。开发环境通过 vite 中间件 /img/ 转发（绕开 CDN 对直连的 403）；
   生产环境直接用 origin 绝对地址。 */
export function imgUrl(raw: string | null | undefined, _w?: number): string | null {
  if (!raw) return null;
  const u = String(raw).replace(/&amp;/g, '&');
  if (/^https?:\/\//.test(u)) {
    if (import.meta.env.DEV) return '/img/?u=' + encodeURIComponent(u);
    return u;
  }
  return u;
}

export function Price({ p, size = 'md' }: { p: ProductSummary; size?: 'sm' | 'md' | 'lg' }) {
  const now = p.price;
  const was = p.disc && p.disc.was != null && p.disc.was > now ? p.disc.was : null;
  const fs = size === 'lg' ? 28 : size === 'sm' ? 16 : 20;
  return (
    <div className="tile__price">
      <span className="tile__price-now" style={{ fontSize: fs }}>{formatSek(now)}</span>
      {was != null && was > now && <span className="tile__price-was">{formatSek(was)}</span>}
    </div>
  );
}

/* 原站角标 variant → 站点样式（对应设计令牌里的 pill-* 系列） */
const PILL_CLASS: Record<string, string> = {
  sale: 'pill--sale',
  promo: 'pill--promotion',
  promotion: 'pill--promotion',
  'promotion-1': 'pill--promotion',
  'promotion-2': 'pill--promotion-2',
  'promotion-3': 'pill--promotion-3',
  spotlight: 'pill--spotlight-strong',
  'spotlight-subdued': 'pill--spotlight',
  'critical-subdued': 'pill--soldout',
  critical: 'pill--sale',
  'success-subdued': 'pill--success',
  success: 'pill--success',
  neutral: 'pill--neutral',
  news: 'pill--news',
};

export function Pills({ p, max = 3 }: { p: ProductSummary; max?: number }) {
  const pills: { text: string; cls: string }[] = [];

  // ① 原站角标（保真：Prismatch / Extrapris / Noga utvald / Nyhet / 2 för 30 kr / Slut i lager …）
  for (const pl of (p.pillList || [])) {
    pills.push({ text: pl.label, cls: PILL_CLASS[pl.variant || ''] || 'pill--neutral' });
  }
  // ② 折扣百分比（原站角标里没有百分比文案时补一个，让打折一眼可见）
  if (p.disc && p.disc.percent && !pills.some(x => /-?\d+%/.test(x.text))) {
    pills.push({ text: `-${p.disc.percent}%`, cls: 'pill--sale' });
  }
  if (!p.avail && !pills.some(x => /slut/i.test(x.text))) pills.push({ text: 'Tillfälligt slut', cls: 'pill--soldout' });

  const uniq = pills.filter((x, i) => pills.findIndex(y => y.text === x.text) === i);
  return <>{uniq.slice(0, max).map((x, i) => <span key={i} className={'pill ' + x.cls}>{x.text}</span>)}</>;
}

export function ProductTile({ p, source = '', compact = false }: { p: ProductSummary; source?: string; compact?: boolean }) {
  const { addItem, cart, setQty, favorites, toggleFavorite, showToast } = useShop();
  const inCart = cart.items.find(i => i.id === p.id);
  const fav = favorites.includes(p.id);
  const sizes = 'tile__media';
  const stock = stockInfo(p);

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addItem(p, 1);
  };

  return (
    <article className="tile">
      <Link to={productUrl(p)} className={sizes} aria-label={`${p.name} ${p.extra || ''}`}>
        {p.thumb || p.img
          ? <img src={imgUrl(p.thumb || p.img, 400) || ''} alt={p.name} loading="lazy" decoding="async" />
          : <span style={{ color: 'var(--color-semantic-text-subdued)', fontSize: 12 }}>Ingen bild</span>}
        <span className="tile__pills"><Pills p={p} max={2} /></span>
        {/* 认证角标（原站同款：图片左下角 16×16，FSC / 北欧天鹅 / 年龄限制 / 原产地旗等） */}
        {!!((p as any).cls || []).length && (
          <span className="tile__classifier">
            {((p as any).cls as { name: string; icon: string }[]).slice(0, 3).map((c, i) => (
              <img key={i} src={c.icon} alt={c.name || ''} title={c.name || ''} loading="lazy" />
            ))}
          </span>
        )}
      </Link>
      <button
        className="tile__fav"
        aria-label={fav ? 'Ta bort favorit' : 'Spara som favorit'}
        onClick={(e) => { e.preventDefault(); toggleFavorite(p.id); showToast(fav ? 'Borttagen från favoriter' : 'Sparad i favoriter'); }}
      >
        <IconHeart size={18} filled={fav} />
      </button>
      <div className="tile__body">
        <Link to={productUrl(p)} className="tile__name">{p.name} {p.extra}</Link>
        {p.brand && (
          <span className="tile__meta">
            {p.brandId ? <Link to={`/brand/${p.brandId}-${p.brandSlug || ''}/`} style={{ color: 'var(--color-semantic-text-interactive)' }}>{p.brand}</Link> : p.brand}
          </span>
        )}
        <Price p={p} size={compact ? 'sm' : 'md'} />
        {p.unitPrice != null && <span className="tile__unit">Jämförpris {formatSek(p.unitPrice)}{p.unitAbbr ? ' /' + p.unitAbbr : ''}</span>}
        {!compact && (
          <span className={'badge-stock' + (stock.state === 'low' ? ' badge-stock--low' : '')} style={{ marginTop: 4 }}>
            <span className="dot" />{stock.label}
          </span>
        )}
        <div className="tile__cta">
          {inCart ? (
            <span className="stepper" style={{ width: '100%', justifyContent: 'space-between' }}>
              <button onClick={(e) => { e.preventDefault(); setQty(p.id, inCart.qty - 1); }} aria-label="Minska"><IconMinus size={16} /></button>
              <span className="stepper__qty">{inCart.qty}</span>
              <button onClick={(e) => { e.preventDefault(); setQty(p.id, inCart.qty + 1); }} aria-label="Öka"><IconPlus size={16} /></button>
            </span>
          ) : (
            <button className="btn-add" onClick={handleAdd} disabled={!p.avail}>
              <IconPlus size={18} /> {p.avail ? 'Lägg till' : 'Slut'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products, source = '' }: { products: ProductSummary[]; source?: string }) {
  return (
    <div className="grid-products">
      {products.map(p => <ProductTile key={p.id} p={p} source={source} />)}
    </div>
  );
}
