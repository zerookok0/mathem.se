import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { catalog, useCatalog } from '../lib/catalog';

const FALLBACK: Record<string, { title: string; text: string }> = {
  cookies: {
    title: 'Cookies och integritet',
    text: `Vi använder cookies och annan teknik för att samla in beteendedata så att vi kan anpassa din upplevelse och förbättra våra tjänster. Vi delar även information med tredjepartspartner inom marknadsföring för att visa relevant reklam för dig i andra kanaler.

Du kan ändra ditt samtycke när som helst under cookie-inställningarna i sidfoten.

Nödvändiga cookies krävs för att tjänsten ska fungera, till exempel inloggning och varukorg.`,
  },
  recept: {
    title: 'Recept',
    text: `Tusentals recept att klicka hem – och få alla ingredienser levererade hem till dörren samma dag.

Planera veckans middagar, spara favoriter och lägg hela receptet i varukorgen med ett klick.`,
  },
};

export function InfoPage({ slug: forced }: { slug?: string }) {
  const params = useParams();
  const slug = forced || params.slug || '';
  const cat = useCatalog();
  const entry = (cat.legal || []).find((l: any) => l.slug === slug);
  const [text, setText] = useState<string>(entry && (entry as any).inline ? (entry as any).inline : '');

  useEffect(() => {
    if (!entry) { setText(''); return; }
    if ((entry as any).inline) { setText((entry as any).inline); return; }
    fetch(`/data/legal/${(entry as any).file}`)
      .then(r => (r.ok ? r.text() : ''))
      .then(setText)
      .catch(() => setText(''));
  }, [slug]);

  const fall = FALLBACK[slug];
  const title = entry?.title || (fall && fall.title) || slug;
  const body = text || (fall && fall.text) || '';

  return (
    <div className="container rich">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>{title}</span></nav>
      <h1>{title}</h1>
      {body ? (
        <div className="rich__body">{body}</div>
      ) : (
        <p style={{ color: 'var(--color-semantic-text-subdued)' }}>
          Texten för den här sidan kunde inte laddas. <Link to="/info/kundtjanst/">Kontakta kundservice</Link> om du behöver hjälp.
        </p>
      )}
      <p style={{ marginTop: 16, fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>
        Texten är hämtad från mathem.se och visas här som referens.
      </p>
    </div>
  );
}
