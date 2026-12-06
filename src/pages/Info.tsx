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

  useEffect(() => {
    let alive = true;
    setDoc(null); setLegacy(''); setFailed(false);
    fetch(`/data/pages/${slug}.json`)
      .then(r => (r.ok ? r.json() : null))
      .then((d: PageDoc | null) => {
        if (!alive) return;
        if (d && d.blocks && d.blocks.length) { setDoc(d); return; }
        // 没有结构化内容时退回旧的长文 txt（例如未抓取的页面）
        const entry = (cat.legal || []).find((l: any) => l.slug === slug);
        if (entry && (entry as any).inline) { setLegacy((entry as any).inline); return; }
        if (entry && (entry as any).file) {
          fetch(`/data/legal/${(entry as any).file}`).then(r => (r.ok ? r.text() : '')).then(t => { if (alive) t ? setLegacy(t) : setFailed(true); }).catch(() => alive && setFailed(true));
          return;
        }
        setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [slug, (cat.legal || []).length]);

  const title = doc?.title || ((cat.legal || []).find((l: any) => l.slug === slug) as any)?.title || slug;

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
        <div className="rich__body">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 18, margin: '10px 0', width: i === 0 ? '60%' : '100%' }} />)}
        </div>
      )}
    </div>
  );
}
