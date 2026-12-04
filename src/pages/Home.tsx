import React from 'react';
import { Link } from 'react-router-dom';
import { HeroCarousel, Carousel } from '../components/Carousel';
import { ProductTile } from '../components/ProductTile';
import { ProductGrid } from '../components/ProductTile';
import { IconChevronRight, IconTruck, IconClock, IconShield, IconBox, IconLeaf, IconGift, IconTag } from '../components/Icons';
import { catalog, useMeta, byId, categoryById, categoryUrl, departments, childrenOf, ProductSummary, recipeUrl, unpackRows, loadIndex } from '../lib/catalog';
import { IconClock, IconTag } from '../components/Icons';

function Section({ title, uri, children, linkLabel = 'Visa alla' }: { title: string; uri?: string; children: React.ReactNode; linkLabel?: string }) {
  return (
    <section className="section">
      <div className="container">
        <div className="section__head">
          <h2 className="section__title">{title}</h2>
          {uri && <Link className="section__link row gap-1" to={uri}>{linkLabel} <IconChevronRight size={16} /></Link>}
        </div>
        {children}
      </div>
    </section>
  );
}

function PromoStrip({ title, sub, href, cta, bg }: { title: string; sub: string; href: string; cta: string; bg: string }) {
  return (
    <div className="container" style={{ margin: '24px auto' }}>
      <div style={{ background: bg, borderRadius: 16, padding: 24, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ maxWidth: 620 }}>
          <h3 style={{ marginBottom: 4 }}>{title}</h3>
          <p style={{ margin: 0, color: 'var(--color-semantic-text-subdued)' }}>{sub}</p>
        </div>
        <Link className="btn btn--secondary" to={href}>{cta}</Link>
      </div>
    </div>
  );
}

/** 数据到达前的等高骨架：尺寸与真实内容一致，避免布局跳变（CLS） */
function HomeSkeleton({ deps }: { deps: number }) {
  return (
    <>
      <div className="container" style={{ marginTop: 16 }}>
        <div className="skeleton" style={{ aspectRatio: '16 / 6', borderRadius: 'var(--border-radius-medium)' }} />
      </div>
      <section className="section">
        <div className="container">
          <div className="section__head"><h2 className="section__title" style={{ visibility: 'hidden' }}>Kategorier</h2></div>
          <div className="tiles-cats">
            {Array.from({ length: Math.max(deps, 16) }).map((_, i) => (
              <div key={i} className="cat-tile">
                <div className="skeleton" style={{ width: '100%', aspectRatio: '1/1', borderRadius: 'var(--border-radius-small-medium)' }} />
                <div className="skeleton" style={{ width: '80%', height: 12 }} />
              </div>
            ))}
          </div>
        </div>
      </section>
      {[0, 1, 2].map(s => (
        <section className="section" key={s}>
          <div className="container">
            <div className="section__head"><h2 className="section__title" style={{ visibility: 'hidden' }}>…</h2></div>
            <div className="grid-products">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i}>
                  <div className="skeleton" style={{ width: '100%', aspectRatio: '1/1', borderRadius: 'var(--border-radius-small-medium)' }} />
                  <div className="skeleton" style={{ width: '90%', height: 12, marginTop: 8 }} />
                  <div className="skeleton" style={{ width: '50%', height: 12, marginTop: 6 }} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
    </>
  );
}

export function Home() {
  const cat = useMeta();

  // 首页商品摘要来自 catalog.json 内嵌的 homeProducts（不拉 index-light.json）
  const homeProducts: ProductSummary[] = unpackRows((cat as any).homeProducts || []);

  const hero = cat.hero || [];
  const deps = departments().filter(d => d.productCount > 0).slice(0, 16);
  const blocks = (cat.homeBlocks || []).filter(b => b.ids.length);

  // 元数据还没到时先渲染等高骨架（避免内容出现时整页下沉）
  const metaReady = !!(cat.categories && cat.categories.length);
  if (!metaReady) {
    return (
      <>
        <div style={{ background: 'var(--color-semantic-surface-brand-lavendel)' }}>
          <div className="container row gap-2" style={{ padding: '8px 0', fontSize: 14, justifyContent: 'center', textAlign: 'center', color: 'var(--color-semantic-text-spotlight)' }}>
            🎉 <strong>Nya kunder får gratis leverans i 3 månader.</strong> Så länge du handlar varannan vecka eller oftare.
          </div>
        </div>
        <HomeSkeleton deps={16} />
      </>
    );
  }

  const pick = (ids: number[], n = 24): ProductSummary[] => {
    const map = new Map(homeProducts.map(p => [p.id, p]));
    const out: ProductSummary[] = [];
    for (const id of ids) { const p = map.get(id); if (p) out.push(p); if (out.length >= n) break; }
    // 内嵌列表里没有的（例如某部门首屏之外的），退回本地索引（此时索引可能已被别的页面加载）
    if (!out.length) return byId(ids, n);
    return out;
  };

  const deals = pick(blocks.find(b => b.title === 'Extrapris')?.ids || [], 24);
  const news = pick(blocks.find(b => b.title === 'Nyheter!')?.ids || [], 24);
  const popular = pick(blocks.find(b => b.title === 'Populära varor')?.ids || [], 24);

  const departmentSections = deps.slice(0, 8).map(d => ({
    dept: d,
    products: homeProducts.filter(p => p.cats.some(c => c === d.id) || p.cats.some(c => categoryById(c)?.chain?.includes(d.id))).slice(0, 24),
  }));

  /* 首页食谱只用 catalog 里自带的那 12 条（避免首页加载 3.4MB 的完整 recipes.json） */
  const recipes = ((cat as any).homeRecipes || []).map((r: any) => ({
    id: r.id, slug: r.slug, url: r.url, title: r.title, image: r.image,
    difficulty: r.difficulty, totalDuration: r.totalDuration, cookingDuration: r.cookingDuration,
    lead: '', provider: null, portions: null, likeCount: null, tags: [],
  }));

  return (
    <>
      <h1 className="sr-only">Handla mat online i din matbutik – hemleverans samma dag</h1>

      {/* 顶部通知条 */}
      <div style={{ background: 'var(--color-semantic-surface-brand-lavendel)', color: 'var(--color-semantic-text-spotlight)' }}>
        <div className="container row gap-2" style={{ padding: '8px 0', fontSize: 14, justifyContent: 'center', textAlign: 'center' }}>
          🎉 <strong>Nya kunder får gratis leverans i 3 månader.</strong> Så länge du handlar varannan vecka eller oftare.
        </div>
      </div>

      <div className="container" style={{ marginTop: 16 }}>
        {hero.length > 0 && <HeroCarousel slides={hero} />}
      </div>

      {/* 分类磁贴 */}
      <section className="section">
        <div className="container">
          <div className="section__head">
            <h2 className="section__title">Kategorier</h2>
            <Link className="section__link" to="/categories/">Se alla kategorier</Link>
          </div>
          <div className="tiles-cats">
            {deps.map(d => (
              <Link key={d.id} to={categoryUrl(d)} className="cat-tile">
                <span className="cat-tile__img" style={{ background: 'var(--color-semantic-surface-brand-lavendel)', display: 'grid', placeItems: 'center', fontFamily: 'ABCGintoNord', fontSize: 22, color: 'var(--color-semantic-text-spotlight)' }}>
                  {initials(d.name)}
                </span>
                <span className="cat-tile__label">{d.name}</span>
                <span style={{ fontSize: 11, color: 'var(--color-semantic-text-subdued)' }}>{d.productCount} varor</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 每日特价 */}
      {!!deals.length && (
        <Section title="Ny deal varje dag fram till jul" uri="/products/discounts/" linkLabel="Fynda nu">
          <Carousel>
            {deals.map(p => <ProductTile key={p.id} p={p} source="home-deals" compact />)}
          </Carousel>
        </Section>
      )}

      <PromoStrip
        title="Allt du kan behöva finns ett klick bort"
        sub="Här hittar du allt du kan köpa i den fysiska matbutiken, men utan labyrinter, köer och blodsockerfall."
        href="/products/"
        cta="Utforska sortimentet"
        bg="var(--color-semantic-surface-brand-banana)"
      />

      {/* 促销磁贴 */}
      <section className="section">
        <div className="container">
          <div className="grid-promo">
            {[
              { t: 'Julfeeling i butiken', s: 'Skippa julrushen, köerna och bångstyriga kundvagnar. Slå dig ner och få julen till dörren istället.', href: '/categories/1130-jul/', bg: 'var(--color-semantic-surface-spotlight-default)' },
              { t: 'Vår delikatessdisk', s: 'Duka upp för myskväll med extra god ost- och charkbricka. Klicka hem dina favoriter här.', href: '/categories/1231-var-delikatessdisk/', bg: 'var(--color-semantic-surface-brand-daikon)' },
              { t: 'Prismatch med garanti', s: 'Här får du samma varor till samma lägsta pris som i matbutiken. Men utan att gå till matbutiken.', href: '/categories/911-prismatch/', bg: 'var(--color-semantic-surface-warning-subdued)' },
              { t: 'Frukt- & grönt hyllan', s: 'Inte en klämd avokado så långt ögat kan nå. Vi kör hem den fräschaste frukten och grönsakerna.', href: '/categories/1-frukt-gront/', bg: 'var(--color-semantic-surface-brand-lettuce)' },
            ].map(x => (
              <Link key={x.t} to={x.href} className="promo-tile" style={{ background: x.bg }}>
                <h3>{x.t}</h3>
                <p>{x.s}</p>
                <span className="btn btn--secondary btn--sm">Handla nu</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {!!news.length && (
        <Section title="Nyheter!" uri="/products/news/">
          <Carousel>{news.map(p => <ProductTile key={p.id} p={p} source="home-new" compact />)}</Carousel>
        </Section>
      )}

      {!!popular.length && (
        <Section title="Populära varor" uri="/products/">
          <ProductGrid products={popular.slice(0, 10)} source="home-popular" />
        </Section>
      )}

      {departmentSections.map(({ dept, products }) => (
        products.length ? (
          <Section key={dept.id} title={dept.name} uri={categoryUrl(dept)}>
            <Carousel>{products.map(p => <ProductTile key={p.id} p={p} source={'home-' + dept.slug} compact />)}</Carousel>
          </Section>
        ) : null
      ))}

      <PromoStrip
        title="Planera veckans middagar"
        sub="Tusentals recept att klicka hem – och få alla ingredienser levererade samma dag."
        href="/recipes/"
        cta="Se alla recept"
        bg="var(--color-semantic-surface-brand-blue-squash)"
      />

      {!!recipes.length && (
        <Section title="Veckans middagar" uri="/recipes/" linkLabel="Alla recept">
          <div className="grid-recipes">
            {recipes.slice(0, 8).map(r => (
              <Link key={r.id} to={recipeUrl(r)} className="recipe-card">
                <span className="recipe-card__media">
                  {r.image ? <img src={r.image} alt={r.title} loading="lazy" /> : <span className="recipe-card__ph">🍳</span>}
                </span>
                <span className="recipe-card__body">
                  <span className="recipe-card__title">{r.title}</span>
                  <span className="recipe-card__meta">
                    {r.totalDuration || r.cookingDuration ? <span className="row gap-1"><IconClock size={14} />{r.totalDuration || r.cookingDuration}</span> : null}
                    {r.difficulty ? <span className="row gap-1"><IconTag size={14} />{r.difficulty}</span> : null}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <section className="section">
        <div className="container">
          <div className="grid-promo grid-promo--2">
            <div className="promo-tile" style={{ background: 'var(--color-semantic-surface-dark)', color: '#fff' }}>
              <h3>Handla till jobbet</h3>
              <p style={{ color: 'rgba(255,255,255,.85)' }}>Få gratis leverans i tre månader när du blir kund och handlar minst varannan vecka.</p>
              <Link className="btn btn--primary btn--sm" to="/foretag/">Bli företagskund</Link>
            </div>
            <div className="promo-tile" style={{ background: 'var(--color-semantic-surface-spotlight-default)' }}>
              <h3>Redo för ett nytt sätt att handla?</h3>
              <p>Skapa konto och säg hejdå till din gamla matbutik nu. Vi kommer med allt du behöver.</p>
              <span className="row gap-2">
                <Link className="btn btn--primary btn--sm" to="/register/">Bli kund nu</Link>
                <Link className="btn btn--secondary btn--sm" to="/login/">Logga in</Link>
              </span>
            </div>
          </div>
        </div>
      </section>

      <Section title="Fler anledningar">
        <div className="grid-reasons">
          {[
            { i: <IconShield size={22} />, t: 'Garanterat fräscht', s: 'Vi garanterar alltid fräscha varor. De slipper dessutom ta omvägen genom butiken.' },
            { i: <IconGift size={22} />, t: 'Panta hemifrån', s: 'Beställ en pantpåse, fyll den och lämna till vår chaufför och få pantpengarna på Mathemkontot.' },
            { i: <IconBox size={22} />, t: 'Billig och bra mat i låda', s: 'Lådor skyddar dina varor och gör att vi kan leverera effektivare, och därför pressa priserna.' },
            { i: <IconLeaf size={22} />, t: 'Schyssta leveranser', s: 'Boka en leverans som passar dig. Välj efter bästa tid, lägsta pris eller snällast mot klimatet.' },
          ].map(r => (
            <div key={r.t} className="card-box">
              <div className="card-box__body stack gap-2">
                <span style={{ color: 'var(--color-semantic-text-spotlight)' }}>{r.i}</span>
                <strong>{r.t}</strong>
                <span style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)' }}>{r.s}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

function initials(name: string) {
  const stop = ['och', '&', 'med'];
  const words = name.split(/[\s,&]+/).filter(w => w && !stop.includes(w.toLowerCase()));
  return (words[0]?.[0] || '?').toUpperCase() + (words[1]?.[0]?.toUpperCase() || '');
}
