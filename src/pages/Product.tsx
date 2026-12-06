import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { imgUrl, ProductTile, Pills, Price } from '../components/ProductTile';
import { IconPlus, IconMinus, IconHeart, IconStar, IconTruck, IconClock, IconShield, IconTag, IconInfo } from '../components/Icons';
import {
  loadProduct, ProductFull, byId, categoryById, categoryUrl, reviewsFor, stockInfo,
  productsInCategory, formatSek, useCatalog, brandById,
} from '../lib/catalog';
import { useShop } from '../lib/shop';
import { trackViewContent, fbTrack } from '../lib/pixel';

export function ProductPage() {
  const params = useParams();
  const raw = (params['*'] || '').replace(/\/$/, '');
  const idMatch = raw.match(/^(\d+)/);
  const id = idMatch ? Number(idMatch[1]) : NaN;
  useCatalog();

  const [p, setP] = useState<ProductFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const { addItem, cart, setQty: setCartQty, favorites, toggleFavorite, showToast } = useShop();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setImgIdx(0); setQty(1);
    window.scrollTo({ top: 0 });
    if (!Number.isFinite(id)) { setLoading(false); return; }
    loadProduct(id).then(x => { if (alive) { setP(x); setLoading(false); } });
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    if (p) trackViewContent({ id: p.id, name: p.name, price: p.price });
  }, [p && p.id]);

  const rev = useMemo(() => (p ? reviewsFor(p.id, 6) : null), [p && p.id]);
  const stock = useMemo(() => (p ? stockInfo(p) : null), [p && p.id]);
  const inCart = cart.items.find(i => i.id === (p && p.id));

  if (loading) {
    // 商品详情页实际高约 1800–2200px；只占 500px 会导致正文到位时整页下移（实测 CLS 0.34）
    return (
      <div className="container" style={{ paddingTop: 32 }}>
        <div className="pdp">
          <div className="skeleton" style={{ height: 380 }} />
          <div className="stack gap-3">
            <div className="skeleton" style={{ height: 28 }} />
            <div className="skeleton" style={{ height: 80 }} />
            <div className="skeleton" style={{ height: 48 }} />
          </div>
        </div>
        <section className="section">
          <div className="skeleton" style={{ width: 220, height: 26, marginBottom: 16 }} />
          <div className="stack gap-3">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}
          </div>
        </section>
        <section className="section">
          <div className="skeleton" style={{ width: 180, height: 26, marginBottom: 16 }} />
          <div className="grid-products">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 268 }} />)}
          </div>
        </section>
        <section className="section">
          <div className="skeleton" style={{ width: 200, height: 26, marginBottom: 16 }} />
          <div className="stack gap-3">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 60 }} />)}
          </div>
        </section>
      </div>
    );
  }

  if (!p) {
    return (
      <div className="container empty-state">
        <h1>Varan hittades inte</h1>
        <p>Den kan vara slutsåld eller borttagen. <Link to="/products/">Se alla varor</Link></p>
      </div>
    );
  }

  const images = p.images.length ? p.images : [{ large: p.img, thumb: p.thumb } as any];
  const mainImg = imgUrl(images[Math.min(imgIdx, images.length - 1)] && (images[Math.min(imgIdx, images.length - 1)].large || p.img), 800);
  const cats = p.cats.map(cid => categoryById(cid)).filter(Boolean) as NonNullable<ReturnType<typeof categoryById>>[];
  const crumbs = cats.slice().reverse();
  const dept = cats[0];
  const relatedIds = p.related.length ? p.related : (dept ? productsInCategory(dept.id).filter(x => x.id !== p.id).map(x => x.id) : []);
  const related = byId(relatedIds, 12);
  const brand = p.brandId ? brandById(p.brandId) : null;
  const fav = favorites.includes(p.id);
  const unit = p.price;

  const addToCart = () => {
    addItem(p, qty);
    fbTrack('AddToCart', {
      content_ids: [String(p.id)], content_name: p.name, content_type: 'product',
      value: (unit / 100) * qty, currency: 'SEK', num_items: qty,
    });
  };

  return (
    <div className="container">
      <nav className="crumbs" aria-label="Brödsmulor">
        <Link to="/">Hem</Link><span>/</span>
        <Link to="/products/">Alla varor</Link>
        {crumbs.map(c => <React.Fragment key={c.id}><span>/</span><Link to={categoryUrl(c)}>{c.name}</Link></React.Fragment>)}
      </nav>

      <div className="pdp">
        <div>
          <div className="pdp__gallery">
            {images.length > 1 && (
              <div className="pdp__thumbs">
                {images.slice(0, 6).map((im, i) => (
                  <button key={i} className={'pdp__thumb' + (i === imgIdx ? ' on' : '')} onClick={() => setImgIdx(i)} aria-label={`Bild ${i + 1}`}>
                    <img src={imgUrl(im.thumb || im.large, 120) || ''} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  </button>
                ))}
              </div>
            )}
            <div className="pdp__main">
              {mainImg ? <img src={mainImg} alt={p.name} /> : <span>Ingen bild</span>}
            </div>
          </div>
        </div>

        <div>
          <span className="tile__pills" style={{ position: 'static', marginBottom: 8, display: 'inline-flex' }}><Pills p={p} max={4} /></span>
          <h1 style={{ fontSize: 28, marginBottom: 4 }}>{p.name} {p.extra}</h1>
          <p style={{ color: 'var(--color-semantic-text-subdued)' }}>
            {p.extra}
            {p.brand && <> · {brand ? <Link to={brand.url} style={{ color: 'var(--color-semantic-text-interactive)' }}>{p.brand}</Link> : p.brand}</>}
          </p>

          <div className="pdp__price">
            <Price p={p} size="lg" />
            {p.unitPrice != null && <span style={{ color: 'var(--color-semantic-text-subdued)' }}>Jämförpris {formatSek(p.unitPrice)}{p.unitAbbr ? ' /' + p.unitAbbr : ''}</span>}
          </div>
          {p.disc && p.disc.text && <p style={{ color: 'var(--color-semantic-text-sale)', fontWeight: 700, marginTop: 4 }}>{p.disc.text}</p>}

          {stock && (
            <div style={{ marginTop: 12 }}>
              <span className={'badge-stock' + (stock.state === 'low' ? ' badge-stock--low' : '')}><span className="dot" /> {stock.label}</span>
              {stock.state !== 'out' && (
                <div style={{ marginTop: 6, maxWidth: 320 }}>
                  <div className="progress"><div className="progress__bar" style={{ width: stock.percent + '%', background: stock.state === 'low' ? 'var(--color-semantic-surface-sale)' : undefined }} /></div>
                  <div style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)', marginTop: 4 }}>Lagerstatus uppdateras löpande</div>
                </div>
              )}
            </div>
          )}

          <div className="pdp__buy">
            {inCart ? (
              <span className="stepper">
                <button onClick={() => setCartQty(p.id, inCart.qty - 1)} aria-label="Minska"><IconMinus /></button>
                <span className="stepper__qty" style={{ minWidth: 40 }}>{inCart.qty}</span>
                <button onClick={() => setCartQty(p.id, inCart.qty + 1)} aria-label="Öka"><IconPlus /></button>
              </span>
            ) : (
              <>
                <span className="stepper">
                  <button onClick={() => setQty(q => Math.max(1, q - 1))} aria-label="Minska"><IconMinus /></button>
                  <span className="stepper__qty" style={{ minWidth: 40 }}>{qty}</span>
                  <button onClick={() => setQty(q => Math.min(99, q + 1))} aria-label="Öka"><IconPlus /></button>
                </span>
                <button className="btn btn--primary btn--lg grow" onClick={addToCart} disabled={!p.avail}>
                  {p.avail ? 'Lägg till i varukorgen' : 'Tillfälligt slut'}
                </button>
              </>
            )}
            <button className="btn btn--secondary" onClick={() => { toggleFavorite(p.id); showToast(fav ? 'Borttagen från favoriter' : 'Sparad i favoriter'); }} aria-label="Favorit">
              <IconHeart filled={fav} />
            </button>
          </div>

          {inCart && <p style={{ fontSize: 13, color: 'var(--color-semantic-text-success)', marginTop: 8 }}>✓ {inCart.qty} st i varukorgen · <Link to="/cart/" style={{ color: 'var(--color-semantic-text-interactive)' }}>visa varukorg</Link></p>}

          <ul className="pdp__facts">
            <li className="row gap-2"><IconTruck size={18} /> Hemleverans samma dag – boka tiden som passar dig</li>
            <li className="row gap-2"><IconClock size={16} /> Beställ före kl 12 för leverans samma kväll</li>
            <li className="row gap-2"><IconShield size={18} /> Färskvarugaranti – alltid fräscha varor</li>
            <li className="row gap-2"><IconTag size={18} /> Prismatch – samma lägsta pris som i butik</li>
            {p.restricted && <li className="row gap-2"><IconInfo size={18} /> Åldersgräns {p.ageLimit || 18} år – legitimation krävs vid leverans</li>}
            {p.deposit && <li className="row gap-2"><IconInfo size={18} /> Pant {formatSek(p.deposit.price || 0)} ingår i priset</li>}
          </ul>

          {!!p.classifiers.length && (
            <div className="row gap-3" style={{ flexWrap: 'wrap', marginTop: 16 }}>
              {p.classifiers.map((c, i) => (
                <span key={i} className="row gap-2" style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }} title={c.desc || c.name}>
                  {c.icon ? <img src={imgUrl(c.icon, 60) || ''} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} /> : null}
                  {c.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <section className="section">
        <div className="cat-layout cat-layout--side">
          <aside className="cat-side card-box">
            <div className="card-box__head">Kategorier</div>
            <div className="card-box__body">
              {cats.map(c => <Link key={c.id} to={categoryUrl(c)} style={{ display: 'block', padding: '4px 0', fontSize: 14 }}>{c.name}</Link>)}
            </div>
          </aside>

          <div>
            {p.detail && (p.detail.short || p.detail.supplier) && (
              <div className="card-box" style={{ marginBottom: 16 }}>
                <div className="card-box__head">Om varan</div>
                <div className="card-box__body">
                  {p.detail.short && <p>{p.detail.short}</p>}
                  {p.detail.supplier && p.detail.supplier !== p.detail.short && <p style={{ color: 'var(--color-semantic-text-subdued)', fontSize: 14 }}>{p.detail.supplier}</p>}
                  {!!p.detail.manufacturer && <p style={{ fontSize: 13, color: 'var(--color-semantic-text-subdued)' }}>Tillverkare: {p.detail.manufacturer}</p>}
                </div>
              </div>
            )}

            <div className="card-box" style={{ marginBottom: 16 }}>
              <div className="card-box__head">Innehåll & näring</div>
              <div className="card-box__body">
                {p.detail && p.detail.contents && p.detail.contents.rows && p.detail.contents.rows.length ? (
                  <>
                    <strong style={{ fontSize: 14 }}>{p.detail.contents.title || 'Innehåll'}</strong>
                    <table className="table" style={{ marginTop: 8 }}>
                      <tbody>{p.detail.contents.rows.map((r, i) => <tr key={i}><td style={{ paddingLeft: (r.i || 0) * 14 }}>{r.k}</td><td style={{ textAlign: 'right' }}>{r.v}</td></tr>)}</tbody>
                    </table>
                  </>
                ) : <p style={{ color: 'var(--color-semantic-text-subdued)' }}>Ingrediensförteckning saknas för den här varan.</p>}
                {p.detail && p.detail.nutrition && p.detail.nutrition.rows && p.detail.nutrition.rows.length ? (
                  <>
                    <strong style={{ fontSize: 14, display: 'block', marginTop: 16 }}>{p.detail.nutrition.title}</strong>
                    <table className="table" style={{ marginTop: 8 }}>
                      <tbody>{p.detail.nutrition.rows.map((r, i) => <tr key={i}><td style={{ paddingLeft: (r.i || 0) * 14 }}>{r.k}</td><td style={{ textAlign: 'right' }}>{r.v}</td></tr>)}</tbody>
                    </table>
                  </>
                ) : null}
                <div className="stack" style={{ marginTop: 16, fontSize: 13, color: 'var(--color-semantic-text-subdued)', gap: 4 }}>
                  {p.detail && p.detail.origin && <span>Ursprung: {p.detail.origin}</span>}
                  {p.detail && p.detail.storage && <span>Förvaring: {p.detail.storage}</span>}
                  {p.detail && p.detail.howToUse && <span>Användning: {p.detail.howToUse}</span>}
                </div>
              </div>
            </div>

            {rev && (
              <div className="card-box" style={{ marginBottom: 16 }}>
                <div className="card-box__head">Betyg och recensioner</div>
                <div className="card-box__body">
                  <div className="rating-summary">
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>{rev.avg.toFixed(1)}</div>
                      <div className="row gap-1" style={{ justifyContent: 'center', margin: '4px 0' }}>
                        {[1, 2, 3, 4, 5].map(n => <IconStar key={n} filled={n <= Math.round(rev.avg)} />)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{rev.total} betyg</div>
                    </div>
                    <div className="stack" style={{ gap: 4, flex: '1 1 220px' }}>
                      {[5, 4, 3, 2, 1].map(n => {
                        const share = n === Math.round(rev.avg) ? 62 : n === 5 ? 70 : n === 4 ? 20 : n === 3 ? 6 : n === 2 ? 2 : 1;
                        return (
                          <div key={n} className="rating-row">
                            <span className="row gap-1">{n} <IconStar size={12} /></span>
                            <span className="rating-bar"><span style={{ display: 'block', height: '100%', width: share + '%', background: '#ffa424' }} /></span>
                            <span style={{ textAlign: 'right' }}>{share}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ marginTop: 16 }}>
                    {rev.reviews.map((r, i) => (
                      <div className="review" key={i}>
                        <div className="row gap-2" style={{ justifyContent: 'space-between' }}>
                          <strong style={{ fontSize: 14 }}>{r.title}</strong>
                          <span style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{r.date}</span>
                        </div>
                        <div className="row gap-1" style={{ margin: '2px 0 4px' }}>{[1, 2, 3, 4, 5].map(n => <IconStar key={n} size={13} filled={n <= r.rating} />)}</div>
                        <p style={{ fontSize: 14, margin: '0 0 4px' }}>{r.body}</p>
                        <span style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{r.author} · Verifierat köp</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {!!related.length && (
        <section className="section">
          <div className="section__head">
            <h2 className="section__title">Liknande</h2>
            {dept && <Link className="section__link" to={categoryUrl(dept)}>Visa alla i {dept.name}</Link>}
          </div>
          <div className="grid-products">
            {related.slice(0, 10).map(r => <ProductTile key={r.id} p={r} compact />)}
          </div>
        </section>
      )}

      {!!p.alternatives.length && (
        <section className="section">
          <div className="section__head"><h2 className="section__title">Alternativ</h2></div>
          <div className="grid-products">
            {byId(p.alternatives, 10).map(r => <ProductTile key={r.id} p={r} compact />)}
          </div>
        </section>
      )}
    </div>
  );
}
