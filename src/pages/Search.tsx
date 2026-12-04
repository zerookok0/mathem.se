import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductGrid } from '../components/ProductTile';
import { categoryUrl, searchCategories, searchProducts, useCatalog, indexReady, formatSek, ProductSummary } from '../lib/catalog';
import { trackSearch } from '../lib/pixel';

declare global { interface Window { __MATHEM_SEARCH__: any } }

type Sort = 'relevance' | 'price-asc' | 'price-desc' | 'name' | 'discount';
const PER = 40;

function eff(p: ProductSummary) { return p.price; }
function pctOf(p: ProductSummary) {
  if (!p.disc) return 0;
  if (p.disc.percent) return p.disc.percent;
  if (p.disc.was != null && p.disc.was > p.price) return Math.round(((p.disc.was - p.price) / p.disc.was) * 100);
  return 0;
}

export function SearchPage() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  useCatalog();
  const [local, setLocal] = useState(q);
  const ready = indexReady();
  if (typeof window !== 'undefined') (window as any).__MATHEM_SEARCH__ = { q, ready, searchProducts, searchCategories };

  const [sort, setSort] = useState<Sort>('relevance');
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [brandFilter, setBrandFilter] = useState('');
  const [catFilter, setCatFilter] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(true);

  useEffect(() => {
    setLocal(q);
    setPage(1);
    setCatFilter(null);
    if (q) trackSearch(q);
  }, [q]);

  const rawHits = useMemo(() => (q && ready ? searchProducts(q, 3000) : []), [q, ready]);
  const cats = useMemo(() => (q && ready ? searchCategories(q, 8) : []), [q, ready]);

  // 结果里出现过的分类（用于筛选面板）
  const hitCats = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of rawHits) for (const c of p.cats) m.set(c, (m.get(c) || 0) + 1);
    const catById = new Map((window.__MATHEM_CATALOG__?.categories || []).map(c => [c.id, c]));
    return [...m.entries()]
      .map(([id, n]) => ({ id, n, name: catById.get(id)?.name || String(id), url: catById.get(id)?.url || '' }))
      .filter(x => x.name)
      .sort((a, b) => b.n - a.n)
      .slice(0, 10);
  }, [rawHits]);

  const hitBrands = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of rawHits) if (p.brand) m.set(p.brand, (m.get(p.brand) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [rawHits]);

  const filtered = useMemo(() => {
    let list = rawHits.slice();
    if (onlyDiscount) list = list.filter(p => p.disc && p.disc.was != null);
    if (catFilter != null) list = list.filter(p => p.cats.includes(catFilter));
    if (brandFilter) list = list.filter(p => p.brand === brandFilter);
    if (maxPrice != null) list = list.filter(p => p.price <= maxPrice);
    switch (sort) {
      case 'price-asc': list.sort((a, b) => eff(a) - eff(b)); break;
      case 'price-desc': list.sort((a, b) => eff(b) - eff(a)); break;
      case 'name': list.sort((a, b) => a.name.localeCompare(b.name, 'sv')); break;
      case 'discount': list.sort((a, b) => pctOf(b) - pctOf(a) || eff(a) - eff(b)); break;
      default: break;
    }
    return list;
  }, [rawHits, sort, onlyDiscount, catFilter, brandFilter, maxPrice]);

  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const safePage = Math.min(page, pages);
  const slice = filtered.slice((safePage - 1) * PER, safePage * PER);
  const hasFilter = onlyDiscount || maxPrice != null || !!brandFilter || catFilter != null || sort !== 'relevance';

  const resetFilters = () => { setOnlyDiscount(false); setMaxPrice(null); setBrandFilter(''); setCatFilter(null); setSort('relevance'); setPage(1); };
  const submit = (e: React.FormEvent) => { e.preventDefault(); setSp(local.trim() ? { q: local.trim() } : {}); };

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Sök</span></nav>
      <h1>Sök</h1>

      <form onSubmit={submit} className="row gap-2" style={{ maxWidth: 680, marginBottom: 16 }}>
        <input
          value={local}
          onChange={e => setLocal(e.target.value)}
          placeholder="Sök bland 11 000+ varor"
          aria-label="Sökord"
          autoFocus
          style={{ flex: '1 1 auto', padding: '10px 16px', border: '1px solid var(--color-semantic-border-default)', borderRadius: 99 }}
        />
        <button className="btn btn--primary" type="submit">Sök</button>
      </form>

      {!q && <div className="empty-state">Skriv ett sökord – till exempel <em>mjölk</em>, <em>kaffe</em> eller <em>ost</em>.</div>}

      {q && (
        <>
          <p style={{ color: 'var(--color-semantic-text-subdued)', marginBottom: 12 }}>
            {filtered.length}{filtered.length !== rawHits.length ? ` av ${rawHits.length}` : ''} träffar på “<strong>{q}</strong>”
            {hasFilter ? ' · filtrerat' : ''}
          </p>

          {!!cats.length && (
            <div className="chip-row" style={{ marginBottom: 12 }}>
              {cats.map(c => <Link key={c.id} className="chip" to={categoryUrl(c)}>{c.name} ({c.productCount})</Link>)}
            </div>
          )}

          {/* 筛选面板 */}
          <div className="row gap-3" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <div className="row gap-2">
              <label htmlFor="ssort" style={{ fontSize: 13 }}>Sortera:</label>
              <select id="ssort" value={sort} onChange={e => { setSort(e.target.value as Sort); setPage(1); }}
                style={{ border: '1px solid var(--color-semantic-border-default)', borderRadius: 99, padding: '6px 12px', background: '#fff' }}>
                <option value="relevance">Relevans</option>
                <option value="price-asc">Lägsta pris</option>
                <option value="price-desc">Högsta pris</option>
                <option value="discount">Största rabatt</option>
                <option value="name">Namn A–Ö</option>
              </select>
            </div>
            <button className={'chip' + (onlyDiscount ? ' on' : '')} onClick={() => { setOnlyDiscount(v => !v); setPage(1); }}>Extrapris</button>
            {hasFilter && <button className="chip" onClick={resetFilters}>Rensa filter</button>}
            <span className="grow" />
            <button className="chip" onClick={() => setShowFilters(v => !v)}>Filter {showFilters ? '▲' : '▼'}</button>
          </div>

          {showFilters && (
            <div className="card-box" style={{ marginBottom: 16, minHeight: ready ? undefined : 330 }}>
              <div className="card-box__body stack gap-4">
                {!ready && (
                  <>
                    {[10, 12, 5].map((n, gi) => (
                      <div key={gi}>
                        <div className="skeleton" style={{ width: 90, height: 14 }} />
                        <div className="chip-row">
                          {Array.from({ length: n }).map((_, i) => <span key={i} className="skeleton" style={{ width: 74, height: 28, borderRadius: 99 }} />)}
                        </div>
                      </div>
                    ))}
                  </>
                )}
                {ready && !!hitCats.length && (
                  <div>
                    <strong style={{ fontSize: 14 }}>Kategori</strong>
                    <div className="chip-row">
                      {hitCats.map(c => (
                        <button key={c.id} className={'chip' + (catFilter === c.id ? ' on' : '')}
                          onClick={() => { setCatFilter(catFilter === c.id ? null : c.id); setPage(1); }}>
                          {c.name} ({c.n})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {ready && !!hitBrands.length && (
                  <div>
                    <strong style={{ fontSize: 14 }}>Varumärke</strong>
                    <div className="chip-row">
                      {hitBrands.map(([b, n]) => (
                        <button key={b} className={'chip' + (brandFilter === b ? ' on' : '')}
                          onClick={() => { setBrandFilter(brandFilter === b ? '' : b); setPage(1); }}>
                          {b} ({n})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div style={ready ? undefined : { display: 'none' }}>
                  <strong style={{ fontSize: 14 }}>Maxpris</strong>
                  <div className="chip-row">
                    {[2000, 5000, 10000, 20000, 50000].map(v => (
                      <button key={v} className={'chip' + (maxPrice === v ? ' on' : '')}
                        onClick={() => { setMaxPrice(maxPrice === v ? null : v); setPage(1); }}>
                        under {formatSek(v)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {!ready && q ? (
            <>
              <div className="skeleton" style={{ width: 260, height: 18, marginBottom: 12 }} />
              <div className="grid-products">{Array.from({ length: PER }).map((_, i) => <div key={i} className="skeleton" style={{ height: 268 }} />)}</div>
            </>
          ) : (slice.length ? <ProductGrid products={slice} source="search" /> : (
            <div className="empty-state">
              <h3>Inga träffar{hasFilter ? ' med filtren' : ''}</h3>
              <p>{hasFilter ? <button className="btn btn--secondary btn--sm" onClick={resetFilters}>Rensa filter</button> : <>Prova ett kortare ord, eller <Link to="/categories/">bläddra bland kategorier</Link>.</>}</p>
            </div>
          ))}

          {pages > 1 && (
            <nav className="row gap-2" style={{ justifyContent: 'center', margin: '24px 0', flexWrap: 'wrap' }} aria-label="Sidnavigering">
              <button className="chip" disabled={safePage === 1} onClick={() => { setPage(safePage - 1); window.scrollTo({ top: 0 }); }}>← Föregående</button>
              <span style={{ padding: '6px 10px', fontSize: 13 }}>Sida {safePage} av {pages}</span>
              <button className="chip" disabled={safePage === pages} onClick={() => { setPage(safePage + 1); window.scrollTo({ top: 0 }); }}>Nästa →</button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
