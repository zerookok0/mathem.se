import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  allRecipes, recipeBySlug, recipeTags, recipeUrl, recipesByTag, searchRecipes, useCatalog,
  Recipe, RecipeDetail, loadRecipeDetail, byId, ProductSummary, useRecipes, recipeProviders, providerUrl,
} from '../lib/catalog';
import { ProductTile } from '../components/ProductTile';
import { IconClock, IconStar, IconGift, IconTag, IconChevronRight, IconCheck } from '../components/Icons';
import { useShop } from '../lib/shop';

export function RecipeCard({ r }: { r: Recipe }) {
  return (
    <Link to={recipeUrl(r)} className="recipe-card">
      <span className="recipe-card__media">
        {r.image ? <img src={r.image} alt={r.title} loading="lazy" /> : <span className="recipe-card__ph">🍳</span>}
      </span>
      <span className="recipe-card__body">
        <span className="recipe-card__title">{r.title}</span>
        {r.lead && <span className="recipe-card__lead">{r.lead}</span>}
        <span className="recipe-card__meta">
          {r.totalDuration || r.cookingDuration ? <span className="row gap-1"><IconClock size={14} />{r.totalDuration || r.cookingDuration}</span> : null}
          {r.difficulty ? <span className="row gap-1"><IconTag size={14} />{r.difficulty}</span> : null}
          {r.likeCount ? <span className="row gap-1"><IconStar size={14} filled />{r.likeCount}</span> : null}
        </span>
      </span>
    </Link>
  );
}

export function RecipesIndex() {
  const meta = useCatalog();
  const recipesLoaded = useRecipes();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const tag = sp.get('tag') || '';
  const page = Math.max(1, Number(sp.get('page') || 1) || 1);
  const [local, setLocal] = useState(q);

  const all = allRecipes();
  const tags = recipeTags().slice(0, 24);
  const PER = 48;
  const mode: 'search' | 'tag' | 'all' = q.trim() ? 'search' : tag ? 'tag' : 'all';

  const list = useMemo(() => {
    if (q.trim()) return searchRecipes(q, 100000);
    if (tag) return recipesByTag(tag, 100000);
    return all;
  }, [q, tag, all.length]);

  const pages = Math.max(1, Math.ceil(list.length / PER));
  const safePage = Math.min(page, pages);
  const slice = list.slice((safePage - 1) * PER, safePage * PER);

  const featured = useMemo(() => all.slice().sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0)).slice(0, 12), [all.length]);
  const weekly = useMemo(() => all.slice(40, 52), [all.length]);

  // 食谱索引是重页面：加载完再渲染，否则「先空网格、再塞入 48 张卡」会把整个页面推下去（实测 CLS 0.30）
  if (!recipesLoaded) {
    return (
      <div className="container">
        <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Recept</span></nav>
        <h1>Recept</h1>
        <div className="skeleton" style={{ width: 340, height: 18, margin: '12px 0 20px' }} />
        <div className="skeleton" style={{ width: '100%', maxWidth: 620, height: 44, borderRadius: 99, marginBottom: 20 }} />
        <div className="grid-recipes">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="recipe-card">
              <span className="recipe-card__media"><span className="skeleton" style={{ display: 'block', width: '100%', aspectRatio: '4 / 3' }} /></span>
              <span className="recipe-card__body">
                <span className="skeleton" style={{ display: 'block', width: '85%', height: 14, marginBottom: 8 }} />
                <span className="skeleton" style={{ display: 'block', width: '60%', height: 12 }} />
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const goto = (p: number) => {
    const next: Record<string, string> = {};
    if (q) next.q = q;
    if (tag) next.tag = tag;
    if (p > 1) next.page = String(p);
    setSp(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const Pager = () => (
    <nav className="row gap-2" style={{ justifyContent: 'center', margin: '20px 0', flexWrap: 'wrap' }} aria-label="Sidnavigering">
      <button className="chip" disabled={safePage === 1} onClick={() => goto(safePage - 1)}>← Föregående</button>
      {pageWindow(safePage, pages).map((n, i) => n === '…'
        ? <span key={'e' + i} style={{ padding: '6px 4px' }}>…</span>
        : <button key={n} className={'chip' + (n === safePage ? ' on' : '')} onClick={() => goto(n as number)}>{n}</button>)}
      <button className="chip" disabled={safePage === pages} onClick={() => goto(safePage + 1)}>Nästa →</button>
    </nav>
  );

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Recept</span></nav>
      <h1>Recept</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)', maxWidth: 720 }}>
        {all.length} recept att klicka hem — och få alla ingredienser levererade hem till dörren samma dag.
      </p>

      <form className="row gap-2" style={{ maxWidth: 620, margin: '16px 0' }}
        onSubmit={e => { e.preventDefault(); setSp(local.trim() ? { q: local.trim() } : {}); }}>
        <input value={local} onChange={e => setLocal(e.target.value)} placeholder="Sök recept eller ingrediens (t.ex. lax, pasta, chili)"
          aria-label="Sök recept" style={{ flex: '1 1 auto', padding: '10px 16px', border: '1px solid var(--color-semantic-border-default)', borderRadius: 99 }} />
        <button className="btn btn--primary" type="submit">Sök</button>
      </form>

      {!!tags.length && (
        <div className="chip-row" style={{ marginBottom: 20 }}>
          <Link className={'chip' + (mode === 'all' ? ' on' : '')} to="/recipes/">Alla</Link>
          {tags.map(t => (
            <Link key={t.name} className={'chip' + (tag === t.name ? ' on' : '')} to={'/recipes/?tag=' + encodeURIComponent(t.name)}>
              {t.name} ({t.count})
            </Link>
          ))}
        </div>
      )}

      {mode !== 'all' ? (
        <>
          <div className="section__head">
            <h2 className="section__title">{mode === 'search' ? `Recept för “${q}”` : `Recept: ${tag}`}</h2>
            <span style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>
              {list.length} träffar{pages > 1 ? ` · sida ${safePage} av ${pages}` : ''}
            </span>
          </div>
          {list.length ? (
            <>
              <div className="grid-recipes">{slice.map(r => <RecipeCard key={r.id} r={r} />)}</div>
              {pages > 1 && <Pager />}
            </>
          ) : (
            <div className="empty-state">Inga recept matchade. <Link to="/recipes/">Visa alla recept</Link></div>
          )}
        </>
      ) : (
        <>
          <section className="section">
            <div className="section__head"><h2 className="section__title">Populäraste recepten</h2></div>
            <div className="grid-recipes">{featured.map(r => <RecipeCard key={r.id} r={r} />)}</div>
          </section>
          <section className="section">
            <div className="section__head"><h2 className="section__title">Veckans middagar</h2><Link className="section__link" to="/categories/329-skafferi/">Handla skafferiet</Link></div>
            <div className="grid-recipes">{weekly.map(r => <RecipeCard key={r.id} r={r} />)}</div>
          </section>
          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Populära källor</h2>
              <span style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>{recipeProviders().length} källor</span>
            </div>
            <div className="chip-row">
              {recipeProviders().slice(0, 20).map(p => (
                <Link key={p.slug} className="chip" to={providerUrl(p)}>{p.name} ({p.count})</Link>
              ))}
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Alla recept</h2>
              <span style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>{all.length} st · sida {safePage} av {pages}</span>
            </div>
            <div className="grid-recipes">{slice.map(r => <RecipeCard key={r.id} r={r} />)}</div>
            {pages > 1 && <Pager />}
          </section>
        </>
      )}
    </div>
  );
}

/** 分页数字窗口（与商品列表页同一套逻辑） */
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

export function RecipePage() {
  const params = useParams();
  const raw = (params['*'] || '').replace(/\/$/, '');
  useCatalog();
  const recipesLoaded = useRecipes();
  const r = recipeBySlug(raw);
  const { addItem, showToast } = useShop();
  const [detail, setDetail] = useState<RecipeDetail | null>(null);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [portions, setPortions] = useState<number | null>(null);
  const [addedMsg, setAddedMsg] = useState('');

  useEffect(() => {
    setChecked({});
    setDetail(null);
    setPortions(r ? (r.portions || 4) : null);
    let alive = true;
    if (r) loadRecipeDetail(r.id).then(d => { if (alive) setDetail(d); });
    return () => { alive = false; };
  }, [r && r.id]);

  const ingredientProducts = useMemo(() => {
    if (!r) return [] as ProductSummary[];
    const ids = (r.ingredientProducts || []).slice(0, 12);
    return byId(ids, 12);
  }, [r && r.id]);

  const related = useMemo(() => {
    if (!r) return [] as Recipe[];
    return allRecipes().filter(x => x.id !== r.id && x.tags.some(t => r.tags.includes(t))).slice(0, 8);
  }, [r && r.id]);

  if (!r) {
    // 食谱数据（recipes.json）还没到时，渲染整页等高骨架：避免内容插入时把页脚推下去（CLS）
    if (!recipesLoaded) {
      return (
        <div className="container">
          <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><Link to="/recipes/">Recept</Link></nav>
          <div className="pdp" style={{ marginBottom: 24 }}>
            <div className="pdp__gallery"><div className="pdp__main skeleton" style={{ minHeight: 360 }} /></div>
            <div className="pdp__text stack gap-3">
              <div className="skeleton" style={{ width: '70%', height: 32 }} />
              <div className="skeleton" style={{ width: '90%', height: 18 }} />
              <div className="skeleton" style={{ width: 220, height: 16 }} />
              <div className="card-box">
                <div className="card-box__head"><div className="skeleton" style={{ width: 120, height: 16 }} /></div>
                <div className="card-box__body">{Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 22, margin: '6px 0' }} />)}</div>
              </div>
            </div>
          </div>
          <section className="section">
            <div className="section__head"><h2 className="section__title" style={{ visibility: 'hidden' }}>…</h2></div>
            <div className="stack gap-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}</div>
          </section>
          <section className="section">
            <div className="section__head"><h2 className="section__title" style={{ visibility: 'hidden' }}>…</h2></div>
            <div className="grid-products">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 268 }} />)}</div>
          </section>
        </div>
      );
    }
    return (
      <div className="container empty-state">
        <h1>Receptet hittades inte</h1>
        <p><Link to="/recipes/">Se alla recept</Link></p>
      </div>
    );
  }

  const base = r.portions || 4;
  const factor = portions ? portions / base : 1;
  const ingredients = (detail && detail.ingredients) || [];
  const steps = (detail && detail.steps) || [];

  /* 一键把「配料对应的本站商品」全部加入购物车（原站的 "lägg alla i varukorgen"） */
  const addAllIngredients = () => {
    const list = ingredientProducts.slice(0, 12);
    if (!list.length) return;
    for (const p of list) addItem(p, 1);
    setAddedMsg(`${list.length} ingredienser tillagda i varukorgen`);
    showToast(`${list.length} ingredienser tillagda`);
  };

  return (
    <div className="container">
      <nav className="crumbs" aria-label="Brödsmulor">
        <Link to="/">Hem</Link><span>/</span><Link to="/recipes/">Recept</Link><span>/</span><span>{r.title}</span>
      </nav>

      <div className="pdp" style={{ marginBottom: 24 }}>
        <div className="pdp__gallery">
          <div className="pdp__main" style={{ minHeight: 280 }}>
            {r.image ? <img src={r.image} alt={r.title} /> : <span>🍳</span>}
          </div>
        </div>
        <div className="pdp__text">
          <h1 style={{ fontSize: 28, marginBottom: 6 }}>{r.title}</h1>
          {r.lead && <p style={{ color: 'var(--color-semantic-text-subdued)' }}>{r.lead}</p>}
          <div className="row gap-4" style={{ flexWrap: 'wrap', fontSize: 14, marginBottom: 12 }}>
            {(r.totalDuration || r.cookingDuration) && <span className="row gap-1"><IconClock size={16} /> {r.totalDuration || r.cookingDuration}</span>}
            {r.difficulty && <span className="row gap-1"><IconTag size={16} /> {r.difficulty}</span>}
            {r.likeCount ? <span className="row gap-1"><IconStar size={16} filled /> {r.likeCount} gillar</span> : null}
            {r.provider && <span>av {r.provider}</span>}
          </div>

          <div className="card-box">
            <div className="card-box__head">
              <span>Ingredienser</span>
              <span className="row gap-2" style={{ fontSize: 13 }}>
                <button className="chip" onClick={() => setPortions(p => Math.max(1, (p || base) - 2))}>−</button>
                <span>{portions || base} portioner</span>
                <button className="chip" onClick={() => setPortions(p => Math.min(20, (p || base) + 2))}>+</button>
              </span>
            </div>
            <div className="card-box__body">
              {!detail && <div className="stack gap-2">{Array.from({ length: Math.max(6, r.ingredientCount || 8) }).map((_, i) => <div key={i} className="skeleton" style={{ height: 22 }} />)}</div>}
              {!!detail && (
                <>
                  <ul className="ingredient-list">
                    {ingredients.map((ing, i) => {
                      const on = !!checked[i];
                      return (
                        <li key={i} onClick={() => setChecked(c => ({ ...c, [i]: !c[i] }))} className={on ? 'on' : ''}>
                          <span className="ingredient-check">{on ? <IconCheck size={14} /> : null}</span>
                          <span className="grow">{ing.name}</span>
                          <span className="ingredient-qty">
                            {ing.quantity ? sc(ing.quantity, factor) : ''} {ing.unit || ''}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <p style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)', margin: '12px 0 0' }}>
                    Tryck på en rad för att kryssa av. Mängderna skalas med antalet portioner.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {!!steps.length && (
        <section className="section">
          <div className="section__head"><h2 className="section__title">Tillagning</h2></div>
          <ol className="step-list">
            {steps.map((s, i) => (
              <li key={i}><span className="step-num">{i + 1}</span><span>{s}</span></li>
            ))}
          </ol>
        </section>
      )}

      {!detail && !!r.stepCount && (
        <section className="section">
          <div className="section__head"><h2 className="section__title">Tillagning</h2></div>
          <div className="stack gap-3">
            {Array.from({ length: Math.max(3, Math.min(6, r.stepCount)) }).map((_, i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}
          </div>
        </section>
      )}

      {!!(ingredientProducts.length || ingredients.length) && (
        <section className="section">
          <div className="section__head">
            <h2 className="section__title">Lägg ingredienserna i varukorgen</h2>
            <Link className="section__link" to="/products/">Se alla varor <IconChevronRight size={14} /></Link>
          </div>

          {!!ingredientProducts.length && (
            <div className="row gap-3" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
              <button className="btn btn--primary btn--wrap" onClick={addAllIngredients}>
                <IconGift size={18} /> Lägg till alla {ingredientProducts.length} ingredienser ({(ingredientProducts.reduce((n, p) => n + p.price, 0) / 100).toFixed(2).replace('.', ',')} kr)
              </button>
              {addedMsg && <span className="badge-stock"><IconCheck size={16} /> {addedMsg}</span>}
            </div>
          )}

          {ingredientProducts.length ? (
            <div className="grid-products">
              {ingredientProducts.slice(0, 8).map(p => <ProductTile key={p.id} p={p} compact />)}
            </div>
          ) : (r.ingredientProducts && r.ingredientProducts.length) ? (
            <div className="grid-products">{Array.from({ length: Math.min(8, r.ingredientProducts.length) }).map((_, i) => <div key={i} className="skeleton" style={{ height: 268 }} />)}</div>
          ) : (
            <div className="chip-row">
              {ingredients.slice(0, 24).map((ing, i) => (
                <Link key={i} className="chip" to={'/search/?q=' + encodeURIComponent(ing.name)}>{ing.name}</Link>
              ))}
            </div>
          )}
        </section>
      )}

      {!!related.length && (
        <section className="section">
          <div className="section__head"><h2 className="section__title">Liknande recept</h2></div>
          <div className="grid-recipes">{related.map(x => <RecipeCard key={x.id} r={x} />)}</div>
        </section>
      )}
    </div>
  );
}

/** 食谱提供者页：/recipes/providers/<slug>/ */
export function ProviderPage() {
  const params = useParams();
  const slug = (params['*'] || '').replace(/\/$/, '');
  useCatalog();
  useRecipes();
  const providers = recipeProviders();
  const p = providers.find(x => x.slug === slug || String(x.name).toLowerCase() === slug.toLowerCase());

  useEffect(() => { window.scrollTo({ top: 0 }); }, [slug]);

  if (!p) {
    return (
      <div className="container empty-state">
        <h1>Källan hittades inte</h1>
        <p><Link to="/recipes/">Se alla recept</Link></p>
      </div>
    );
  }

  const list = allRecipes().filter(r => r.provider === p.name);
  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><Link to="/recipes/">Recept</Link><span>/</span><span>{p.name}</span></nav>
      <h1>{p.name}</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)' }}>{list.length} recept från {p.name} · hemleverans samma dag</p>

      {!!list.length && <div className="grid-recipes">{list.slice(0, 96).map(r => <RecipeCard key={r.id} r={r} />)}</div>}

      <section className="section">
        <div className="section__head"><h2 className="section__title">Andra källor</h2></div>
        <div className="chip-row">
          {providers.filter(x => x.slug !== p.slug).slice(0, 20).map(x => (
            <Link key={x.slug} className="chip" to={providerUrl(x)}>{x.name} ({x.count})</Link>
          ))}
        </div>
      </section>
    </div>
  );
}

/* 分量显示：统一成瑞典小数逗号并去掉多余的零（"0.500"→"0,5"）；缩放时按比例换算 */
function sc(q: string, factor: number) {
  const m = String(q).match(/^(\d+(?:[.,]\d+)?)(.*)$/);
  if (!m) return q;
  const num = parseFloat(m[1].replace(',', '.'));
  if (!Number.isFinite(num)) return q;
  const scaled = num * factor;
  let out: string;
  if (Math.abs(scaled - Math.round(scaled)) < 1e-9) out = String(Math.round(scaled));
  else {
    const digits = scaled < 1 ? 3 : scaled < 10 ? 2 : 1;
    out = scaled.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
    if (out.includes('.')) out = out.replace('.', ',');
  }
  return out + m[2];
}
