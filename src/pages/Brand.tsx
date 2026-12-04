import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProductGrid } from '../components/ProductTile';
import { brandBySlug, productsOfBrand, useCatalog, catalog, formatSek } from '../lib/catalog';

export function BrandPage() {
  const params = useParams();
  const raw = (params['*'] || '').replace(/\/$/, '');
  useCatalog();
  const brand = brandBySlug(raw);
  const [sort, setSort] = useState<'popular' | 'price-asc' | 'price-desc' | 'name'>('popular');

  const all = useMemo(() => (brand ? productsOfBrand(brand.id) : []), [brand && brand.id]);

  const list = useMemo(() => {
    const l = all.slice();
    if (sort === 'price-asc') l.sort((a, b) => eff(a) - eff(b));
    if (sort === 'price-desc') l.sort((a, b) => eff(b) - eff(a));
    if (sort === 'name') l.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    return l;
  }, [all, sort]);

  if (!brand) {
    return (
      <div className="container">
        <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><Link to="/products/">Alla varor</Link></nav>
        <div className="skeleton" style={{ width: 220, height: 32, marginBottom: 12 }} />
        <div className="grid-products">{Array.from({ length: 20 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 268 }} />)}</div>
      </div>
    );
  }

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><Link to="/products/">Alla varor</Link><span>/</span><span>{brand.name}</span></nav>
      <h1>{brand.name}</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)' }}>{brand.productCount} varor från {brand.name} · hemleverans samma dag</p>

      <div className="row gap-3" style={{ margin: '12px 0', flexWrap: 'wrap' }}>
        <label htmlFor="bsort" style={{ fontSize: 13 }}>Sortera:</label>
        <select id="bsort" value={sort} onChange={e => setSort(e.target.value as any)}
          style={{ border: '1px solid var(--color-semantic-border-default)', borderRadius: 99, padding: '6px 12px', background: '#fff' }}>
          <option value="popular">Populärast</option>
          <option value="price-asc">Lägsta pris</option>
          <option value="price-desc">Högsta pris</option>
          <option value="name">Namn A–Ö</option>
        </select>
      </div>

      {list.length ? <ProductGrid products={list.slice(0, 120)} source={'brand-' + brand.slug} /> : <div className="empty-state">Inga varor i lager just nu.</div>}
    </div>
  );
}

function eff(p: any) { return p.price; }
