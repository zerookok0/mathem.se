import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from '../lib/shop';
import { formatSek } from '../lib/catalog';
import { IconMinus, IconPlus, IconTrash, IconTruck, IconClock, IconTag, IconCheck } from '../components/Icons';
import { imgUrl } from '../components/ProductTile';
import { fbTrack } from '../lib/pixel';

export function CartPage() {
  const { cart, totals, setQty, removeItem, showToast } = useShop();
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState(false);
  const [showCoupon, setShowCoupon] = useState(false);

  useEffect(() => {
    fbTrack('ViewCart', { value: totals.amount / 100, currency: 'SEK', num_items: totals.count });
  }, []);

  const freeLimit = 60000;
  const pct = Math.min(100, Math.round((totals.amount / freeLimit) * 100));
  const discount = applied ? Math.round(totals.amount * 0.1) : 0;
  const deliveryFee = totals.amount >= freeLimit || totals.amount === 0 ? 0 : 4900;

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Varukorg</span></nav>
      <h1>Din varukorg</h1>

      {!cart.items.length ? (
        <div className="empty-state">
          <h3>Varukorgen är tom</h3>
          <p>Lägg till varor och få dem hemlevererade samma dag.</p>
          <Link className="btn btn--primary" to="/products/">Handla nu</Link>
        </div>
      ) : (
        <div className="checkout-layout">
          <div>
            <div className="card-box" style={{ marginBottom: 16 }}>
              <div className="card-box__head">Varor ({totals.count})</div>
              <div className="card-box__body">
                <ul style={{ display: 'grid', gap: 16 }}>
                  {cart.items.map(it => (
                    <li key={it.id} className="row gap-3" style={{ alignItems: 'flex-start', borderBottom: '1px solid var(--color-semantic-divider-subdued)', paddingBottom: 16 }}>
                      <Link to={`/products/${it.id}-${it.slug}/`} aria-label={`${it.name} ${it.extra || ''}`} className="thumb-box thumb-box--md">
                        {it.img ? <img src={imgUrl(it.img, 200) || ''} alt="" loading="lazy" /> : null}
                      </Link>
                      <div className="grow">
                        <Link to={`/products/${it.id}-${it.slug}/`} style={{ fontWeight: 700 }}>{it.name} {it.extra}</Link>
                        <div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>{it.brand}{it.unitAbbr ? ` · ${it.unitAbbr}` : ''}</div>
                        <div className="row gap-3" style={{ marginTop: 8 }}>
                          <span className="stepper">
                            <button onClick={() => setQty(it.id, it.qty - 1)} aria-label="Minska"><IconMinus /></button>
                            <span className="stepper__qty" style={{ minWidth: 34 }}>{it.qty}</span>
                            <button onClick={() => setQty(it.id, it.qty + 1)} aria-label="Öka"><IconPlus /></button>
                          </span>
                          <button className="btn btn--tertiary btn--sm" onClick={() => removeItem(it.id)}><IconTrash size={16} /> Ta bort</button>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 700 }}>{formatSek(it.price * it.qty)}</div>
                        <div style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{formatSek(it.price)} / st</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="card-box">
              <div className="card-box__body row gap-2" style={{ flexWrap: 'wrap' }}>
                {/* 文案对齐原站购物车（其文案表：按钮 "Jag har en rabattkod"、表单 "Ange rabattkod"）。
                    原先这里写着 "Rabattkod (prova MATHEM10)" —— 那是我自造的演示码提示，已移除。 */}
                <button
                  className="btn btn--secondary"
                  aria-expanded={showCoupon}
                  onClick={() => setShowCoupon(o => !o)}
                >Jag har en rabattkod</button>
                {showCoupon && (
                  <>
                    <input
                      value={coupon}
                      onChange={e => setCoupon(e.target.value)}
                      placeholder="Ange rabattkod"
                      aria-label="Ange rabattkod"
                      style={{ flex: '1 1 200px', padding: '10px 14px', border: '1px solid var(--color-semantic-border-default)', borderRadius: 99 }}
                    />
                    <button
                      className="btn btn--primary"
                      onClick={() => {
                        const code = coupon.trim().toUpperCase();
                        // 本地夹具没有券码后端：认得 MATHEM10，其余给中性提示（不再对外宣传任何演示码）
                        if (code === 'MATHEM10') { setApplied(true); showToast('Rabattkod tillämpad: -10%'); }
                        else showToast('Rabattkoden kunde inte användas');
                      }}
                    >Använd</button>
                    {applied && <span className="badge-stock"><IconCheck size={16} /> -10% rabatt</span>}
                  </>
                )}
              </div>
            </div>
          </div>

          <aside className="stack gap-4">
            <div className="card-box">
              <div className="card-box__head">Sammanfattning</div>
              <div className="card-box__body">
                <div className="summary-line"><span>Summa varor</span><span>{formatSek(totals.amount)}</span></div>
                {discount > 0 && <div className="summary-line" style={{ color: 'var(--color-semantic-text-sale)' }}><span>Rabatt</span><span>-{formatSek(discount)}</span></div>}
                <div className="summary-line"><span>Leverans</span><span>{deliveryFee === 0 ? 'Gratis' : formatSek(deliveryFee)}</span></div>
                <div className="summary-line"><span>Leveranssätt</span><span>Hemleverans samma dag</span></div>
                <div className="summary-total"><span>Totalt</span><span>{formatSek(Math.max(0, totals.amount - discount + deliveryFee))}</span></div>
                <Link className="btn btn--primary btn--block btn--lg" style={{ marginTop: 16 }} to="/checkout/">Till kassan</Link>
                <Link className="btn btn--tertiary btn--block" to="/products/" style={{ marginTop: 6 }}>Fortsätt handla</Link>
                <div className="progress" style={{ marginTop: 16 }}><div className="progress__bar" style={{ width: pct + '%' }} /></div>
                <div style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)', marginTop: 6 }}>
                  {totals.amount >= freeLimit ? 'Gratis leverans uppnådd 🎉' : `Handla för ${formatSek(freeLimit - totals.amount)} mer för gratis leverans`}
                </div>
              </div>
            </div>
            <div className="card-box">
              <div className="card-box__body stack gap-2" style={{ fontSize: 13 }}>
                <span className="row gap-2"><IconTruck size={18} /> Gratis leverans över 600 kr</span>
                <span className="row gap-2"><IconClock size={18} /> Beställ före kl 12 – leverans samma kväll</span>
                <span className="row gap-2"><IconTag size={18} /> Prismatch med garant</span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
