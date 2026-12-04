import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { IconCheck, IconTruck, IconClock, IconChevronRight } from '../components/Icons';
import { useShop } from '../lib/shop';
import { formatSek, rawProducts, toSummary, productUrl, byId, ProductSummary } from '../lib/catalog';
import { imgUrl } from '../components/ProductTile';
import { trackPurchase, readPriceCart, fbTrack } from '../lib/pixel';

const LS_LAST = 'mathem.lastOrder.v1';

export interface LastOrder {
  order_number: string; amount: number; currency: string;
  items: { id: number; name: string; qty: number; price: number }[];
  createdAt: number;
  email?: string; name?: string; addr?: string; city?: string; zip?: string; country?: string; slot?: string;
}

export function saveLastOrder(o: LastOrder) {
  try { localStorage.setItem(LS_LAST, JSON.stringify(o)); } catch {}
}
export function readLastOrder(): LastOrder | null {
  try { const r = localStorage.getItem(LS_LAST); return r ? JSON.parse(r) : null; } catch { return null; }
}

export function OrderPage() {
  const params = useParams();
  const raw = (params['*'] || '').replace(/\/$/, '');
  const orderNumber = decodeURIComponent(raw);
  const { cart } = useShop();
  const [order, setOrder] = useState<LastOrder | null>(null);

  useEffect(() => {
    const last = readLastOrder();
    if (last && (!orderNumber || last.order_number === orderNumber)) setOrder(last);
    // 兜底：若本次会话尚未上报过该单号，用 sessionStorage 里的购买数据补报一次
    const sent = (() => { try { return sessionStorage.getItem('fb_purchase_' + orderNumber); } catch { return null; } })();
    if (!sent) {
      const data = readPriceCart();
      if (data && data.order_number === orderNumber) trackPurchase(data);
    }
    fbTrack('ViewOrderConfirmation', { order_id: orderNumber, value: (last && last.amount || 0) / 100, currency: 'SEK' });
  }, [orderNumber]);

  const items = order?.items || cart.items.map(i => ({ id: i.id, name: i.name + (i.extra ? ' ' + i.extra : ''), qty: i.qty, price: i.price }));
  const amount = order?.amount ?? items.reduce((n, i) => n + i.qty * i.price, 0);

  const suggestions = useMemo(() => {
    return rawProducts().slice(3, 11).map(toSummary);
  }, []);

  return (
    <div className="container">
      <div className="order-hero" style={{ marginTop: 24 }}>
        <div style={{ display: 'inline-flex', width: 56, height: 56, borderRadius: '50%', background: 'var(--color-semantic-surface-success-accent)', color: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
          <IconCheck size={30} />
        </div>
        <h1 style={{ marginBottom: 8 }}>Tack för din beställning!</h1>
        <p style={{ marginBottom: 4 }}>
          Ordernummer: <strong>{orderNumber || (order && order.order_number) || '—'}</strong>
        </p>
        <p style={{ color: 'var(--color-semantic-text-subdued)' }}>
          Vi har skickat en bekräftelse till din e-post. Du kan följa leveransen i appen.
        </p>
      </div>

      <div className="checkout-layout" style={{ marginTop: 24 }}>
        <div>
          <div className="card-box" style={{ marginBottom: 16 }}>
            <div className="card-box__head">Din order</div>
            <div className="card-box__body">
              <ul style={{ display: 'grid', gap: 12 }}>
                {items.map((it, i) => (
                  <li key={it.id + '-' + i} className="row gap-3" style={{ alignItems: 'center' }}>
                    <span className="grow" style={{ fontSize: 14 }}>
                      <Link to={`/products/${it.id}/`} style={{ fontWeight: 700 }}>{it.name}</Link>
                      <br /><span style={{ color: 'var(--color-semantic-text-subdued)' }}>{it.qty} × {formatSek(it.price)}</span>
                    </span>
                    <span style={{ fontWeight: 700 }}>{formatSek(it.qty * it.price)}</span>
                  </li>
                ))}
                {!items.length && <li style={{ color: 'var(--color-semantic-text-subdued)' }}>Inga orderrader sparade i den här webbläsaren.</li>}
              </ul>
              <div className="summary-total" style={{ marginTop: 16 }}><span>Totalt betalt</span><span>{formatSek(amount)}</span></div>
            </div>
          </div>

          <div className="card-box">
            <div className="card-box__head">Leverans</div>
            <div className="card-box__body stack gap-2" style={{ fontSize: 14 }}>
              <span className="row gap-2"><IconTruck size={18} /> Hemleverans samma dag</span>
              <span className="row gap-2"><IconClock size={18} /> {order?.slot || 'Idag 18:00–22:00'}</span>
              {order?.addr && <span>{order.name} · {order.addr}, {order.zip} {order.city} ({order.country})</span>}
              <span style={{ color: 'var(--color-semantic-text-subdued)' }}>Du får ett SMS när chauffören är på väg.</span>
            </div>
          </div>
        </div>

        <aside className="stack gap-4">
          <div className="card-box">
            <div className="card-box__head">Nästa steg</div>
            <div className="card-box__body stack gap-2">
              <Link className="btn btn--primary btn--block" to="/products/">Fortsätt handla</Link>
              <Link className="btn btn--secondary btn--block" to="/account/">Mitt konto</Link>
              <Link className="btn btn--tertiary btn--block" to="/info/kundtjanst/">Kontakta kundservice</Link>
            </div>
          </div>
          <div className="card-box">
            <div className="card-box__head">Erbjudanden till dig</div>
            <div className="card-box__body stack gap-2" style={{ fontSize: 13 }}>
              <span>🎉 Nya kunder: gratis leverans i 3 månader.</span>
              <Link className="section__link row gap-1" to="/products/discounts/">Se veckans extrapriser <IconChevronRight size={14} /></Link>
            </div>
          </div>
        </aside>
      </div>

      {!!suggestions.length && (
        <section className="section">
          <div className="section__head"><h2 className="section__title">Glömde du något?</h2><Link className="section__link" to="/products/">Visa alla</Link></div>
          <div className="grid-products">
            {suggestions.slice(0, 5).map(p => (
              <Link key={p.id} to={productUrl(p)} className="cat-tile">
                {p.thumb ? <img src={imgUrl(p.thumb, 200) || ''} alt={p.name} style={{ maxHeight: 110, objectFit: 'contain' }} /> : null}
                <span className="cat-tile__label">{p.name}</span>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{formatSek(p.price)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
