import React from 'react';
import { Link } from 'react-router-dom';
import { rawProducts, toSummary, productUrl, formatSek, useCatalog } from '../lib/catalog';
import { imgUrl } from '../components/ProductTile';

export function NotFound() {
  useCatalog();
  const popular = rawProducts().slice(0, 5).map(toSummary);
  return (
    <div className="container empty-state">
      <h1>404 – Sidan hittades inte</h1>
      <p>Det verkar som att du hittat en gång i butiken som inte finns. Oroa dig inte, vi hjälper dig tillbaka.</p>
      <div className="row gap-3" style={{ justifyContent: 'center', marginBottom: 24 }}>
        <Link className="btn btn--primary" to="/">Gå tillbaka till butiken</Link>
        <Link className="btn btn--secondary" to="/categories/">Alla kategorier</Link>
      </div>
      <div className="grid-products" style={{ textAlign: 'left' }}>
        {popular.map(p => (
          <Link key={p.id} to={productUrl(p)} className="cat-tile">
            {p.thumb ? <img src={imgUrl(p.thumb, 200) || ''} alt={p.name} style={{ maxHeight: 110, objectFit: 'contain' }} /> : null}
            <span className="cat-tile__label">{p.name}</span>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{formatSek(p.price)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
