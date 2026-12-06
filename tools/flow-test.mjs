/**
 * 主流程交互测试（零依赖，CDP 驱动真实 Chrome）
 *   node tools/flow-test.mjs [baseUrl]
 * 覆盖：导航大菜单 / 搜索 / 加购 / 购物车改数量 / 结账三处同源与提交 / 登录 / 注册 /
 *       收藏 / 页脚 cookie 弹窗 / 移动端底部标签栏 / 分页
 * 有失败项退出码 1。
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const BASE = (process.argv[2] || 'http://127.0.0.1:4181').replace(/\/$/, '');
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(os.homedir(), 'AppData/Local/Google/Chrome/Application/chrome.exe'),
].filter(Boolean).find(p => { try { return fs.existsSync(p); } catch { return false; } });

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}, sessionId) => new Promise(res => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  return { send, close: () => ws.close() };
}

let pass = 0, fail = 0;
const results = [];
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`PASS  ${name}${detail ? '  ' + detail : ''}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? '  ' + detail : ''}`); }
  results.push({ name, ok, detail });
};

(async () => {
  if (!CHROME) { console.error('找不到 Chrome'); process.exit(2); }
  const port = 9900 + Math.floor(Math.random() * 90);
  const profile = path.join(os.tmpdir(), 'mathem-flow-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let version = null;
  for (let i = 0; i < 40; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(250); } }
  const { send, close } = await cdp(version.webSocketDebuggerUrl);
  const t = await send('Target.createTarget', { url: 'about:blank' });
  const sid = (await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sid);
    if (r.result && r.result.exceptionDetails) return { __err: r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : null;
  };
  const goto = async (p, waitMs = 2200) => { await send('Page.navigate', { url: BASE + p }, sid); await sleep(waitMs); };
  const setViewport = (w, h, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }, sid);

  console.log(`主流程交互测试 ${BASE}\n`);

  /* ---------- 1. 导航大菜单 ---------- */
  await setViewport(1400, 900);
  await goto('/');
  const menuOpen = await ev(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Kategorier/.test(b.textContent));
    if (!btn) return { ok: false, why: '找不到 Kategorier 按钮' };
    btn.click();
    return { ok: true, count: 1 };
  })()`);
  await sleep(900);
  const menuState = await ev(`(() => {
    const m = document.querySelector('.megamenu');
    if (!m) return { open: false };
    const r = m.getBoundingClientRect();
    const top = document.elementFromPoint(60, Math.min(r.top + 80, 780));
    return { open: true, links: m.querySelectorAll('a').length, blocked: top && /scrim/i.test(String(top.className)) };
  })()`);
  check('顶部「Kategorier」大菜单可打开且未被遮挡', menuState && menuState.open && !menuState.blocked, `链接 ${menuState && menuState.links}`);

  /* ---------- 2. 搜索 ---------- */
  await goto('/');
  await ev(`(() => {
    const inp = document.querySelector('input[type=search], .searchbar input');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, 'mjölk');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  })()`);
  await sleep(2500);
  const searchState = await ev(`({ url: location.pathname + location.search, hits: document.querySelectorAll('.tile, .prow').length })`);
  check('搜索「mjölk」返回结果', /q=mj/.test(searchState.url) && searchState.hits > 0, `${searchState.url} 卡片 ${searchState.hits}`);

  /* ---------- 3. 加购 + 购物车改数量 ---------- */
  await goto('/products/');
  const added = await ev(`(() => {
    const btn = document.querySelector('.prow__add:not([disabled]), .tile__add:not([disabled]), .btn-add:not([disabled])');
    if (!btn) return { ok: false };
    btn.click();
    return { ok: true };
  })()`);
  await sleep(800);
  const afterAdd = await ev(`(() => {
    const raw = localStorage.getItem('mathem.cart.v1');
    const c = raw ? JSON.parse(raw) : { items: [] };
    const badge = document.querySelector('.header__cart-count');
    return { items: c.items.length, qty: c.items.reduce((n, i) => n + i.qty, 0), badge: badge ? badge.textContent : null };
  })()`);
  check('商品可加购（购物车角标同步）', added.ok && afterAdd.items === 1 && afterAdd.qty === 1, `条数 ${afterAdd.items} 角标 ${afterAdd.badge}`);

  await goto('/cart/');
  const qtyFlow = await ev(`(() => {
    const inc = [...document.querySelectorAll('button')].find(b => /Öka|\\+/.test(b.getAttribute('aria-label') || '') );
    if (!inc) return { ok: false, why: '找不到增加按钮' };
    inc.click();
    return { ok: true };
  })()`);
  await sleep(700);
  const qtyAfter = await ev(`(() => { const c = JSON.parse(localStorage.getItem('mathem.cart.v1') || '{"items":[]}'); return c.items.reduce((n, i) => n + i.qty, 0); })()`);
  check('购物车可增加数量', qtyFlow.ok && qtyAfter === 2, `数量 ${qtyAfter}`);

  /* ---------- 4. 结账：三处同源 + 提交（不得被站点拦截） ---------- */
  await goto('/checkout/', 3000);
  await sleep(1500);
  const contract = await ev(`(() => {
    const el = document.getElementById('bp-total');
    const btn = document.getElementById('bp-submit');
    const err = document.getElementById('bp-error');
    const cards = ['bp-card-number','bp-card-expiry','bp-card-cvc'].map(id => document.getElementById(id));
    return {
      same: !!(window.__BP_CART__ && el && window.__BP_CART__.total_amount === el.textContent && String(window.__BP_CART__.total) === el.getAttribute('data-amount')),
      text: el && el.textContent, amount: el && el.getAttribute('data-amount'), cart: window.__BP_CART__ && window.__BP_CART__.total,
      cardTypes: cards.map(c => c && c.type).join(','),
      submitDisabled: btn ? btn.disabled : null,
      errEmpty: !!(err && err.textContent === ''),
      noBase: !document.querySelector('base'),
      noCOD: !/cash on delivery|kontant vid leverans|efterkrav/i.test(document.body.innerText),
    };
  })()`);
  check('结账三处同源', contract.same, `${contract.text} / ${contract.amount} / ${contract.cart}`);
  check('卡字段为 text、按钮未禁用、错误区常驻为空、无 base、无货到付款',
    contract.cardTypes === 'text,text,text' && contract.submitDisabled === false && contract.errEmpty && contract.noBase && contract.noCOD,
    contract.cardTypes);

  const submitOk = await ev(`(() => {
    const btn = document.getElementById('bp-submit');
    if (!btn) return { ok: false };
    btn.click();
    return { ok: true };
  })()`);
  await sleep(2000);
  const afterSubmit = await ev(`({ alive: !!document.getElementById('bp-form'), bodyLen: document.body.innerText.length })`);
  check('点击提交后页面仍可交互（站点未拦截、未白屏）', submitOk.ok && afterSubmit.alive && afterSubmit.bodyLen > 200, `body ${afterSubmit.bodyLen}`);

  /* ---------- 5. 登录 / 注册 ---------- */
  await ev(`localStorage.removeItem('mathem.user.v1')`);
  await goto('/login/');
  const login = await ev(`(() => {
    const set = (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const e = document.getElementById('t-email'), p = document.getElementById('t-password');
    if (!e || !p) return { ok: false, why: '缺少登录字段' };
    set(e, 'kund@example.se'); set(p, 'hemligt123');
    document.querySelector('form button[type=submit]').click();
    return { ok: true };
  })()`);
  await sleep(1800);
  const loginState = await ev(`({ url: location.pathname, user: localStorage.getItem('mathem.user.v1') || 'null', toast: (document.querySelector('.toast') || {}).textContent || '' })`);
  check('老用户登录（输入账号密码直接成功）', login.ok && loginState.user !== 'null' && !/login/.test(loginState.url), loginState.toast.slice(0, 24));

  await ev(`localStorage.removeItem('mathem.user.v1')`);
  await goto('/register/');
  const reg = await ev(`(() => {
    const set = (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const form = document.querySelector('form:not(.searchbar)');
    if (!form) return { ok: false, why: '找不到注册表单' };
    const ins = [...form.querySelectorAll('input')].filter(x => x.type !== 'checkbox');
    // 注册表单字段顺序：姓名 / 邮箱 / 电话 / 密码 / 地址 / 邮编 / 城市
    if (ins.length < 7) return { ok: false, why: '注册字段不足 ' + ins.length };
    set(ins[0], 'Ny Kund'); set(ins[1], 'ny@example.se'); set(ins[2], '070-111 22 33');
    set(ins[3], 'losen123'); set(ins[4], 'Storgatan 1'); set(ins[5], '111 22'); set(ins[6], 'Stockholm');
    form.querySelectorAll('input[type=checkbox]').forEach(c => { if (!c.checked) c.click(); });
    form.querySelector('button[type=submit]').click();
    return { ok: true, fields: ins.length };
  })()`);
  await sleep(2000);
  const regState = await ev(`({ url: location.pathname, user: localStorage.getItem('mathem.user.v1') || 'null' })`);
  check('新用户注册成功（含条款勾选）', reg.ok && regState.user !== 'null', `${regState.url}`);

  /* ---------- 6. 收藏 ---------- */
  await goto('/products/16822-skanemejerier-farsk-lattmjolk-05/');
  const fav = await ev(`(() => {
    const b = document.querySelector('.pdp__fav, [aria-label*="avorit"]');
    if (!b) return { ok: false, why: '找不到收藏按钮' };
    b.click();
    return { ok: true };
  })()`);
  await sleep(700);
  const favState = await ev(`(JSON.parse(localStorage.getItem('mathem.favorites.v1') || '[]')).length`);
  check('商品详情可收藏', fav.ok && favState >= 1, `收藏 ${favState} 件`);

  /* ---------- 7. 页脚 cookie 弹窗 ---------- */
  await goto('/');
  await ev(`window.scrollTo(0, document.body.scrollHeight)`);
  await sleep(900);
  const cookieClick = await ev(`(() => {
    const b = [...document.querySelectorAll('.footer button')].find(x => /Hantera cookies/.test(x.textContent));
    if (!b) return { ok: false, why: '页脚没有 Hantera cookies 按钮' };
    b.click();
    return { ok: true };
  })()`);
  await sleep(800);
  const cookieState = await ev(`(() => {
    const m = document.querySelector('.cookie-modal');
    if (!m) return { open: false };
    const save = [...m.querySelectorAll('button')].find(b => /Spara/.test(b.textContent));
    if (save) save.click();
    return { open: true, toggles: m.querySelectorAll('.chip').length };
  })()`);
  await sleep(600);
  const cookieClosed = await ev(`!document.querySelector('.cookie-modal')`);
  check('页脚「Hantera cookies」按钮可开弹窗并保存', cookieClick.ok && cookieState.open && cookieState.toggles >= 3 && cookieClosed, `开关 ${cookieState.toggles}`);

  /* ---------- 8. 分页 ---------- */
  await goto('/products/');
  const paging = await ev(`(() => {
    const next = [...document.querySelectorAll('button')].find(b => /Nästa/.test(b.textContent));
    if (!next) return { ok: false, why: '找不到下一页' };
    next.click(); return { ok: true };
  })()`);
  await sleep(900);
  const pageState = await ev(`(() => { const t = (document.body.innerText.match(/Sida \\d+ av \\d+/) || [''])[0]; return { t, tiles: document.querySelectorAll('.tile, .prow').length }; })()`);
  check('列表页翻页可用', paging.ok && /Sida 2/.test(pageState.t), `${pageState.t} 卡片 ${pageState.tiles}`);

  /* ---------- 9. 移动端顶部汉堡菜单（原站手机版没有底部标签栏，导航靠汉堡 + mega 菜单） ---------- */
  await setViewport(375, 812, true);
  await goto('/categories/78-mejeri-ost-juice/');
  const hamburger = await ev(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Meny');
    if (!b) return { ok: false, why: '找不到汉堡按钮' };
    const box = b.getBoundingClientRect();
    b.click();
    return { ok: true, w: Math.round(box.width), h: Math.round(box.height) };
  })()`);
  await sleep(1200);
  const drawerOpen = await ev(`(() => {
    const d = document.querySelector('.drawer');           // 注意别匹配到 .drawer-scrim（它在前、且没有链接）
    return { open: !!d, links: d ? d.querySelectorAll('a').length : 0, noTabbar: !document.querySelector('.tabbar') };
  })()`);
  check('移动端汉堡菜单可打开分类抽屉（且无自造底部标签栏）',
    hamburger.ok && drawerOpen.open && drawerOpen.links > 0 && drawerOpen.noTabbar,
    `抽屉链接 ${drawerOpen.links} · 无 tabbar=${drawerOpen.noTabbar}`);

  close(); proc.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { }
  console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
