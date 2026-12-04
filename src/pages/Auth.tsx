import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useShop } from '../lib/shop';
import { IconCheck } from '../components/Icons';

export function Login() {
  const { login, showToast } = useShop();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { setErr('Ange din e-postadress'); return; }
    setBusy(true);
    // 本地夹具：不校验密码，直接登录成功（保留已注册用户的资料）
    setTimeout(() => {
      let name = email.split('@')[0];
      try {
        const users = JSON.parse(localStorage.getItem('mathem.users.v1') || '{}');
        const found = users[email.trim().toLowerCase()];
        if (found) name = found.name || name;
      } catch {}
      login({ email: email.trim(), name });
      setBusy(false);
      showToast('Inloggad! Välkommen tillbaka 👋');
      nav('/account/');
    }, 450);
  };

  return (
    <div className="container" style={{ maxWidth: 520 }}>
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Logga in</span></nav>
      <h1>Logga in</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)' }}>Logga in för att se dina tidigare beställningar, favoriter och leveransadresser.</p>

      <form className="card-box" onSubmit={submit} style={{ marginTop: 16 }}>
        <div className="card-box__body">
          <label className="field">
            <span className="field__label">E-postadress</span>
            <input id="t-email" name="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="anna@example.se" />
          </label>
          <label className="field">
            <span className="field__label">Lösenord</span>
            <input id="t-password" name="password" type="password" autoComplete="current-password" value={pwd} onChange={e => setPwd(e.target.value)} placeholder="••••••••" />
            <span className="field__hint">Glömt lösenordet? <Link to="/login/" style={{ textDecoration: 'underline' }}>Återställ här</Link></span>
          </label>
          {err && <div className="field__err">{err}</div>}
          <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={busy}>
            {busy ? 'Loggar in…' : 'Logga in'}
          </button>
          <div style={{ textAlign: 'center', marginTop: 12, fontSize: 14 }}>
            Ny kund? <Link to="/register/" style={{ color: 'var(--color-semantic-text-interactive)', fontWeight: 700 }}>Skapa konto</Link>
          </div>
        </div>
      </form>

      <ul className="benefits" style={{ marginTop: 16 }}>
        <li><IconCheck size={18} /> Snabbare kassa – adresser och kort är sparade</li>
        <li><IconCheck size={18} /> Följ leveransen live i appen</li>
        <li><IconCheck size={18} /> Personliga erbjudanden varje vecka</li>
      </ul>
    </div>
  );
}

export function Register() {
  const { login, showToast } = useShop();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', phone: '', pwd: '', addr: '', zip: '', city: '', terms: false, news: true });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const set = (k: string, v: any) => setF(s => ({ ...s, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!f.name.trim()) err.name = 'Ange ditt namn';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) err.email = 'Ange en giltig e-postadress';
    if (f.pwd.length < 6) err.pwd = 'Minst 6 tecken';
    if (!f.addr.trim()) err.addr = 'Ange din adress';
    if (!/^\d{3}\s?\d{2}$/.test(f.zip.trim())) err.zip = 'Postnummer i format 123 45';
    if (!f.city.trim()) err.city = 'Ange din ort';
    if (!f.terms) err.terms = 'Du måste godkänna villkoren';
    setErrs(err);
    if (Object.keys(err).length) return;

    setBusy(true);
    setTimeout(() => {
      try {
        const users = JSON.parse(localStorage.getItem('mathem.users.v1') || '{}');
        users[f.email.trim().toLowerCase()] = {
          name: f.name, email: f.email, phone: f.phone, addr: f.addr, zip: f.zip, city: f.city,
          password: btoa(unescape(encodeURIComponent(f.pwd))), // 本地夹具，仅做形状，不做真实安全用途
          createdAt: Date.now(), news: f.news,
        };
        localStorage.setItem('mathem.users.v1', JSON.stringify(users));
      } catch {}
      login({ email: f.email.trim(), name: f.name, addr: f.addr, zip: f.zip, city: f.city, phone: f.phone });
      setBusy(false);
      showToast('Konto skapat! Gratis leverans i 3 månader 🎉');
      nav('/account/');
    }, 500);
  };

  return (
    <div className="container" style={{ maxWidth: 620 }}>
      <nav className="crumbs"><Link to="/">Hem</Link><span>/</span><span>Skapa konto</span></nav>
      <h1>Skapa konto</h1>
      <p style={{ color: 'var(--color-semantic-text-subdued)' }}>🎉 Nya kunder får gratis leverans i 3 månader – så länge du handlar varannan vecka eller oftare.</p>

      <form className="card-box" onSubmit={submit} style={{ marginTop: 16 }}>
        <div className="card-box__body">
          <label className={'field' + (errs.name ? ' field--error' : '')}>
            <span className="field__label">För- och efternamn *</span>
            <input value={f.name} onChange={e => set('name', e.target.value)} placeholder="Anna Andersson" autoComplete="name" />
            {errs.name && <span className="field__err">{errs.name}</span>}
          </label>
          <div className="grid-two">
            <label className={'field' + (errs.email ? ' field--error' : '')}>
              <span className="field__label">E-post *</span>
              <input type="email" value={f.email} onChange={e => set('email', e.target.value)} placeholder="anna@example.se" autoComplete="email" />
              {errs.email && <span className="field__err">{errs.email}</span>}
            </label>
            <label className="field">
              <span className="field__label">Mobilnummer</span>
              <input value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="070-123 45 67" autoComplete="tel" />
            </label>
          </div>
          <label className={'field' + (errs.pwd ? ' field--error' : '')}>
            <span className="field__label">Lösenord *</span>
            <input type="password" value={f.pwd} onChange={e => set('pwd', e.target.value)} placeholder="Minst 6 tecken" autoComplete="new-password" />
            {errs.pwd && <span className="field__err">{errs.pwd}</span>}
          </label>
          <label className={'field' + (errs.addr ? ' field--error' : '')}>
            <span className="field__label">Adress *</span>
            <input value={f.addr} onChange={e => set('addr', e.target.value)} placeholder="Storgatan 12" autoComplete="address-line1" />
            {errs.addr && <span className="field__err">{errs.addr}</span>}
          </label>
          <div className="grid-two">
            <label className={'field' + (errs.zip ? ' field--error' : '')}>
              <span className="field__label">Postnummer *</span>
              <input value={f.zip} onChange={e => set('zip', e.target.value)} placeholder="114 51" autoComplete="postal-code" />
              {errs.zip && <span className="field__err">{errs.zip}</span>}
            </label>
            <label className={'field' + (errs.city ? ' field--error' : '')}>
              <span className="field__label">Ort *</span>
              <input value={f.city} onChange={e => set('city', e.target.value)} placeholder="Stockholm" autoComplete="address-level2" />
              {errs.city && <span className="field__err">{errs.city}</span>}
            </label>
          </div>
          <label className="row gap-2" style={{ fontSize: 14, marginTop: 8 }}>
            <input type="checkbox" checked={f.terms} onChange={e => set('terms', e.target.checked)} />
            <span>Jag godkänner <Link to="/villkor/" style={{ textDecoration: 'underline' }}>försäljnings- och användarvillkoren</Link> *</span>
          </label>
          {errs.terms && <div className="field__err">{errs.terms}</div>}
          <label className="row gap-2" style={{ fontSize: 14, margin: '8px 0 16px' }}>
            <input type="checkbox" checked={f.news} onChange={e => set('news', e.target.checked)} />
            <span>Ja tack, skicka nyheter och erbjudanden</span>
          </label>
          <button className="btn btn--primary btn--block btn--lg" type="submit" disabled={busy}>
            {busy ? 'Skapar konto…' : 'Skapa konto'}
          </button>
          <div style={{ textAlign: 'center', marginTop: 12, fontSize: 14 }}>
            Har du redan konto? <Link to="/login/" style={{ color: 'var(--color-semantic-text-interactive)', fontWeight: 700 }}>Logga in</Link>
          </div>
        </div>
      </form>
    </div>
  );
}
