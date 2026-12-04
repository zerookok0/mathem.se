import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Header';
import { IconTruck, IconClock, IconShield, IconLeaf, IconBox, IconGift, IconMapPin } from './Icons';

const COLS = [
  {
    title: 'Handla', links: [
      { t: 'Alla varor', to: '/products/' },
      { t: 'Extrapriser', to: '/products/discounts/' },
      { t: 'Nyheter', to: '/products/news/' },
      { t: 'Recept', to: '/recipes/' },
      { t: 'Köp presentkort', to: '/presentkort/' },
      { t: 'För företag', to: '/foretag/' },
      { t: 'Kategorier', to: '/categories/' },
    ],
  },
  {
    title: 'Inspiration', links: [
      { t: 'Inspiration', to: '/inspiration/' },
      { t: 'Jul', to: '/categories/1130-jul/' },
      { t: 'Prismatch', to: '/categories/911-prismatch/' },
      { t: 'Vår delikatessdisk', to: '/categories/1231-var-delikatessdisk/' },
      { t: 'Lokala favoriter', to: '/categories/1197-lokala-favoriter/' },
      { t: 'Nytt hos oss', to: '/categories/940-nytt-hos-oss/' },
    ],
  },
  {
    title: 'Vanliga frågor och svar', links: [
      { t: 'Så handlar du', to: '/info/handla-pa-mathem/' },
      { t: 'Hemleverans', to: '/info/hemleverans/' },
      { t: 'Färskvarugaranti', to: '/info/farskvarugaranti/' },
      { t: 'Kontakta oss', to: '/info/kundtjanst/' },
      { t: 'Kundservice', to: '/info/kundtjanst/' },
      { t: 'För leverantörer', to: '/info/leverantorsinformation/' },
    ],
  },
  {
    title: 'Mathem', links: [
      { t: 'Om Mathem', to: '/info/om-mathem/' },
      { t: 'Försäljnings- och användarvillkor', to: '/villkor/' },
      { t: 'Tillgänglighetsredogörelse', to: '/tillganglighet/' },
      { t: 'GDPR', to: '/gdpr/' },
      { t: 'Logga in', to: '/login/' },
      { t: 'Skapa konto', to: '/register/' },
    ],
  },
];

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__cols">
          {COLS.map(c => (
            <div key={c.title}>
              <h4>{c.title}</h4>
              {c.links.map(l => <Link key={l.t + l.to} to={l.to}>{l.t}</Link>)}
            </div>
          ))}
        </div>
        <div className="row gap-6" style={{ flexWrap: 'wrap', paddingBottom: 24, fontSize: 13 }}>
          <span className="row gap-2"><IconShield size={18} /> Garanterat fräscht</span>
          <span className="row gap-2"><IconTruck size={18} /> Hemleverans samma dag</span>
          <span className="row gap-2"><IconClock size={18} /> Boka leveranstid</span>
          <span className="row gap-2"><IconLeaf size={18} /> Schyssta leveranser</span>
          <span className="row gap-2"><IconBox size={18} /> Billig och bra mat i låda</span>
          <span className="row gap-2"><IconGift size={18} /> Panta hemifrån</span>
          <span className="row gap-2"><IconMapPin size={18} /> Levererar i hela Sverige</span>
        </div>
        <div className="row gap-4" style={{ paddingBottom: 24, flexWrap: 'wrap', alignItems: 'center' }}>
          <Logo height={26} />
          <div className="pay-icons">
            <span>VISA</span><span>Mastercard</span><span>Amex</span><span>Klarna</span><span>Swish</span>
          </div>
          <span style={{ fontSize: 12, color: 'var(--color-semantic-text-interactive-footer)' }}>Betalning hanteras i kassan</span>
        </div>
      </div>
      <div className="footer__bottom">
        <div className="container row" style={{ justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <span>© {new Date().getFullYear()} Mathem</span>
          <span className="footer__bottom-links">
            <Link to="/villkor/">Försäljnings- och användarvillkor</Link>
            <Link to="/tillganglighet/">Tillgänglighetsredogörelse</Link>
            <Link to="/gdpr/">GDPR</Link>
            <Link to="/cookies/">Hantera cookies</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
