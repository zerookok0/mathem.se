/**
 * 首页 —— 严格照原站真实模块顺序与结构（2026-12-05 实测，非臆造）：
 *   ① hero（12 栏 5/7 分栏：左 h1 + 正文 + 大按钮；右 4:3 图，不轮播、无箭头）
 *   ② Extrapris（h2 + "Utforska vårt sortiment"；横向商品行网格）
 *   ③ Allt du kan behöva finns ett klick bort（4 张图片卡 + "Se alla kategorier"）
 *   ④ Planera veckans middagar（食谱行）
 *   ⑤ Handla till jobbet…（同 ① 的 5/7 分栏）
 *   ⑥ Redo för ett nytt sätt att handla?（通栏背景图 + 两个按钮）
 *   ⑦ Fler anledningar（4 条 + "Vanliga frågor"）
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useMeta, categoryById, categoryUrl, unpackRows, ProductSummary, Recipe, resolveHref } from '../lib/catalog';
import { ProductRowGrid } from '../components/ProductRow';
import { RecipeCard } from './Recipes';
import { IconChevronRight, IconTag, IconShield, IconTruck, IconGift, IconClock } from '../components/Icons';

/* Fler anledningar 的 4 个图标（各对应一条卖点，此前 4 项复用了同一个价格标签图标） */
const FLER_ICONS = [<IconShield key='s' size={20} />, <IconGift key='g' size={20} />, <IconTag key='t' size={20} />, <IconTruck key='k' size={20} />];

type Mods = any;



/* ---------------- ①⑤ hero / 求职：12 栏 5 / 7 分栏 ---------------- */
function Split({ m, variant }: { m: any; variant: 'hero' | 'job' }) {
  if (!m) return null;
  const title = React.createElement(m.headingTag === 'h2' ? 'h2' : 'h1', { className: 'split__title' }, m.heading);
  const imgs: any[] = m.images || [];
  const sm = imgs.find(i => i.use === 'sm') || imgs[0];
  const lg = imgs.find(i => i.use === 'lg') || imgs[imgs.length - 1];
  return (
    <div className={variant === 'hero' ? 'split' : 'split'}>
      <div className="split__text">
        {title}
        {!!(m.texts && m.texts[0]) && <p className="split__lead">{m.texts[0]}</p>}
        {m.ctaText && (
          <Link className="btn btn--primary btn--lg split__cta" to={resolveHref(m.ctaHref, '/products/')}>{m.ctaText}</Link>
        )}
      </div>
      <div>
        {sm && sm.src && <div className="split__img split__img--sm"><img src={sm.src} alt={sm.alt || ''} width={963} height={541} /></div>}
        {lg && lg.src && <div className="split__img split__img--lg"><img src={lg.src} alt={lg.alt || ''} width={1243} height={794} /></div>}
      </div>
    </div>
  );
}

export function Home() {
  const cat = useMeta();
  const hm: Mods = (cat as any).homeModules || {};
  const deals: ProductSummary[] = unpackRows((cat as any).homeDeals || []);
  // 首页「40 % rabatt」专区（= 原价 6 折）：运营指定的 11 件商品
  const six: ProductSummary[] = unpackRows((cat as any).homeSix || []);
  const recipes: Recipe[] = ((cat as any).homeRecipes || []).map((r: any) => ({
    id: r.id, slug: r.slug, url: r.url, title: r.title, image: r.image,
    difficulty: r.difficulty, totalDuration: r.totalDuration, cookingDuration: r.cookingDuration,
    lead: '', provider: null, portions: null, likeCount: null, tags: [],
  }));

  const ready = !!(cat.categories && cat.categories.length);
  if (!ready) return <HomeSkeleton />;

  return (
    <>
      {/* 顶部通知条（原站有这条 lettuce 底色通知） */}
      <div className="noticebar">
        <div className="container noticebar__inner">
          🎉 <strong>Nya kunder får gratis leverans i 3 månader.</strong> Så länge du handlar varannan vecka eller oftare.
        </div>
      </div>

      <div className="container">
        {/* ① hero */}
        <div className="mod" style={{ marginTop: 24 }}>
          <Split m={hm.hero} variant="hero" />
        </div>

        {/* ② Extrapris */}
        {!!deals.length && (
          <section className="mod">
            <div className="sec-head">
              <Link to="/products/discounts/"><h2 className="sec-title">Extrapris</h2></Link>
              <Link className="sec-link" to="/products/">Utforska vårt sortiment <IconChevronRight size={16} /></Link>
            </div>
            <ProductRowGrid products={deals.slice(0, 36)} columns={3} />
          </section>
        )}

        {/* ②b 「40 % rabatt」专区（原价 6 折）：沿用原站同一套模块样式与配色（sec-head + 行卡网格） */}
        {!!six.length && (
          <section className="mod">
            <div className="sec-head">
              <Link to="/products/discounts/"><h2 className="sec-title">40 % rabatt</h2></Link>
              <Link className="sec-link" to="/products/discounts/">Se alla fynd <IconChevronRight size={16} /></Link>
            </div>
            <p className="split__lead" style={{ margin: '0 0 12px' }}>Vi har sänkt priset till 60 % av ordinarie pris — du betalar alltså 6 av 10.</p>
            <ProductRowGrid products={six} columns={3} showPercent />
          </section>
        )}

        {/* ③ Allt du kan behöva… */}
        {hm.allt && (
          <section className="mod">
            <h2 className="sec-title sec-title--lg">{hm.allt.heading}</h2>
            {!!(hm.allt.texts && hm.allt.texts[0]) && <p className="split__lead" style={{ marginTop: 8 }}>{hm.allt.texts[0]}</p>}
            <div className="allt-grid">
              {(hm.allt.cards || []).map((c: any, i: number) => (
                <Link key={i} className="allt-card" to={resolveHref(c.href, '/products/')}>
                  {c.image && <img src={c.image} alt={c.alt || c.title || ''} width={258} height={194} loading="lazy" />}
                  <div className="allt-card__body">
                    <h3 className="allt-card__title">{c.title}</h3>
                    {c.text && <p className="allt-card__text">{c.text}</p>}
                  </div>
                </Link>
              ))}
            </div>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link className="btn btn--secondary" to="/categories/">Se alla kategorier</Link>
            </div>
          </section>
        )}

        {/* ④ Planera veckans middagar */}
        {!!recipes.length && (
          <section className="mod">
            <div className="sec-head">
              <h2 className="sec-title">Planera veckans middagar</h2>
              <Link className="sec-link" to="/recipes/">Alla recept <IconChevronRight size={16} /></Link>
            </div>
            <div className="grid-recipes">
              {recipes.slice(0, 8).map(r => <RecipeCard key={r.id} r={r} />)}
            </div>
          </section>
        )}

        {/* ⑤ 求职活动 */}
        {hm.job && <section className="mod"><Split m={hm.job} variant="job" /></section>}

        {/* ⑥ Redo för ett nytt sätt att handla? */}
        {hm.redo && (
          <section className="redo">
            {hm.redo.image && <img className="redo__bg" src={hm.redo.image} alt="" loading="lazy" />}
            <div className="redo__inner">
              <h2 className="redo__title">{hm.redo.heading}</h2>
              {!!(hm.redo.texts && hm.redo.texts[0]) && <p className="redo__lead">{hm.redo.texts[0]}</p>}
              <div className="redo__ctas">
                {(hm.redo.ctas || []).slice(0, 2).map((c: any, i: number) => (
                  <Link key={i} className={'btn ' + (i === 0 ? 'btn--primary' : 'btn--secondary')} to={resolveHref(c.href, '/register/')}>{c.text}</Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ⑦ Fler anledningar */}
      {hm.fler && (
        <section className="container mod">
          <div className="sec-head">
            <h2 className="sec-title sec-title--lg">{hm.fler.heading}</h2>
            <Link className="sec-link" to={resolveHref(hm.fler.cta && hm.fler.cta.href, '/info/kundtjanst/')}>{hm.fler.cta && hm.fler.cta.text}</Link>
          </div>
          <div className="fler-grid">
            {(hm.fler.items || []).map((it: any, i: number) => (
              <div key={i} className="fler-item">
                <span className="fler-item__icon">{FLER_ICONS[i % FLER_ICONS.length]}</span>
                <h3 className="fler-item__title">{it.title}</h3>
                <p className="fler-item__text">{it.text}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/* 数据未就绪时的等高骨架（结构照真实模块，避免布局跳变） */
function HomeSkeleton() {
  return (
    <>
      <div className="noticebar"><div className="container noticebar__inner">🎉 <strong>Nya kunder får gratis leverans i 3 månader.</strong> Så länge du handlar varannan vecka eller oftare.</div></div>
      <div className="container">
        <div className="mod" style={{ marginTop: 24 }}>
          <div className="split">
            <div className="split__text">
              <div className="skeleton" style={{ width: '80%', height: 41 }} />
              <div className="skeleton" style={{ width: '100%', height: 20 }} />
              <div className="skeleton" style={{ width: 109, height: 48, borderRadius: 99 }} />
            </div>
            <div className="skeleton" style={{ width: '100%', aspectRatio: '4 / 3', borderRadius: 16 }} />
          </div>
        </div>
        <section className="mod">
          <div className="skeleton" style={{ width: 140, height: 28, marginBottom: 12 }} />
          <div className="prow-grid">
            {Array.from({ length: 9 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 16 }} />)}
          </div>
        </section>
      </div>
    </>
  );
}
