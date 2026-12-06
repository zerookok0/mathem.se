import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  allArticles, articleBySlug, articleUrl, searchArticles, useArticles, useCatalog,
  byId, recipeById, recipeUrl, Article, ArticleBlock, ProductSummary, Recipe,
} from '../lib/catalog';
import { ProductTile } from '../components/ProductTile';
import { IconChevronRight, IconClock, IconTag } from '../components/Icons';

function ArticleCard({ a }: { a: Article }) {
  return (
    <Link to={articleUrl(a)} className="recipe-card">
      <span className="recipe-card__media">
        {a.image ? <img src={a.image} alt={a.title} loading="lazy" /> : <span className="recipe-card__ph">📰</span>}
      </span>
      <span className="recipe-card__body">
        <span className="recipe-card__title">{a.title}</span>
        {a.ingress && <span className="recipe-card__lead">{a.ingress}</span>}
        <span className="recipe-card__meta">
          {a.hasRecipes ? <span className="row gap-1"><IconTag size={14} />Recept</span> : null}
          {a.hasProducts ? <span className="row gap-1">Varor</span> : null}
          {a.chars ? <span className="row gap-1"><IconClock size={14} />{Math.max(1, Math.round(a.chars / 900))} min</span> : null}
        </span>
      </span>
    </Link>
  );
}

export function InspirationIndex() {
  useCatalog();
  useArticles();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const [local, setLocal] = useState(q);
  const all = allArticles();
  const list = q.trim() ? searchArticles(q, 500) : all;
  const featured = all.slice(0, 4);
  const withRecipes = all.filter(a => a.hasRecipes).slice(0, 8);

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Inspiration</span></nav>
      <h1>Inspiration</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)', maxWidth: 760 }}>
        {all.length} guider, listor och tips från Mathem — klicka hem varorna och recepten direkt.
      </p>

      <form className="row gap-2" style={{ maxWidth: 620, margin: '16px 0' }}
        onSubmit={e => { e.preventDefault(); setSp(local.trim() ? { q: local.trim() } : {}); }}>
        <input value={local} onChange={e => setLocal(e.target.value)} placeholder="Sök inspiration (t.ex. bikarbonat, barn, jul)"
          aria-label="Sök inspiration" style={{ flex: '1 1 auto', padding: '10px 16px', border: '1px solid var(--color-semantic-border-default)', borderRadius: 99 }} />
        <button className="btn btn--primary" type="submit">Sök</button>
      </form>

      {q.trim() ? (
        <>
          <div className="section__head">
            <h2 className="section__title">Artiklar för “{q}”</h2>
            <span style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>{list.length} träffar</span>
          </div>
          {list.length ? <div className="grid-recipes">{list.map(a => <ArticleCard key={a.slug} a={a} />)}</div>
            : <div className="empty-state">Inga artiklar matchade. <Link to="/inspiration/">Visa alla</Link></div>}
        </>
      ) : (
        <>
          <section className="section">
            <div className="section__head"><h2 className="section__title">Utvalt</h2></div>
            <div className="grid-recipes">{featured.map(a => <ArticleCard key={a.slug} a={a} />)}</div>
          </section>

          {!!withRecipes.length && (
            <section className="section">
              <div className="section__head"><h2 className="section__title">Guider med recept</h2><Link className="section__link" to="/recipes/">Alla recept</Link></div>
              <div className="grid-recipes">{withRecipes.map(a => <ArticleCard key={a.slug} a={a} />)}</div>
            </section>
          )}

          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Alla artiklar</h2>
              <span style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>{all.length} st</span>
            </div>
            <div className="grid-recipes">{all.map(a => <ArticleCard key={a.slug} a={a} />)}</div>
          </section>
        </>
      )}
    </div>
  );
}

export function ArticlePage() {
  const params = useParams();
  const slug = (params['*'] || '').replace(/\/$/, '');
  useCatalog();
  const ready = useArticles();
  const a = articleBySlug(slug);

  // 进入文章时滚动到顶部（站内互链切换）
  useEffect(() => { window.scrollTo({ top: 0 }); }, [slug]);

  const articleProducts = useMemo(() => {
    const ids = new Set<number>();
    for (const s of (a && a.sections) || []) if (s.type === 'products' && s.ids) for (const i of s.ids) ids.add(i);
    return [...ids];
  }, [a && a.slug, ready]);

  if (!a) {
    return (
      <div className="container empty-state">
        <h1>{ready ? 'Artikeln hittades inte' : 'Laddar…'}</h1>
        {ready && <p><Link to="/inspiration/">Se alla artiklar</Link></p>}
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: 1000 }}>
      <nav className="crumbs" aria-label="Brödsmulor">
        <Link to="/">Hem</Link><span>/</span><Link to="/inspiration/">Inspiration</Link><span>/</span><span>{a.title}</span>
      </nav>

      <h1 style={{ marginBottom: 8 }}>{a.title}</h1>
      {a.ingress && <p style={{ fontSize: 'var(--font-size-200)', color: 'var(--color-semantic-text-subdued)', maxWidth: 760 }}>{a.ingress}</p>}
      {a.image && (
        <img src={a.image} alt={a.title} style={{ width: '100%', borderRadius: 'var(--border-radius-medium)', margin: '16px 0 24px', aspectRatio: '16/7', objectFit: 'cover' }} />
      )}

      <div className="stack gap-6">
        {(a.sections || []).map((s, i) => <Block key={i} b={s} />)}
      </div>
    </div>
  );
}

/** 统一的区块标题（原站的 HeadingBlock / 各区块的 title 都是这种 h2） */
function BlockTitle({ title }: { title?: string | null }) {
  if (!title) return null;
  return <h2 className="section__title" style={{ marginBottom: 8 }}>{title}</h2>;
}

function Block({ b }: { b: ArticleBlock }) {
  if (b.type === 'text') {
    return (
      <section>
        <BlockTitle title={b.title} />
        {!!(b.paras && b.paras.length) && (
          <div className="rich-text">
            {b.paras.map((p, i) => <p key={i}>{p}</p>)}
          </div>
        )}
        {b.image && <img src={b.image} alt="" style={{ width: '100%', borderRadius: 'var(--border-radius-small-medium)', marginTop: 12 }} />}
      </section>
    );
  }

  if (b.type === 'products') {
    const products: ProductSummary[] = byId(b.ids || [], 12);
    // 即使商品解析不到（原站已下架）也要保留标题与正文——原站这几扇门是有的
    if (!products.length && !b.title && !(b.paras && b.paras.length)) return null;
    return (
      <section>
        <BlockTitle title={b.title} />
        {!!(b.paras && b.paras.length) && <div className="rich-text">{b.paras.map((p, i) => <p key={i}>{p}</p>)}</div>}
        <div className="grid-products">
          {products.map(p => <ProductTile key={p.id} p={p} compact />)}
        </div>
      </section>
    );
  }

  if (b.type === 'recipes') {
    const items = (b.ids || []).map(id => recipeById(id)).filter(Boolean) as Recipe[];
    if (!items.length && !b.title && !(b.paras && b.paras.length)) return null;
    return (
      <section>
        <BlockTitle title={b.title} />
        {!!(b.paras && b.paras.length) && <div className="rich-text">{b.paras.map((p, i) => <p key={i}>{p}</p>)}</div>}
        <div className="grid-recipes">
          {items.slice(0, 12).map(r => (
            <Link key={r.id} to={recipeUrl(r)} className="recipe-card">
              <span className="recipe-card__media">
                {r.image ? <img src={r.image} alt={r.title} loading="lazy" /> : <span className="recipe-card__ph">🍳</span>}
              </span>
              <span className="recipe-card__body">
                <span className="recipe-card__title">{r.title}</span>
                <span className="recipe-card__meta">
                  {r.totalDuration || r.cookingDuration ? <span className="row gap-1"><IconClock size={14} />{r.totalDuration || r.cookingDuration}</span> : null}
                  {r.difficulty ? <span>{r.difficulty}</span> : null}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  if (b.type === 'links') {
    const links = (b.links || []).filter(l => l.href);
    if (!links.length && !b.title) return null;
    return (
      <section>
        <BlockTitle title={b.title} />
        <div className="grid-recipes">
          {links.slice(0, 12).map((l, i) => (
            <Link key={i} to={l.href!.startsWith('/inspiration/') ? l.href!.replace('/inspiration/', '/inspiration/') : l.href!} className="recipe-card">
              <span className="recipe-card__media">
                {l.image ? <img src={l.image} alt={l.title || ''} loading="lazy" /> : <span className="recipe-card__ph">🔗</span>}
              </span>
              <span className="recipe-card__body"><span className="recipe-card__title">{l.text || l.title}</span></span>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  if (b.type === 'cards') {
    const cards = (b.cards || []).filter(c => c.title || (c.paras && c.paras.length));
    if (!cards.length && !b.title) return null;
    return (
      <section>
        <BlockTitle title={b.title} />
        <div className="grid-reasons">
          {cards.slice(0, 12).map((c, i) => (
            <div key={i} className="card-box">
              <div className="card-box__body stack gap-2">
                {/* 原站这些卡片标题是 H3（例如 julkalender 底部的 Glöggmys / Jul i butiken / Gör eget julgodis） */}
                {c.title && <h3 className="section__title" style={{ fontSize: 18, margin: 0 }}>{c.title}</h3>}
                {(c.paras || []).map((p, j) => <span key={j} style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>{p}</span>)}
                {c.href && <Link className="section__link row gap-1" to={c.href}>Läs mer <IconChevronRight size={14} /></Link>}
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // HeadingBlock（原站的纯标题分隔块，例如 julkalender 的「Öppnade luckor」）
  if (b.title) return <section><h2 className="section__title">{b.title}</h2></section>;
  return null;
}
