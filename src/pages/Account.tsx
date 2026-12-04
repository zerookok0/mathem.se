import React, { useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useShop } from '../lib/shop';
import { formatSek } from '../lib/catalog';
import { catalog, byId, ProductSummary } from '../lib/catalog';
import { ProductGrid } from '../components/ProductTile';
import { readLastOrder } from './Order';
import { IconUser, IconHeart, IconBox, IconMapPin, IconGift, IconCheck } from '../components/Icons';
import { categoryUrl, categoryById, productUrl, productOf } from '../lib/catalog';

export function Account() {
  const params = useParams();
  const view = (params['*'] || '').replace(/\/$/, '') || 'overview';
  const { user, favorites, logout, cart, showToast } = useShop();
  const nav = useNavigate();
  catalog();

  const favProducts = useMemo(() => byId(favorites.map(Number), 60), [favorites.join(',')]);
  const order = useMemo(() => readLastOrder(), []);
  const { addItem } = useShop();

  /* Köp igen：把上一单的所有商品重新加进购物车 */
  const buyAgain = () => {
    const o = readLastOrder();
    if (!o || !o.items.length) { showToast('Ingen tidigare beställning hittades'); return; }
    let added = 0;
    for (const it of o.items) {
      const p = productOf(Number(it.id));
      if (p && p.avail) { addItem(p, it.qty || 1); added++; }
    }
    showToast(added ? `${added} varor tillagda – köp igen!` : 'Varorna är tyvärr slut just nu');
  };

  if (!user) {
    return (
      <div className="container" style={{ maxWidth: 520 }}>
        <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Mitt konto</span></nav>
        <h1>Mitt konto</h1>
        <p style={{ color: 'var(--color-semantic-text-subdued)' }}>Du är inte inloggad. Logga in eller skapa ett konto för att se dina beställningar och favoriter.</p>
        <div className="row gap-3" style={{ marginTop: 16 }}>
          <Link className="btn btn--primary" to="/login/">Logga in</Link>
          <Link className="btn btn--secondary" to="/register/">Skapa konto</Link>
        </div>
      </div>
    );
  }

  const tabs = [
    { k: 'overview', t: 'Översikt', i: <IconUser size={18} /> },
    { k: 'favorites', t: `Favoriter (${favorites.length})`, i: <IconHeart size={18} /> },
    { k: 'orders', t: 'Beställningar', i: <IconBox size={18} /> },
    { k: 'addresses', t: 'Adresser', i: <IconMapPin size={18} /> },
  ];

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Mitt konto</span></nav>
      <h1>Hej {user.name || user.email}!</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)' }}>Här hanterar du dina uppgifter, favoriter och beställningar.</p>

      <div className="chip-row" style={{ margin: '16px 0 24px' }}>
        {tabs.map(t => (
          <Link key={t.k} className={'chip' + (view === t.k ? ' on' : '')} to={'/account/' + t.k + '/'}>
            <span className="row gap-1">{t.i}{t.t}</span>
          </Link>
        ))}
        <button className="chip" onClick={() => { logout(); showToast('Utloggad'); nav('/'); }}>Logga ut</button>
      </div>

      {(view === 'overview' || view === '') && (
        <div className="cat-layout cat-layout--side">
          <aside className="cat-side card-box">
            <div className="card-box__head">Kontouppgifter</div>
            <div className="card-box__body stack gap-2" style={{ fontSize: 14 }}>
              <span><strong>Namn:</strong> {user.name || '—'}</span>
              <span><strong>E-post:</strong> {user.email}</span>
              {user.phone && <span><strong>Telefon:</strong> {user.phone}</span>}
              {user.addr && <span><strong>Adress:</strong> {user.addr}, {user.zip} {user.city}</span>}
              <span><strong>Inloggad:</strong> {new Date(user.loggedInAt || Date.now()).toLocaleDateString('sv-SE')}</span>
              <span className="badge-stock"><IconCheck size={16} /> Konto aktivt</span>
            </div>
          </aside>
          <div className="stack gap-4">
            <div className="card-box">
              <div className="card-box__head">Din status</div>
              <div className="card-box__body grid-reasons" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
                <div><div style={{ fontSize: 24, fontWeight: 700 }}>{cart.items.reduce((n, i) => n + i.qty, 0)}</div><div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Varor i varukorgen</div></div>
                <div><div style={{ fontSize: 24, fontWeight: 700 }}>{formatSek(cart.items.reduce((n, i) => n + i.qty * i.price, 0))}</div><div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Varukorgens värde</div></div>
                <div><div style={{ fontSize: 24, fontWeight: 700 }}>{favorites.length}</div><div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Favoriter</div></div>
                <div><div style={{ fontSize: 24, fontWeight: 700 }}>{order ? 1 : 0}</div><div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Beställningar</div></div>
              </div>
            </div>
            <div className="card-box">
              <div className="card-box__body stack gap-2">
                <span style={{ fontWeight: 700 }}>🎉 Gratis leverans i 3 månader</span>
                <span style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>Gäller så länge du handlar varannan vecka eller oftare.</span>
                <Link className="section__link" to="/products/">Börja handla</Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {view === 'favorites' && (
        <>
          {favProducts.length
            ? <ProductGrid products={favProducts} source="favorites" />
            : <div className="empty-state">Du har inga favoriter än. Tryck på hjärtat på en vara för att spara den.</div>}
        </>
      )}

      {view === 'orders' && (
        <div className="card-box">
          <div className="card-box__head">Beställningar</div>
          <div className="card-box__body">
            {order ? (
              <div className="stack gap-3" style={{ fontSize: 14 }}>
                <div className="stack gap-2">
                  <span><strong>{order.order_number}</strong> · {new Date(order.createdAt).toLocaleString('sv-SE')}</span>
                  <span className="badge-stock"><IconCheck size={16} /> Betald · leverans bokad</span>
                  <span>{order.items.length} orderrader · {formatSek(order.amount)}</span>
                  <Link className="section__link" to={`/order/${encodeURIComponent(order.order_number)}/`}>Visa orderbekräftelse</Link>
                </div>
                <ul style={{ display: 'grid', gap: 6, fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>
                  {order.items.slice(0, 8).map((it, i) => <li key={i}>{it.qty} × {it.name}</li>)}
                </ul>
                <button className="btn btn--primary" style={{ alignSelf: 'flex-start' }} onClick={buyAgain}>
                  Köp igen ({order.items.length} varor)
                </button>
              </div>
            ) : <p style={{ color: 'var(--color-semantic-text-subdued)', margin: 0 }}>Inga beställningar i den här webbläsaren än.</p>}
          </div>
        </div>
      )}

      {view === 'addresses' && (
        <div className="card-box">
          <div className="card-box__head">Leveransadresser</div>
          <div className="card-box__body stack gap-3" style={{ fontSize: 14 }}>
            {user.addr ? (
              <div className="row gap-3" style={{ justifyContent: 'space-between' }}>
                <span>{user.name}<br />{user.addr}<br />{user.zip} {user.city}<br />Sverige</span>
                <span className="pill pill--spotlight">Standard</span>
              </div>
            ) : <p style={{ margin: 0, color: 'var(--color-semantic-text-subdued)' }}>Ingen adress sparad. <Link className="section__link" to="/checkout/">Ange adress i kassan</Link></p>}
            <Link className="btn btn--secondary btn--sm" to="/checkout/" style={{ alignSelf: 'flex-start' }}>Lägg till adress</Link>
          </div>
        </div>
      )}
    </div>
  );
}
