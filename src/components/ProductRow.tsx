/**
 * 原站首页/列表用的「横向行卡片」：
 * 406×110 卡片、图 89px 在左（图上角标 + 认证图标 12px）、右侧名称/副标题/价格/加购按钮 32px。
 * 数值取自原站真实计算样式（2026-12-05 实测）。
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { ProductSummary, productUrl, formatSek } from '../lib/catalog';
import { useShop } from '../lib/shop';
import { IconPlus, IconCheck, IconMinus } from './Icons';

/** 原站认证/保鲜图标：本地 /img/<hash>.webp（零外链）。没有图标时按 classifer 名称映射到通用图标。 */
const CLS_ICON_KEY: Record<string, string> = {
  färskvarugaranti: 'expiry',
  svenskt: 'se',
  kött: 'meat',
  ekologisk: 'eko',
};

export function ProductRowCard({ p, showPercent = false }: { p: ProductSummary; showPercent?: boolean }) {
  const { addItem, cart, setQty, showToast } = useShop();
  const line = cart.items.find(i => i.id === p.id);
  const qty = line ? line.qty : 0;
  const disc = p.disc && p.disc.was != null;
  const pill = (p.pillList || []).find(x => /extrapris|klipp|pris/i.test(x.label)) || (p.pillList || [])[0] || null;
  const pct = disc && p.disc ? Math.round(((p.disc.was! - p.disc.price) / p.disc.was!) * 100) : 0;

  return (
    <div className="kcard">
      <article className="prow">
        <div className="prow__media">
          {pill && <span className="prow__pill">{disc ? 'Extrapris' : pill.label}</span>}
          {/* 折扣券专区需要一眼看出折扣幅度：用原站角标同一套样式与配色（sale 红）再补一枚 -N% */}
          {showPercent && pct > 0 && <span className="prow__pill prow__pill--pct" style={{ left: 8, top: 32 }}>-{pct}%</span>}
          {p.thumb || p.img
            ? <img src={(p.thumb || p.img) as string} alt={p.name} width={89} height={89} loading="lazy" />
            : <span className="prow__ph" aria-hidden="true" />}
          <div className="prow__classifiers">
            {((p as any).cls || []).slice(0, 3).map((c: any, i: number) => (
              <img key={i} className="prow__cls" src={c.icon} alt={c.name || ''} title={c.name || ''} width={12} height={12} loading="lazy" />
            ))}
          </div>
        </div>

        <div className="prow__body">
          <Link className="prow__name" to={productUrl(p)}>
            <span>{p.name}</span>
          </Link>
          {p.extra && <span className="prow__sub">{p.extra}{p.brand ? `, ${p.brand}` : ''}</span>}

          <div className="prow__foot">
            <div className="prow__price">
              <span className={`prow__now${disc ? ' is-sale' : ''}`}>{formatSek(p.price)}</span>
              {disc && <span className="prow__was">{formatSek(p.disc!.was!)}</span>}
              {p.unitPrice != null && p.unitAbbr && (
                <span className="prow__unit">{formatSek(p.unitPrice)}/{p.unitAbbr}</span>
              )}
            </div>

            {/* 库存限制已移除：始终可加购，不再因库存禁用 */}
            {qty > 0 ? (
              <div className="prow__stepper">
                <button aria-label={`Minska ${p.name}`} onClick={() => setQty(p.id, qty - 1)}><IconMinus size={14} /></button>
                <span aria-live="polite">{qty}</span>
                <button aria-label={`Öka ${p.name}`} onClick={() => setQty(p.id, qty + 1)}><IconPlus size={14} /></button>
              </div>
            ) : (
              <button className="prow__add" aria-label={`Lägg till ${p.name}`}
                onClick={() => { addItem(p, 1); showToast(`${p.name} tillagd`); }}>
                <IconPlus size={16} />
              </button>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}

/** 商品行网格：xl 3 列 / lg 2 列 / 移动 1 列（与原站 k-grid-span-4 / 6 一致） */
export function ProductRowGrid({ products, columns = 3, showPercent = false }: { products: ProductSummary[]; columns?: number; showPercent?: boolean }) {
  return (
    <div className={'prow-grid' + (columns === 2 ? ' prow-grid--2' : '')}>
      {products.map(p => <ProductRowCard key={p.id} p={p} showPercent={showPercent} />)}
    </div>
  );
}
