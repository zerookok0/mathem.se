import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMeta, resolveHref } from '../lib/catalog';

/**
 * 内容页（条款 / 关于 / 客服 / 礼品卡 / 企业 …）
 *
 * 数据来自 tools/crawl/21-pages-content.cjs：只取原站 <main id="main-content"> 内的结构化块
 * （标题 / 段落 / 列表 / 图片 + CTA），已经剔除导航与页脚碎片（"Gå vidare till huvudinnehåll"、
 * "Sök"、"Stäng"、"Logga in"、"Skapa konto" 等）。不再直接输出抓来的纯文本。
 */
interface Block { type: 'h' | 'p' | 'ul' | 'img'; level?: number; text?: string; items?: string[]; src?: string; local?: string; alt?: string }
interface PageDoc { slug: string; url?: string; title?: string; blocks: Block[]; ctas?: { text: string | null; href: string }[] }



export function InfoPage({ slug: forced }: { slug?: string }) {
  const params = useParams();
  const slug = forced || params.slug || '';
  const cat = useMeta();
  const [doc, setDoc] = useState<PageDoc | null>(null);
  const [legacy, setLegacy] = useState<string>('');
  const [failed, setFailed] = useState(false);
  const [needLegalFallback, setNeedLegalFallback] = useState(false);

  /* ① 只按 slug 抓结构化正文（不依赖 catalog，避免 catalog 到位时重跑导致
        「加载态 → 内容 → 加载态」来回抖 —— 实测 CLS 会到 0.7） */
  useEffect(() => {
    let alive = true;
    setDoc(null); setLegacy(''); setFailed(false); setNeedLegalFallback(false);
    fetch(`/data/pages/${slug}.json`)
      .then(r => (r.ok ? r.json() : null))
      .then((d: PageDoc | null) => {
        if (!alive) return;
        if (d && d.blocks && d.blocks.length) setDoc(d);
        else setNeedLegalFallback(true);
      })
      .catch(() => { if (alive) setNeedLegalFallback(true); });
    return () => { alive = false; };
  }, [slug]);

  /* ② 没有结构化页时才回退到旧的长文 txt（依赖 catalog 的 legal 列表，但不重置已有内容） */
  const entry = (cat.legal || []).find((l: any) => l.slug === slug) as any;
  useEffect(() => {
    if (!needLegalFallback) return;
    let alive = true;
    if (!entry) return;                                  // 等 catalog
    if (entry.inline) { setLegacy(entry.inline); return; }
    if (!entry.file) { setFailed(true); return; }
    fetch(`/data/legal/${entry.file}`)
      .then(r => (r.ok ? r.text() : ''))
      .then(t => { if (!alive) return; t ? setLegacy(t) : setFailed(true); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [needLegalFallback, entry && entry.file, entry && entry.inline]);

  const title = doc?.title || entry?.title || slug;

  return (
    <div className="container rich">
      <nav className="crumbs" aria-label="Brödsmulor"><Link to="/">Hem</Link><span>/</span><span>{title}</span></nav>
      <h1>{title}</h1>

      {doc ? (
        <div className="rich__body">
          {doc.blocks.map((b, i) => {
            if (b.type === 'h') {
              if ((b.level || 2) <= 1) return null;               // h1 已在上面渲染
              return (b.level === 2 || b.level === 3)
                ? <h2 key={i} className="rich__h2">{b.text}</h2>
                : <h3 key={i} className="rich__h3">{b.text}</h3>;
            }
            if (b.type === 'ul' && b.items && b.items.length) {
              return <ul key={i} className="rich__ul">{b.items.map((it, j) => <li key={j}>{it}</li>)}</ul>;
            }
            if (b.type === 'img' && (b.local || b.src)) {
              return <img key={i} src={b.local || b.src} alt={b.alt || ''} loading="lazy" className="rich__img" />;
            }
            return b.text ? <p key={i} className="rich__p">{b.text}</p> : null;
          })}

          {!!(doc.ctas || []).length && (
            <div className="row gap-3" style={{ flexWrap: 'wrap', marginTop: 24 }}>
              {(doc.ctas || []).filter(c => c.text).slice(0, 4).map((c, i) => (
                <Link key={i} className={'btn ' + (i === 0 ? 'btn--primary' : 'btn--secondary')} to={resolveHref(c.href)}>{c.text}</Link>
              ))}
            </div>
          )}
        </div>
      ) : legacy ? (
        <div className="rich__body">{legacy.split(/\n{2,}/).map((par, i) => <p key={i} className="rich__p">{par.replace(/\s+/g, ' ').trim()}</p>)}</div>
      ) : failed ? (
        <p style={{ color: 'var(--color-semantic-text-subdued)' }}>
          Innehållet kunde inte laddas. <Link to="/info/kundtjanst/">Kontakta kundservice</Link> om du behöver hjälp.
        </p>
      ) : (
        /* 加载态占位要足够高：内容页正文很长，若占位太矮，正文到位时会把页脚从首屏内推到下方，
           实测会产生 CLS 0.13。占位 200vh 让页脚一开始就在首屏之外，之后移动就不计入 CLS。 */
        <div className="rich__body rich__body--loading">
          {Array.from({ length: 14 }).map((_, i) => <div key={i} className="skeleton" style={{ height: i % 5 === 0 ? 24 : 18, margin: '14px 0', width: i % 5 === 0 ? '45%' : '100%' }} />)}
        </div>
      )}
    </div>
  );
}
