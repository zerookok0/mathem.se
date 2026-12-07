import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductGrid, ProductTile } from '../components/ProductTile';
import { ProductRowGrid } from '../components/ProductRow';
import { Carousel } from '../components/Carousel';
import { departments, categoryUrl, useCatalog, rawProducts, toSummary, indexReady, ProductSummary } from '../lib/catalog';

function eff(p: any) { return p.price; }
function pct(p: any) {
  if (!p.disc) return 0;
  if (p.disc.percent) return p.disc.percent;
  if (p.disc.was != null && p.disc.was > p.price) return Math.round(((p.disc.was - p.price) / p.disc.was) * 100);
  return 0;
}

export function ProductListPage({ kind }: { kind?: 'discounts' | 'news' }) {
  const meta = useCatalog();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<'popular' | 'price-asc' | 'price-desc' | 'name'>('popular');
  const perPage = 40;
  const ready = indexReady();

  const all: ProductSummary[] = useMemo(() => {
    const rows = rawProducts();
    if (kind === 'discounts') return rows.filter(p => p.discWas != null).map(toSummary);
    if (kind === 'news') {
      // 原站「Nyheter」= 分类「Nytt hos oss」(940)。注意 rawProducts() 返回的是对象，
      // 不是索引行数组 —— 之前写成 String(r[11]) 取不到值，导致条件恒为空、
      // 回落到「最后 600 个商品」，页面因此显示 600 varor（真实应为 508）。
      const news = rows.filter(r => r.cats.includes(940));
      const src = news.length ? news : rows.slice(-600);
      return src.slice().reverse().map(toSummary);
    }
    return rows.map(toSummary);
  }, [kind, ready, meta.counts.products]);

  const list = useMemo(() => {
    const l = all.slice();
    if (sort === 'price-asc') l.sort((a, b) => eff(a) - eff(b));
    if (sort === 'price-desc') l.sort((a, b) => eff(b) - eff(a));
    if (sort === 'name') l.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    return l;
  }, [all, sort]);

  const title = kind === 'discounts' ? 'Extrapriser' : kind === 'news' ? 'Nya varor' : 'Alla varor';
  const intro = kind === 'discounts'
    ? `Just nu ${all.length} varor med rabatt. Priserna jämförs med ordinarie pris och gäller så långt lagret räcker.`
    : kind === 'news' ? 'De senaste varorna vi lagt till i sortimentet.' : 'Hela vårt sortiment – allt du hittar i den fysiska matbutiken, hemkört.';

  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const slice = list.slice((page - 1) * perPage, page * perPage);
  const deps = departments().slice(0, 14);

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>{title}</span></nav>
      <h1>{title}</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)', maxWidth: 760 }}>{intro}</p>

      {kind === 'discounts' && all.length > 0 && (
        <section className="section">
          <div className="section__head"><h2 className="section__title">Bäst rabatt just nu</h2></div>
          <Carousel>
            {all.slice().sort((a, b) => pct(b) - pct(a)).slice(0, 12).map(p => <ProductTile key={p.id} p={p} compact />)}
          </Carousel>
        </section>
      )}

      <div className="row gap-3" style={{ margin: '12px 0', flexWrap: 'wrap' }}>
        <label htmlFor="psort" style={{ fontSize: 13 }}>Sortera:</label>
        <select id="psort" value={sort} onChange={e => { setSort(e.target.value as any); setPage(1); }}
          style={{ border: '1px solid var(--color-semantic-border-default)', borderRadius: 99, padding: '6px 12px', background: '#fff' }}>
          <option value="popular">Populärast</option>
          <option value="price-asc">Lägsta pris</option>
          <option value="price-desc">Högsta pris</option>
          <option value="name">Namn A–Ö</option>
        </select>
        <span className="grow" />
        <span style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>{list.length} varor</span>
      </div>

      {!ready && <div className="grid-products">{[...Array(10)].map((_, i) => <div key={i} className="skeleton" style={{ height: 260 }} />)}</div>}
      {ready && (slice.length
        ? (kind
            // 原站实测：特价页 /products/discounts/ 与新品页 /products/news/ 用「上图下字」磁贴
            ? <ProductGrid products={slice} source={'list-' + kind} />
            // 而「全部商品」/products/ 用的是横向行卡（实测 72 个 product-row）
            : <ProductRowGrid products={slice} columns={3} />)
        : <div className="empty-state">Inga varor.</div>)}

      {pages > 1 && (
        <nav className="row gap-2" style={{ justifyContent: 'center', margin: '24px 0', flexWrap: 'wrap' }}>
          <button className="chip" disabled={page === 1} onClick={() => { setPage(p => p - 1); window.scrollTo({ top: 0 }); }}>← Föregående</button>
          <span style={{ padding: '6px 10px', fontSize: 13 }}>Sida {page} av {pages}</span>
          <button className="chip" disabled={page === pages} onClick={() => { setPage(p => p + 1); window.scrollTo({ top: 0 }); }}>Nästa →</button>
        </nav>
      )}

      <section className="section">
        <div className="section__head"><h2 className="section__title">Handla per avdelning</h2></div>
        <div className="chip-row">
          {deps.map(d => <Link key={d.id} className="chip" to={categoryUrl(d)}>{d.name} ({d.productCount})</Link>)}
        </div>
      </section>
    </div>
  );
}
