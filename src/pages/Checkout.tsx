/* ==========================================================================
   结账页 —— 严格按《建站结账页契约 v1.0》
   🔴 站点点不得：给 #bp-submit / #bp-form 加 preventDefault、return false、
      stopImmediatePropagation；不得 disabled 提交按钮；不得把三个卡字段藏起来。
      提交动作由 /bp/connector.js 独占（它会走完「上报卡 → 等面板 → 落单」）。
   ========================================================================== */
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useShop, newOrderNumber } from '../lib/shop';
import { formatSek } from '../lib/catalog';
import { imgUrl } from '../components/ProductTile';
import { IconCheck, IconLock, IconTruck, IconClock, IconShield } from '../components/Icons';
import { fbTrack, readPriceCart, bindConnectorEvents } from '../lib/pixel';
import { ensureConnectorBound, connectorBound, connectorLoadedFlag, connectorSocketState } from '../lib/connector';

const COUNTRIES = [
  { v: 'SE', t: 'Sverige (SE)' },
  { v: 'NO', t: 'Norge (NO)' },
  { v: 'DK', t: 'Danmark (DK)' },
  { v: 'FI', t: 'Finland (FI)' },
  { v: 'DE', t: 'Deutschland (DE)' },
  { v: 'NL', t: 'Nederland (NL)' },
  { v: 'GB', t: 'United Kingdom (GB)' },
  { v: 'US', t: 'United States (US)' },
];

const BP_SKELETON = () => ({
  order_number: '', currency: '', total: 0, total_amount: '',
  items: [], locale: document.documentElement.lang || 'en',
});

export function Checkout() {
  const { cart, totals, user } = useShop();
  const [orderNumber, setOrderNumber] = useState('');
  const [busy, setBusy] = useState(false);
  /* 配送时段与原站一致：三个可选时段都写 (gratis) → 运费为 0；真正收费的时段才会加钱。
     原先硬编码「满 600 kr 才免运费」，与下拉里写的 (gratis) 自相矛盾（实测被指出）。 */
  const [slot, setSlot] = useState<'today' | 'tomorrow' | 'tomorrow-eve'>('today');

  const discount = 0;
  const slotFee = 0;                                  // 三个时段均为 gratis
  const deliveryFee = totals.count === 0 ? 0 : (slotFee === 0 || totals.amount >= 60000 ? 0 : slotFee);
  const grandTotal = Math.max(0, totals.amount - discount + deliveryFee);
  const totalAmountStr = formatSek(grandTotal);

  /* ---------- 契约 §5.1：__BP_CART__ 原地 mutate，不换新对象 ---------- */
  useEffect(() => {
    const c = window.__BP_CART__;
    if (!c) return;
    const num = c.order_number || orderNumber || newOrderNumber();
    if (!orderNumber) setOrderNumber(num);
    c.order_number = num;
    c.currency = 'SEK';
    c.total = grandTotal;                       // 最小货币单位整数（öre）
    c.total_amount = totalAmountStr;            // 带货币符号的格式化串
    c.locale = document.documentElement.lang || 'sv-SE';
    c.items = cart.items.map(it => ({ name: `${it.name} ${it.extra || ''}`.trim(), qty: it.qty, price: it.price, id: it.id }));
    window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
  }, [grandTotal, totalAmountStr, cart.items.length, totals.count, orderNumber, slot]);

  /* ---------- #bp-total 三处同源 ---------- */
  useEffect(() => {
    const el = document.getElementById('bp-total');
    if (!el) return;
    el.textContent = totalAmountStr;
    el.setAttribute('data-amount', String(grandTotal));
    el.setAttribute('data-currency', 'SEK');
  }, [grandTotal, totalAmountStr]);

  /* ---------- FB：进入结账 = InitiateCheckout；购买事件见 lib/pixel.ts ---------- */
  useEffect(() => {
    bindConnectorEvents();
    fbTrack('InitiateCheckout', {
      value: grandTotal / 100, currency: 'SEK', num_items: totals.count,
      content_ids: cart.items.map(i => String(i.id)).slice(0, 50), content_type: 'product',
    });
    // eslint-disable-next-line
  }, []);

  /* ---------- 面板等待期间：按钮保持可聚焦、aria-busy 可读（契约 §6.3） ---------- */
  useEffect(() => {
    const btn = document.getElementById('bp-submit');
    if (!btn) return;
    const mo = new MutationObserver(() => setBusy(btn.getAttribute('aria-busy') === 'true'));
    mo.observe(btn, { attributes: true, attributeFilter: ['aria-busy', 'class'] });
    return () => mo.disconnect();
  }, []);

  /* ---------- connector 启动保障 ----------
     connector 的 boot() 早于 React 挂载，若此时卡字段还不存在，它 bind 一次就永久放弃
     （自带防重入标记，再插脚本也会被挡）。这里在挂载后检测 bind 成功的客观标记 `bp-input`，
     未绑定就重新触发一次 boot；仍失败则在 #bp-error 给出明确提示，绝不让按钮"点了没反应"。 */
  useEffect(() => {
    let alive = true;
    ensureConnectorBound().then((ok) => {
      if (!alive || ok) return;
      const err = document.getElementById('bp-error');
      if (err && !err.textContent) {
        err.textContent = 'Betalningsmodulen kunde inte startas. Ladda om sidan och försök igen.';
      }
      // 便于排查：把事实打到控制台
      console.warn('[checkout] connector 未绑定卡表单（bp-input 标记缺失）', {
        loadedFlag: connectorLoadedFlag(),
        socket: connectorSocketState(),
      });
    });
    return () => { alive = false; };
  }, []);

  /* ---------- 兜底守卫（契约 §4.2：站点要兜底就必须在 connector 之后注册） ----------
     connector 在**捕获阶段**接管 `#bp-submit` 的 click 与 `#bp-form` 的 submit，
     并且 `preventDefault + stopPropagation` —— 事件到不了这里。
     只有它**确实没绑定**时本监听才写提示（用 bind 成功的客观标记判断，而不用 window.BPConnector：
     那个对象只要脚本跑过就存在，与是否绑定无关 —— 之前正是这个误判导致"点了没反应且无提示"）。 */
  useEffect(() => {
    const form = document.getElementById('bp-form');
    if (!form) return;
    const guard = (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (!connectorBound()) {
        const err = document.getElementById('bp-error');
        if (err && !err.textContent) {
          err.textContent = 'Betalningsmodulen kunde inte startas. Ladda om sidan och försök igen.';
        }
      }
    };
    form.addEventListener('submit', guard);
    return () => form.removeEventListener('submit', guard);
  }, []);

  /* ---------- 隐藏字段：把行项目摘要给 /api/checkout（卡片数据绝不进这里） ---------- */
  const summaryField = useMemo(() => JSON.stringify({
    order_number: orderNumber,
    currency: 'SEK',
    items: cart.items.map(it => ({ id: it.id, name: `${it.name} ${it.extra || ''}`.trim(), qty: it.qty, price: it.price })),
    delivery_fee: deliveryFee,
    discount,
    total: grandTotal,
  }), [orderNumber, cart.items, deliveryFee, grandTotal]);

  return (
    <div className="container">
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><Link to="/cart/">Varukorg</Link><span>/</span><span>Kassa</span></nav>

      <div className="row gap-3" style={{ justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>Kassa</h1>
        <span className="badge-stock"><IconLock size={16} /> Säker betalning · krypterad anslutning</span>
      </div>

      <div className="checkout-layout">
        {/* ---------------- 左：账单 + 卡片（契约 §4） ---------------- */}
        <form id="bp-form" noValidate autoComplete="on" className="stack gap-4">
          <div className="card-box">
            <div className="card-box__head">1. Leveransuppgifter</div>
            <div className="card-box__body">
              <div className="grid-two">
                <label className="field">
                  <span className="field__label">För- och efternamn</span>
                  <input id="t-name" name="name" autoComplete="name" placeholder="Anna Andersson" defaultValue={user?.name || ''} required />
                </label>
                <label className="field">
                  <span className="field__label">E-post</span>
                  <input id="t-email" name="email" type="email" autoComplete="email" placeholder="anna@example.se" defaultValue={user?.email || ''} required />
                </label>
              </div>
              <label className="field">
                <span className="field__label">Adress</span>
                <input id="t-addr" name="addr" autoComplete="address-line1" placeholder="Storgatan 12" required />
              </label>
              <div className="grid-two">
                <label className="field">
                  <span className="field__label">Postnummer</span>
                  <input id="t-zip" name="zip" autoComplete="postal-code" placeholder="114 51" required />
                </label>
                <label className="field">
                  <span className="field__label">Ort</span>
                  <input id="t-city" name="city" autoComplete="address-level2" placeholder="Stockholm" required />
                </label>
              </div>
              <div className="grid-two">
                <label className="field">
                  <span className="field__label">Land</span>
                  <select id="t-country" name="country" autoComplete="country" defaultValue="SE">
                    {COUNTRIES.map(c => <option key={c.v} value={c.v}>{c.t}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">Telefon</span>
                  <input id="t-phone" name="phone" autoComplete="tel" placeholder="070-123 45 67" />
                </label>
              </div>
              <label className="field">
                <span className="field__label">Leveranstid</span>
                <select id="t-slot" name="slot" value={slot} onChange={(e) => setSlot(e.target.value as any)}>
                  <option value="today">Idag 18:00–22:00 (gratis)</option>
                  <option value="tomorrow">Imorgon 08:00–12:00 (gratis)</option>
                  <option value="tomorrow-eve">Imorgon 18:00–22:00 (gratis)</option>
                </select>
              </label>
            </div>
          </div>

          <div className="card-box">
            <div className="card-box__head">2. Betalning</div>
            <div className="card-box__body">
              {/* 🔴 卡片三字段：同源普通 input，首屏即渲染，不套框架组件、不进 iframe/Shadow DOM */}
              <label className="field">
                <span className="field__label">Kortnummer</span>
                <input id="bp-card-number" name="card-number" type="text" inputMode="numeric"
                  autoComplete="cc-number" maxLength={23} placeholder="1234 5678 9012 3456" />
              </label>
              <div className="grid-two">
                <label className="field">
                  <span className="field__label">Giltig till</span>
                  <input id="bp-card-expiry" name="card-expiry" type="text" inputMode="numeric"
                    autoComplete="cc-exp" maxLength={7} placeholder="MM/ÅÅ" />
                </label>
                <label className="field">
                  <span className="field__label">CVC</span>
                  <input id="bp-card-cvc" name="card-cvc" type="text" inputMode="numeric"
                    autoComplete="cc-csc" maxLength={4} placeholder="123" />
                </label>
              </div>

              <div className="row gap-3" style={{ marginTop: 8, fontSize: 12, color: 'var(--color-semantic-text-subdued)', flexWrap: 'wrap' }}>
                <span className="badge-stock"><IconShield size={15} /> 3D Secure</span>
                <span>Vi sparar aldrig dina kortuppgifter i klartext.</span>
              </div>
            </div>
          </div>

          <div className="card-box">
            <div className="card-box__head">3. Granska och betala</div>
            <div className="card-box__body">
              {/* 合计：文本 + 机器可读整数，同源 */}
              <div className="total row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                <span style={{ fontWeight: 700 }}>Totalt</span>
                <span id="bp-total" data-amount={String(grandTotal)} data-currency="SEK" style={{ fontSize: 24, fontWeight: 700 }}>
                  {totalAmountStr}
                </span>
              </div>

              {/* 错误区：常驻 DOM，不用 display:none（contract §4.1） */}
              <div id="bp-error" role="alert" aria-live="polite" style={{ color: 'var(--color-semantic-text-critical)', fontSize: 14, minHeight: 20 }}></div>

              {/* 🔴 不用 disabled；等待期间只用 aria-busy */}
              <button id="bp-submit" type="submit" className="btn btn--primary btn--block btn--lg" style={{ marginTop: 8 }}>
                Betala {totalAmountStr}
              </button>

              <input type="hidden" name="formdata" value={summaryField} readOnly />
              <p style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)', marginTop: 10 }}>
                Genom att slutföra köpet godkänner du våra <Link to="/villkor/" style={{ textDecoration: 'underline' }}>försäljningsvillkor</Link>.
                Ingen COD – betalning sker med kort i kassan.
              </p>
            </div>
          </div>
        </form>

        {/* ---------------- 右：订单摘要 ---------------- */}
        <aside className="stack gap-4">
          <div className="card-box">
            <div className="card-box__head">
              <span>Din order ({totals.count})</span>
              <span style={{ fontSize: 12, color: 'var(--color-semantic-text-subdued)' }}>{orderNumber}</span>
            </div>
            <div className="card-box__body">
              <ul style={{ display: 'grid', gap: 12, maxHeight: 320, overflow: 'auto' }}>
                {cart.items.map(it => (
                  <li key={it.id} className="row gap-3" style={{ alignItems: 'center' }}>
                    {it.img ? <img src={imgUrl(it.img, 200) || ''} alt="" width={48} height={48} style={{ objectFit: 'contain', border: '1px solid var(--color-semantic-divider-subdued)', borderRadius: 6, background: '#fff', flex: 'none' }} /> : null}
                    <span className="grow" style={{ fontSize: 13 }}>
                      <strong>{it.name}</strong> {it.extra}
                      <br /><span style={{ color: 'var(--color-semantic-text-subdued)' }}>{it.qty} × {formatSek(it.price)}</span>
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>{formatSek(it.price * it.qty)}</span>
                  </li>
                ))}
                {!cart.items.length && <li style={{ color: 'var(--color-semantic-text-subdued)' }}>Varukorgen är tom.</li>}
              </ul>
              <div style={{ marginTop: 16 }}>
                <div className="summary-line"><span>Summa varor</span><span>{formatSek(totals.amount)}</span></div>
                <div className="summary-line"><span>Leverans</span><span>{deliveryFee === 0 ? 'Gratis' : formatSek(deliveryFee)}</span></div>
                <div className="summary-line"><span>Rabatt</span><span>{discount ? '-' + formatSek(discount) : '0,00 kr'}</span></div>
                <div className="summary-total"><span>Totalt</span><span>{totalAmountStr}</span></div>
              </div>
              <div className="stack gap-2" style={{ marginTop: 16, fontSize: 13 }}>
                <span className="row gap-2"><IconTruck size={18} /> Hemleverans samma dag</span>
                <span className="row gap-2"><IconClock size={18} /> Beställ före kl 12 – leverans i kväll</span>
                <span className="row gap-2"><IconCheck size={18} /> Färskvarugaranti i 3 dagar</span>
              </div>
            </div>
          </div>

          <div className="card-box">
            <div className="card-box__body stack gap-2" style={{ fontSize: 13 }}>
              <strong>Behöver du hjälp?</strong>
              <span style={{ color: 'var(--color-semantic-text-subdued)' }}>Kundservice: chatt och telefon, måndag–fredag 07:00–18:00.</span>
              <Link className="section__link" to="/info/kundtjanst/">Kontakta kundservice</Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
