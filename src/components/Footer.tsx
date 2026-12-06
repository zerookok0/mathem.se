import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Header';
import { IconTruck, IconClock, IconShield, IconLeaf, IconBox, IconGift, IconMapPin, IconClose } from './Icons';

/* 原站页脚结构（2026-12 实测）：4 列链接 + App 徽章 + 支付图标 + 认证徽章 + Karriär/Press/MCP。
   图标全部本地化（零外链）。 */
const COLS = [
  {
    title: 'Handla',
    links: [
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
    title: 'Inspiration',
    links: [
      { t: 'Inspiration', to: '/inspiration/' },
      { t: 'Jul', to: '/categories/1130-jul/' },
      { t: 'Prismatch', to: '/categories/911-prismatch/' },
      { t: 'Vår delikatessdisk', to: '/categories/1231-var-delikatessdisk/' },
      { t: 'Lokala favoriter', to: '/categories/1197-lokala-favoriter/' },
      { t: 'Nytt hos oss', to: '/categories/940-nytt-hos-oss/' },
    ],
  },
  {
    title: 'Vanliga frågor och svar',
    links: [
      { t: 'Så handlar du', to: '/info/handla-pa-mathem/' },
      { t: 'Hemleverans', to: '/info/hemleverans/' },
      { t: 'Färskvarugaranti', to: '/info/farskvarugaranti/' },
      { t: 'Kundservice', to: '/info/kundtjanst/' },
      { t: 'För leverantörer', to: '/info/leverantorsinformation/' },
      { t: 'Om Mathem', to: '/info/om-mathem/' },
    ],
  },
  {
    title: 'Mathem',
    links: [
      { t: 'Karriär', to: '/info/om-mathem/' },
      { t: 'Press', to: '/info/om-mathem/' },
      { t: 'MCP', to: '/info/om-mathem/' },
      { t: 'Ladda ner appen', to: '/info/app/' },
      { t: 'Försäljnings- och användarvillkor', to: '/villkor/' },
      { t: 'Tillgänglighetsredogörelse', to: '/tillganglighet/' },
      { t: 'GDPR', to: '/gdpr/' },
    ],
  },
];

/* 页脚图片（原站同款，已镜像到 public/img） */
const IMG = {
  appStore: '/img/34cbdc9901994356.webp',
  googlePlay: '/img/32bebe9276ddd8ea.webp',
  klarna: '/img/f843438527e73edd.webp',
  visa: '/img/fd0894a758eeb06c.webp',
  mastercard: '/img/58d7b47f8eb4d385.webp',
  amex: '/img/2603c77830792d18.webp',
  trygg: '/img/20aa3d3c4fee24fe.webp',
};

export function Footer() {
  const [cookieOpen, setCookieOpen] = useState(false);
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
          {/* App 栏（原站右列：两个应用商店徽章 + 认证徽章） */}
          <div className="footer__apps">
            <h4>Hämta appen</h4>
            <div className="footer__badges">
              <a href="/info/app/" aria-label="Hämta i App Store"><img src={IMG.appStore} alt="Hämta i App Store" width={135} height={39} loading="lazy" /></a>
              <a href="/info/app/" aria-label="Ladda ner på Google Play"><img src={IMG.googlePlay} alt="Ladda ner på Google Play" width={135} height={39} loading="lazy" /></a>
            </div>
            <img className="footer__trygg" src={IMG.trygg} alt="På den här webbplatsen sker webbföretag – certifierad e-handel" width={55} height={46} loading="lazy" />
          </div>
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

        <div className="row gap-4 footer__payrow">
          <Logo height={26} />
          <div className="pay-icons" aria-label="Betalsätt">
            <img src={IMG.klarna} alt="Klarna" width={35} height={26} loading="lazy" />
            <img src={IMG.visa} alt="Visa" width={35} height={26} loading="lazy" />
            <img src={IMG.mastercard} alt="Mastercard" width={35} height={26} loading="lazy" />
            <img src={IMG.amex} alt="American Express" width={35} height={26} loading="lazy" />
          </div>
          <span className="footer__paynote">Betalning hanteras i kassan · Swish</span>
        </div>
      </div>

      <div className="footer__bottom">
        <div className="container row" style={{ justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <span>© {new Date().getFullYear()} Mathem</span>
          <span className="footer__bottom-links">
            <Link to="/villkor/">Försäljnings- och användarvillkor</Link>
            <Link to="/tillganglighet/">Tillgänglighetsredogörelse</Link>
            <Link to="/gdpr/">GDPR</Link>
            {/* 原站这里是个 button（打开 cookie 设置弹窗），不是页面链接 */}
            <button type="button" className="footer__cookiebtn" onClick={() => setCookieOpen(true)}>Hantera cookies</button>
          </span>
        </div>
      </div>

      {cookieOpen && <CookieSettings onClose={() => setCookieOpen(false)} />}

      {/* 右下角客服悬浮按钮（原站是同色系橙色圆钮） */}
      <Link className="support-fab" to="/info/kundtjanst/" aria-label="Kontakta kundservice">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
          <path fill="currentColor" d="M12 3C6.98 3 2.9 6.58 2.9 11c0 2.62 1.5 4.95 3.83 6.42L6 21.5l3.9-1.7c.68.11 1.38.17 2.1.17 5.02 0 9.1-3.58 9.1-8S17.02 3 12 3Zm-3.2 6.6a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm6.4 0a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z" />
        </svg>
      </Link>
    </footer>
  );
}

/* ---------------- Cookie 设置弹窗（对应原站页脚那个 button） ---------------- */
const LS_COOKIES = 'mathem.cookies.v1';

function CookieSettings({ onClose }: { onClose: () => void }) {
  const [prefs, setPrefs] = useState<{ functional: boolean; analytics: boolean }>(() => {
    try { const raw = localStorage.getItem(LS_COOKIES); return raw ? JSON.parse(raw) : { functional: true, analytics: true }; }
    catch (e) { return { functional: true, analytics: true }; }
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const save = (p: { functional: boolean; analytics: boolean }) => {
    try { localStorage.setItem(LS_COOKIES, JSON.stringify(p)); } catch (e) { }
    onClose();
  };
  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="Cookieinställningar"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cookie-modal">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h2 className="section__title" style={{ fontSize: 22, margin: 0 }}>Cookieinställningar</h2>
          <button className="btn btn--icon" onClick={onClose} aria-label="Stäng"><IconClose /></button>
        </div>
        <p style={{ fontSize: 14, color: 'var(--color-semantic-text-subdued)', margin: '8px 0 16px' }}>
          Vi använder cookies för att webbplatsen ska fungera, för att förbättra upplevelsen och för marknadsföring.
          Läs mer i vår <Link to="/cookies/">cookiepolicy</Link>.
        </p>

        <div className="stack gap-3">
          <div className="cookie-row">
            <div>
              <strong>Nödvändiga cookies</strong>
              <div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Krävs för inloggning, varukorg och kassan. Kan inte stängas av.</div>
            </div>
            <span className="chip on" aria-disabled="true">Alltid på</span>
          </div>
          <div className="cookie-row">
            <div>
              <strong>Funktionella cookies</strong>
              <div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Kommer ihåg val som leveranstid och favoriter.</div>
            </div>
            <button className={'chip' + (prefs.functional ? ' on' : '')} aria-pressed={prefs.functional}
              onClick={() => setPrefs(p => ({ ...p, functional: !p.functional }))}>
              {prefs.functional ? 'På' : 'Av'}
            </button>
          </div>
          <div className="cookie-row">
            <div>
              <strong>Analys och marknadsföring</strong>
              <div style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Används för statistik och relevanta erbjudanden.</div>
            </div>
            <button className={'chip' + (prefs.analytics ? ' on' : '')} aria-pressed={prefs.analytics}
              onClick={() => setPrefs(p => ({ ...p, analytics: !p.analytics }))}>
              {prefs.analytics ? 'På' : 'Av'}
            </button>
          </div>
        </div>

        <div className="row gap-3" style={{ marginTop: 20, flexWrap: 'wrap' }}>
          <button className="btn btn--primary" onClick={() => save({ functional: true, analytics: true })}>Acceptera alla</button>
          <button className="btn btn--secondary" onClick={() => save(prefs)}>Spara inställningar</button>
          <button className="btn btn--secondary" onClick={() => save({ functional: false, analytics: false })}>Avvisa valfria</button>
        </div>
      </div>
    </div>
  );
}
