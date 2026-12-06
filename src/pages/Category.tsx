import React, { useMemo, useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProductGrid, ProductTile } from '../components/ProductTile';
import { IconChevronRight, IconChevronDown } from '../components/Icons';
import {
  categoryBySlugPath, categoryUrl, breadcrumbs, childrenOf, productsInCategory, ProductSummary,
  departments, categoryById, useCatalog, formatSek, byId, catalog, indexReady,
} from '../lib/catalog';

type Sort = 'popular' | 'price-asc' | 'price-desc' | 'name' | 'discount';

export function CategoryPage() {
  const params = useParams();
  const splat = (params['*'] || '').replace(/\/$/, '');
  useCatalog();
  const cat = categoryBySlugPath(splat);
  const [sort, setSort] = useState<Sort>('popular');
  const [page, setPage] = useState(1);
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [onlyFresh, setOnlyFresh] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [brandFilter, setBrandFilter] = useState<string>('');
  const [openFilters, setOpenFilters] = useState(true);
  const perPage = 40;

  useEffect(() => { setPage(1); }, [splat, sort, onlyDiscount, onlyFresh, maxPrice, brandFilter]);

  const all = useMemo(() => (cat ? productsInCategory(cat.id) : []), [cat?.id, splat]);

  const brands = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of all) if (p.brand) m.set(p.brand, (m.get(p.brand) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, [all]);

  const filtered = useMemo(() => {
    let list = all.slice();
    if (onlyDiscount) list = list.filter(p => p.disc && p.disc.was != null);
    if (onlyFresh) list = list.filter(p => p.pills.some(t => /färskvarugaranti/i.test(t)));
    if (brandFilter) list = list.filter(p => p.brand === brandFilter);
    if (maxPrice != null) list = list.filter(p => p.price <= maxPrice);
    switch (sort) {
      case 'price-asc': list.sort((a, b) => eff(a) - eff(b)); break;
      case 'price-desc': list.sort((a, b) => eff(b) - eff(a)); break;
      case 'name': list.sort((a, b) => a.name.localeCompare(b.name, 'sv')); break;
      case 'discount': list.sort((a, b) => (discPct(b) - discPct(a)) || eff(a) - eff(b)); break;
      default: break;
    }
    return list;
  }, [all, sort, onlyDiscount, onlyFresh, brandFilter, maxPrice]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const slice = filtered.slice((page - 1) * perPage, page * perPage);

  if (!cat) {
    return (
      <div className="container">
        <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><Link to="/products/">Alla varor</Link></nav>
        <div className="cat-layout cat-layout--side">
          <aside className="cat-side card-box"><div className="card-box__head"><div className="skeleton" style={{ width: 100, height: 16 }} /></div><div className="card-box__body">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 14, margin: '8px 0' }} />)}</div></aside>
          <div>
            <div className="skeleton" style={{ width: 260, height: 32, marginBottom: 12 }} />
            <div className="grid-products">{Array.from({ length: 20 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 268 }} />)}</div>
          </div>
        </div>
      </div>
    );
  }

  const kids = childrenOf(cat.id);
  const crumbs = breadcrumbs(cat);
  const siblings = cat.parent != null ? childrenOf(cat.parent) : [];

  return (
    <div className="container">
      <nav className="crumbs" aria-label="Brödsmulor">
        <Link to="/">Hem</Link>
        <span>/</span>
        <Link to="/products/">Alla varor</Link>
        {crumbs.map(c => (
          <React.Fragment key={c.id}>
            <span>/</span>
            <Link to={categoryUrl(c)}>{c.name}</Link>
          </React.Fragment>
        ))}
      </nav>

      <h1 style={{ marginBottom: 4 }}>{cat.name}</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)' }}>
        {/* 索引没到位前不要渲染 "0 varor"（用户实测会先闪一下 0 varor av 829 再出现商品） */}
        {indexReady()
          ? `${filtered.length} varor ${cat.productCount !== filtered.length ? `av ${cat.productCount}` : ''} · hemleverans samma dag`
          : 'Laddar varor …'}
      </p>

      <div className={'cat-layout' + (kids.length ? ' cat-layout--side' : '')}>
        {!!kids.length && (
          <aside className="cat-side card-box">
            <div className="card-box__head">Kategorier</div>
            <div className="card-box__body">
              {crumbs.length > 1 && (
                <Link to={categoryUrl(crumbs[crumbs.length - 2])} style={{ display: 'block', fontSize: 13, marginBottom: 8, color: 'var(--color-semantic-text-interactive)' }}>
                  ← {crumbs[crumbs.length - 2].name}
                </Link>
              )}
              <ul>
                <li><Link to={categoryUrl(cat)} style={{ fontWeight: 700 }}>Alla i {cat.name}</Link></li>
                {kids.map(k => (
                  <li key={k.id}>
                    <Link to={categoryUrl(k)} style={{ display: 'block', padding: '6px 0', fontSize: 14 }}>
                      {k.name} <span style={{ color: 'var(--color-semantic-text-subdued)', fontSize: 12 }}>({k.productCount})</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {!!siblings.length && (
                <>
                  <div style={{ marginTop: 16, fontWeight: 700, fontSize: 14 }}>Relaterade kategorier</div>
                  <div className="chip-row">
                    {siblings.filter(s => s.id !== cat.id).slice(0, 10).map(s => (
                      <Link key={s.id} className="chip" to={categoryUrl(s)}>{s.name}</Link>
                    ))}
                  </div>
                </>
              )}
            </div>
          </aside>
        )}

        <div>
          {/* 筛选条 */}
          <div className="row gap-3" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <div className="row gap-2">
              <label htmlFor="sort" style={{ fontSize: 13 }}>Sortera:</label>
              <select id="sort" value={sort} onChange={e => setSort(e.target.value as Sort)}
                style={{ border: '1px solid var(--color-semantic-border-default)', borderRadius: 99, padding: '6px 12px', background: '#fff' }}>
                <option value="popular">Populärast</option>
                <option value="price-asc">Lägsta pris</option>
                <option value="price-desc">Högsta pris</option>
                <option value="discount">Största rabatt</option>
                <option value="name">Namn A–Ö</option>
              </select>
            </div>
            <button className={'chip' + (onlyDiscount ? ' on' : '')} onClick={() => setOnlyDiscount(v => !v)}>Extrapris</button>
            <button className={'chip' + (onlyFresh ? ' on' : '')} onClick={() => setOnlyFresh(v => !v)}>Färskvarugaranti</button>
            <button className="chip" onClick={() => { setOnlyDiscount(false); setOnlyFresh(false); setBrandFilter(''); setMaxPrice(null); }}>Rensa</button>
            <span className="grow" />
            <button className="chip" onClick={() => setOpenFilters(v => !v)}>Filter {openFilters ? '▲' : '▼'}</button>
          </div>

          {openFilters && (
            <div className="card-box" style={{ marginBottom: 16 }}>
              <div className="card-box__body stack gap-4">
                {!!brands.length && (
                  <div>
                    <strong style={{ fontSize: 14 }}>Varumärke</strong>
                    <div className="chip-row">
                      {brands.map(([b, n]) => (
                        <button key={b} className={'chip' + (brandFilter === b ? ' on' : '')} onClick={() => setBrandFilter(brandFilter === b ? '' : b)}>
                          {b} ({n})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <strong style={{ fontSize: 14 }}>Maxpris</strong>
                  <div className="chip-row">
                    {[2000, 5000, 10000, 20000, 50000].map(v => (
                      <button key={v} className={'chip' + (maxPrice === v ? ' on' : '')} onClick={() => setMaxPrice(maxPrice === v ? null : v)}>
                        under {formatSek(v)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {!indexReady() && (
            <div className="grid-products">{[...Array(10)].map((_, i) => <div key={i} className="skeleton" style={{ height: 268 }} />)}</div>
          )}
          {indexReady() && (slice.length ? <ProductGrid products={slice} source={'cat-' + cat.slug} /> : (
            <div className="empty-state">Inga varor matchar filtret i {cat.name}.</div>
          ))}

          {pages > 1 && (
            <nav className="row gap-2" style={{ justifyContent: 'center', margin: '24px 0', flexWrap: 'wrap' }}>
              <button className="chip" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>← Föregående</button>
              {pageWindow(page, pages).map((n, i) => n === '…'
                ? <span key={'e' + i} style={{ padding: '6px 4px' }}>…</span>
                : <button key={n} className={'chip' + (n === page ? ' on' : '')} onClick={() => setPage(n as number)}>{n}</button>)}
              <button className="chip" disabled={page === pages} onClick={() => setPage(p => Math.min(pages, p + 1))}>Nästa →</button>
            </nav>
          )}
        </div>
      </div>

      <section className="section">
        <div className="section__head"><h2 className="section__title">Populärt i {cat.name}</h2></div>
        <div className="grid-products">
          {all.slice(0, 5).map(p => <ProductTile key={'pop' + p.id} p={p} compact />)}
        </div>
      </section>
    </div>
  );
}

function eff(p: ProductSummary) { return p.price; }
function discPct(p: ProductSummary) {
  if (!p.disc) return 0;
  if (p.disc.percent) return p.disc.percent;
  if (p.disc.was != null && p.disc.was > p.price) return Math.round(((p.disc.was - p.price) / p.disc.was) * 100);
  return 0;
}
function pageWindow(page: number, pages: number): (number | string)[] {
  const out: (number | string)[] = [];
  const add = (n: number) => { if (!out.includes(n)) out.push(n); };
  add(1);
  if (page > 3) out.push('…');
  for (let i = page - 1; i <= page + 1; i++) if (i >= 1 && i <= pages) add(i);
  if (page < pages - 2) out.push('…');
  add(pages);
  return out;
}

export function CategoriesIndex() {
  const cat = useCatalog();
  const deps = departments();
  // 元数据未就绪时先渲染等高骨架（避免 27 张卡出现时整页下沉）
  if (!cat.categories || !cat.categories.length) {
    return (
      <div className="container">
        <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Kategorier</span></nav>
        <h1>Alla kategorier</h1>
        <div className="grid-products" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          {Array.from({ length: 24 }).map((_, i) => (
            <div key={i} className="card-box">
              <div className="card-box__head"><div className="skeleton" style={{ width: 120, height: 16 }} /></div>
              <div className="card-box__body">
                {Array.from({ length: 8 }).map((_, j) => <div key={j} className="skeleton" style={{ width: '70%', height: 12, margin: '6px 0' }} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Kategorier</span></nav>
      <h1>Alla kategorier</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)', marginBottom: 24 }}>
        Bläddra bland våra {deps.length} avdelningar och tusentals varor. Totalt {catalogCount()} produkter.
      </p>
      <div className="grid-products" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
        {deps.map(d => (
          <div key={d.id} className="card-box">
            <div className="card-box__head">
              <Link to={categoryUrl(d)}>{d.name}</Link>
              <span style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{d.productCount}</span>
            </div>
            <div className="card-box__body">
              <ul>
                {childrenOf(d.id).slice(0, 8).map(k => (
                  <li key={k.id}><Link to={categoryUrl(k)} style={{ display: 'block', padding: '3px 0', fontSize: 14 }}>{k.name}</Link></li>
                ))}
              </ul>
              <Link className="section__link row gap-1" to={categoryUrl(d)} style={{ marginTop: 8 }}>Visa alla <IconChevronRight size={14} /></Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function catalogCount() {
  try { return catalog().counts.products.toLocaleString('sv-SE'); } catch { return '—'; }
}
