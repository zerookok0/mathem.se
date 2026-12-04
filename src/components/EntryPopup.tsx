import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconCheck, IconClose, IconTruck, IconClock, IconShield, IconTag } from './Icons';
import { rawProducts, toSummary, formatSek, productUrl } from '../lib/catalog';
import { useLockBodyScroll } from '../lib/hooks';
import { imgUrl } from './ProductTile';

const SEEN_KEY = 'mathem.popup.v2';
const HOUR = 3600 * 1000;

function useCountdown(deadline: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, deadline - now);
  const h = Math.floor(left / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return { h, m, s, left };
}

export function EntryPopup() {
  const [open, setOpen] = useState(false);
  const [deadline, setDeadline] = useState(0);

  useEffect(() => {
    let last = 0;
    try { last = Number(localStorage.getItem(SEEN_KEY) || 0); } catch {}
    // 1 小时倒计时：从首次进站起算，1 小时内不再弹
    if (last && Date.now() - last < HOUR) return;
    const t = setTimeout(() => {
      setDeadline(Date.now() + HOUR);
      setOpen(true);
      try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch {}
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  useLockBodyScroll(open);
  const { h, m, s } = useCountdown(deadline || Date.now() + HOUR);

  const topDeal = useMemo(() => {
    const prods = rawProducts().filter(p => p.discWas != null).slice(0, 3);
    return prods.map(toSummary);
  }, [rawProducts().length]);

  if (!open) return null;

  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="Erbjudande" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="modal" style={{ width: 'min(560px, 100%)' }}>
        <button className="modal__close" onClick={() => setOpen(false)} aria-label="Stäng"><IconClose /></button>
        <div className="modal__img" style={{ position: 'relative', background: 'linear-gradient(135deg,#280f3c,#8444c4)', display: 'grid', placeItems: 'center', color: '#fff', padding: 24, textAlign: 'center' }}>
          <div>
            <div style={{ fontFamily: 'ABCGintoNord', fontSize: 30, lineHeight: 1.15 }}>GRATIS LEVERANS</div>
            <div style={{ fontSize: 18, opacity: .95 }}>+ leverans samma dag 🚚</div>
          </div>
        </div>
        <div className="modal__body">
          <h3 style={{ textAlign: 'center', marginBottom: 4 }}>Dagens deal tar slut snart!</h3>
          <p style={{ textAlign: 'center', color: 'var(--color-semantic-text-subdued)', fontSize: 14 }}>
            Upp till <strong>80% rabatt</strong> på populära varor – bara i dag.
          </p>

          <div className="countdown" aria-label="Nedräkning">
            <div className="countdown__unit"><div className="countdown__num">{String(h).padStart(2, '0')}</div><div className="countdown__lbl">tim</div></div>
            <div className="countdown__unit"><div className="countdown__num">{String(m).padStart(2, '0')}</div><div className="countdown__lbl">min</div></div>
            <div className="countdown__unit"><div className="countdown__num">{String(s).padStart(2, '0')}</div><div className="countdown__lbl">sek</div></div>
          </div>

          <ul className="benefits">
            <li><IconTruck size={18} /> <span><strong>Fri frakt</strong> – över 600 kr, inga dolda avgifter</span></li>
            <li><IconClock size={18} /> <span><strong>Leverans samma dag</strong> – boka tiden som passar dig</span></li>
            <li><IconShield size={18} /> <span><strong>Färskvarugaranti</strong> – alltid fräscha varor</span></li>
            <li><IconTag size={18} /> <span><strong>Prismatch</strong> – samma lägsta pris som i butik</span></li>
          </ul>

          {!!topDeal.length && (
            <div className="row gap-3" style={{ justifyContent: 'center', margin: '12px 0' }}>
              {topDeal.map(p => (
                <Link key={p.id} to={productUrl(p)} onClick={() => setOpen(false)} style={{ textAlign: 'center', width: 96 }}>
                  <img src={imgUrl(p.thumb || p.img, 200) || ''} alt={p.name} style={{ width: 88, height: 88, objectFit: 'contain', border: '1px solid var(--color-semantic-divider-subdued)', borderRadius: 8, background: '#fff' }} />
                  <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-semantic-text-sale)' }}>{formatSek(p.price)}</div>
                </Link>
              ))}
            </div>
          )}

          <Link to="/products/discounts/" className="btn btn--primary btn--block btn--lg" onClick={() => setOpen(false)}>
            Handla dagens deal nu
          </Link>
          <button className="btn btn--tertiary btn--block" onClick={() => setOpen(false)} style={{ marginTop: 6 }}>
            Nej tack, visa mig butiken
          </button>
          <p style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)', textAlign: 'center', margin: '10px 0 0' }}>
            Erbjudandet gäller nya kunder. Giltigt i 1 timme.
          </p>
        </div>
      </div>
    </div>
  );
}
