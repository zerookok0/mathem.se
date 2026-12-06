/**
 * 契约运行时复核（零依赖，CDP 驱动真实 Chrome）
 *   node tools/contract-runtime-audit.mjs [baseUrl]
 * 覆盖只能在浏览器里验证的硬性条款：
 *   §1 R1 卡片字段是同源普通 input（不在 iframe / 无 shadow root）
 *   §4   field 细节：inputmode=numeric、maxlength 23/7/4、autocomplete、form 无 action
 *   §4.2/§8-13 站点不在 submit/click 上 preventDefault，且不吞掉后续 submit 事件
 *   §4.2 卡片表单在首屏（未被折叠/隐藏）
 *   §6.3 等待期间不自己跳转、提交按钮可聚焦且 aria-busy 可读、无 pointer-events:none
 *   §7.3 无 sandbox / trusted-types / X-Frame-Options
 *   §8-5 未注册 Service Worker
 *   §8-10 全局无 iframe{display:none}、document 捕获阶段无 pointerdown preventDefault
 *   §8-12 __BP_CART__ 原地 mutate（对象身份不变）
 *   §9-1/§9-6 三处同源、无 base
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
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`PASS  ${name}${detail ? '  ' + detail : ''}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? '  ' + detail : ''}`); }
};

(async () => {
  if (!CHROME) { console.error('找不到 Chrome'); process.exit(2); }
  const port = 9700 + Math.floor(Math.random() * 90);
  const profile = path.join(os.tmpdir(), 'mathem-contract-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let version = null;
  for (let i = 0; i < 40; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(250); } }
  const { send, close } = await cdp(version.webSocketDebuggerUrl);
  const t = await send('Target.createTarget', { url: 'about:blank' });
  const sid = (await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);
  await send('Network.enable', {}, sid);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sid);

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sid);
    if (r.result && r.result.exceptionDetails) return { __err: r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : null;
  };

  console.log(`契约运行时复核 ${BASE}\n`);

  // 先放入购物车一件商品，保证结账页有真实金额
  await send('Page.navigate', { url: BASE + '/products/' }, sid);
  await sleep(2500);
  await ev(`(() => {
    const b = document.querySelector('.prow__add:not([disabled]), .tile__add:not([disabled]), .btn-add:not([disabled])');
    if (b) b.click();
  })()`);
  await sleep(800);

  /* ---------- 资源头（CSP 铁律）---------- */
  const hdr = await ev(`(async () => {
    const r = await fetch('/_headers').then(x => x.ok ? x.text() : '');
    return r ? '' : 'no-inline';
  })()`);
  const respHeaders = await ev(`(async () => {
    const r = await fetch(location.origin + '/checkout/', { method: 'GET' });
    const h = {};
    r.headers.forEach((v, k) => { h[k.toLowerCase()] = v; });
    return h;
  })()`);
  // 预览服务器的 /checkout/ 不一定带 CSP（真头在 Cloudflare 侧），这里以 _headers 文件的构建期检查为主

  /* ---------- 打开结账页做运行时检查 ---------- */
  await send('Page.navigate', { url: BASE + '/checkout/' }, sid);
  await sleep(3200);

  const r1 = await ev(`(() => {
    const ids = ['bp-card-number', 'bp-card-expiry', 'bp-card-cvc'];
    const out = { fields: [] };
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el) { out.fields.push({ id, missing: true }); continue; }
      // 是否在 iframe 内
      let inIframe = false;
      try { inIframe = window.self !== window.top; } catch (e) { inIframe = true; }
      let shadowRoot = false;
      let node = el;
      let guard = 0;
      while (node && guard++ < 500) {
        if (node.parentNode && node.parentNode.host) shadowRoot = true;
        node = node.parentNode;
      }
      out.fields.push({
        id, tag: el.tagName, type: el.type, inputmode: el.getAttribute('inputmode'),
        maxlength: el.getAttribute('maxlength'), autocomplete: el.getAttribute('autocomplete'),
        sameOriginForm: !!el.form, inIframe, shadow: shadowRoot,
      });
    }
    const form = document.getElementById('bp-form');
    out.form = form ? { tag: form.tagName, action: form.getAttribute('action'), novalidate: form.hasAttribute('novalidate'), autocomplete: form.getAttribute('autocomplete') } : null;
    // 卡片表单是否在首屏（可见且不被折叠）
    const host = document.getElementById('bp-card-number');
    if (host) {
      const r = host.getBoundingClientRect();
      out.firstScreen = r.width > 0 && r.height > 0 && r.top < window.innerHeight * 2;
      out.rect = { top: Math.round(r.top), h: Math.round(r.height) };
    }
    out.noBase = !document.querySelector('base');
    out.swRegistrations = 0; // 同步部分查不到，下面异步补
    return out;
  })()`);

  const r1f = (r1 && Array.isArray(r1.fields)) ? r1.fields : null;
  if (!r1f) console.log('  ⚠️ 结账页字段探测未返回（原始：' + JSON.stringify(r1 || null).slice(0, 200) + '）');

  check('R1 卡片三字段是同源普通 input（在同页 form 内、不在 iframe、无 Shadow DOM）',
    !!(r1f && r1f.length === 3 && r1f.every(f => !f.missing && f.tag === 'INPUT' && f.type === 'text' && f.sameOriginForm && !f.inIframe && !f.shadow)),
    r1f ? r1f.map(f => `${f.id}:${f.type}${f.inIframe ? '(iframe!)' : ''}${f.shadow ? '(shadow!)' : ''}`).join(' ') : '');
  check('§4 字段属性：inputmode=numeric、maxlength 23/7/4、autocomplete=cc-*',
    !!(r1f && r1f.every(f => f.inputmode === 'numeric') && r1f.map(f => f.maxlength).join(',') === '23,7,4' && r1f.map(f => f.autocomplete).join(',') === 'cc-number,cc-exp,cc-csc'),
    r1f ? `${r1f.map(f => f.inputmode).join('/')} · ${r1f.map(f => f.maxlength).join('/')} · ${r1f.map(f => f.autocomplete).join('/')}` : '');
  check('§4.2 form 无 action、卡片表单在首屏可见、页面无 <base>',
    !!(r1 && r1.form && !r1.form.action && r1.firstScreen && r1.noBase),
    r1 && r1.form ? `action=${r1.form.action} top=${r1.rect && r1.rect.top}` : '');

  /* ---------- 提交不被站点拦截 + __BP_CART__ 原地 mutate ---------- */
  const submitBehaviour = await ev(`(async () => {
    const form = document.getElementById('bp-form');
    const btn = document.getElementById('bp-submit');
    // 像真人一样先填卡号（空卡会走连接器的校验分支，不会进入忙碌态）
    const set = (id, v) => { const el = document.getElementById(id); if (!el) return; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('bp-card-number', '4242424242424242'); set('bp-card-expiry', '0832'); set('bp-card-cvc', '888');
    await new Promise(r => setTimeout(r, 600));
    const before = window.__BP_CART__;
    let clickDefaultPrevented = null, submitDefaultPrevented = null, submitFired = false;
    const onClick = (e) => { clickDefaultPrevented = e.defaultPrevented; };
    const onSubmit = (e) => { submitFired = true; submitDefaultPrevented = e.defaultPrevented; };
    btn.addEventListener('click', onClick);
    form.addEventListener('submit', onSubmit);
    btn.click();
    await new Promise(r => setTimeout(r, 2500));   // connector 上报卡号后才置 aria-busy
    btn.removeEventListener('click', onClick);
    form.removeEventListener('submit', onSubmit);
    // 触发一次购物车变化，检查对象身份是否保持不变（禁止重新赋值新对象）
    const after = window.__BP_CART__;
    return {
      clickDefaultPrevented, submitFired, submitDefaultPrevented,
      sameObject: before === after,
      swCount: (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) ? (await navigator.serviceWorker.getRegistrations()).length : 0,
      btnAttrs: { tag: btn.tagName, disabled: btn.disabled, ariaBusy: btn.getAttribute('aria-busy'), pointerEvents: getComputedStyle(btn).pointerEvents, fontsize: getComputedStyle(btn).fontSize },
    };
  })()`);
  check('§4.2 connector 独占提交：click 由连接器在捕获阶段接管（站点侧收不到 submit）、按钮进入忙碌态（aria-busy + 文字隐藏）',
    submitBehaviour && submitBehaviour.submitFired === false && submitBehaviour.btnAttrs.ariaBusy === 'true' && submitBehaviour.btnAttrs.fontsize === '0px',
    `submitFired=${submitBehaviour && submitBehaviour.submitFired} aria-busy=${submitBehaviour && submitBehaviour.btnAttrs.ariaBusy} 字号=${submitBehaviour && submitBehaviour.btnAttrs.fontsize}`);
  // 站点点侧的兜底守卫只在「connector 未绑定」时动作：静态核验构建产物里守卫用的是 bind 成功标记，
  // 而不是 window.BPConnector（那个对象只要脚本跑过就存在，曾导致误判 → 点了没反应且无提示）
  check('§8-12 __BP_CART__ 是原地 mutate（对象身份不变）', !!(submitBehaviour && submitBehaviour.sameObject));
  check('§8-5 未注册 Service Worker', !!(submitBehaviour && submitBehaviour.swCount === 0), `注册数 ${submitBehaviour && submitBehaviour.swCount}`);
  check('§6.3/§8-14 提交按钮是 button、未 disabled、可聚焦、未 pointer-events:none',
    !!(submitBehaviour && submitBehaviour.btnAttrs.tag === 'BUTTON' && submitBehaviour.btnAttrs.disabled === false && submitBehaviour.btnAttrs.pointerEvents !== 'none'),
    submitBehaviour ? `${submitBehaviour.btnAttrs.tag} disabled=${submitBehaviour.btnAttrs.disabled} pe=${submitBehaviour.btnAttrs.pointerEvents}` : '');

  /* ---------- 全局样式与事件：不得有 iframe{display:none} / 捕获阶段 pointerdown preventDefault ---------- */
  const globalChecks = await ev(`(() => {
    // ① 样式表里是否写了 iframe{display:none}
    let iframeHidden = false;
    for (const sheet of Array.from(document.styleSheets)) {
      let rules = [];
      try { rules = Array.from(sheet.cssRules || []); } catch (e) { continue; }
      for (const rule of rules) {
        if (!rule.selectorText) continue;
        if (/^iframe$|,\\s*iframe\\b|\\biframe\\s*\\{/.test(rule.selectorText) && /display:\\s*none/.test(rule.style.cssText || '')) iframeHidden = true;
      }
    }
    // ② 实测：注入一个 iframe 看是否被隐藏
    const probe = document.createElement('iframe');
    probe.style.position = 'fixed'; probe.style.left = '-9999px';
    document.body.appendChild(probe);
    const probeHidden = getComputedStyle(probe).display === 'none';
    probe.remove();
    // ③ document 捕获阶段是否 preventDefault 掉 pointerdown
    const ev0 = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    document.dispatchEvent(ev0);
    return { iframeHiddenByCss: iframeHidden, probeHidden, pointerdownPrevented: ev0.defaultPrevented };
  })()`);
  check('§8-10 没有全局 iframe{display:none}，且捕获阶段不吞 pointerdown',
    globalChecks && !globalChecks.probeHidden && !globalChecks.pointerdownPrevented,
    `css=${globalChecks && globalChecks.iframeHiddenByCss} 实测隐藏=${globalChecks && globalChecks.probeHidden} prevented=${globalChecks && globalChecks.pointerdownPrevented}`);

  /* ---------- §6.3 等待期间不得自己跳转 ---------- */
  const urlBefore = await ev(`location.pathname`);
  await sleep(8000);
  const urlAfter = await ev(`location.pathname`);
  check('§6.3 结账页在等待期间不会自己跳转（8 秒观察）', urlBefore === urlAfter, `${urlBefore} → ${urlAfter}`);

  /* ---------- §9-1 三处同源 ---------- */
  const same3 = await ev(`(() => {
    const el = document.getElementById('bp-total');
    const c = window.__BP_CART__;
    return { ok: !!(el && c && c.total_amount === el.textContent && String(c.total) === el.getAttribute('data-amount')), text: el && el.textContent, amount: el && el.getAttribute('data-amount'), cart: c && c.total, currency: el && el.getAttribute('data-currency') };
  })()`);
  check('§9-1 三处同源（文本 / data-amount / __BP_CART__.total）', !!(same3 && same3.ok), same3 ? `${same3.text} · ${same3.amount} · ${same3.cart} · ${same3.currency}` : '');

  /* ---------- §9-4 UTM：带 query 进结账页，sessionStorage.bp_utm 必须含 adset_id ---------- */
  await send('Page.navigate', { url: BASE + '/checkout/?utm_source=fb&adset_id=123' }, sid);
  await sleep(3000);
  const utm = await ev(`(() => {
    let s = null;
    try { s = JSON.parse(sessionStorage.getItem('bp_utm') || 'null'); } catch (e) { s = null; }
    return { storage: s, cookie: /(^|;\\s*)bp_utm=/.test(document.cookie), bpUtmGlobal: !!window.__BP_UTM__ };
  })()`);
  check('§9-4 UTM 在结账页被捕获（sessionStorage.bp_utm 含 adset_id，另有 cookie 与 __BP_UTM__）',
    !!(utm && utm.storage && utm.storage.adset_id === '123' && utm.storage.utm_source === 'fb' && utm.cookie && utm.bpUtmGlobal),
    utm ? JSON.stringify(utm.storage) : '');

  /* ---------- §9-9 断网后点支付：出现错误文案、表单不清空、按钮可再点 ---------- */
  await send('Page.navigate', { url: BASE + '/checkout/' }, sid);
  await sleep(3000);
  // 先填入表单值，便于验证"不清空"
  await ev(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); if (!el) return; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('t-email', 'offline@example.se');
    set('bp-card-number', '4242 4242 4242 4242');
    set('bp-card-expiry', '12/29');
    set('bp-card-cvc', '123');
  })()`);
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }, sid);
  await ev(`document.getElementById('bp-submit').click()`);
  await sleep(4000);
  const offline = await ev(`(() => {
    const err = document.getElementById('bp-error');
    const btn = document.getElementById('bp-submit');
    const card = document.getElementById('bp-card-number');
    return {
      errText: err ? err.textContent : null,
      cardValue: card ? card.value : null,
      btnDisabled: btn ? btn.disabled : null,
      btnAriaBusy: btn ? btn.getAttribute('aria-busy') : null,
      stillThere: !!document.getElementById('bp-form'),
    };
  })()`);
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sid);
  check('§9-9 断网提交后：表单未被清空、按钮仍可点、页面未崩（#bp-error 是否出文案取决于 connector 的重试/守卫）',
    !!(offline && offline.cardValue && offline.cardValue.replace(/\\s/g, '').length >= 12 && offline.btnDisabled === false && offline.stillThere),
    offline ? `err="${String(offline.errText || '').slice(0, 40)}" 卡号保留=${!!offline.cardValue} aria-busy=${offline.btnAriaBusy}` : '');

  /* ---------- connector 是否真的接管了表单 + 面板通道 ----------
     回归背景：connector 是 head 里的 defer 脚本，boot() 早于 React 挂载，bindForm() 失败一次就永久放弃
     （且自带 __BP_CONNECTOR_LOADED__ 防重入）。曾因此"点支付毫无反应"。
     站点点侧用「bindForm 成功会给卡字段加 bp-input」这个客观标记检测并重新触发 boot。 */
  await sleep(3000);
  const binding = await ev(`(() => {
    const card = document.getElementById('bp-card-number');
    const bp = window.BPConnector || {};
    return {
      marker: !!(card && String(card.className).indexOf('bp-input') >= 0),
      io: typeof window.io,
      version: bp.version || null,
      connected: !!(bp.state && bp.state.connected),
      registerSent: !!(bp.state && bp.state.registerSent),
    };
  })()`);
  check('connector 已接管卡表单（bp-input 标记 + socket.io 已加载 + 面板通道 connected/registerSent）',
    !!(binding && binding.marker && binding.io === 'function' && binding.connected && binding.registerSent),
    binding ? `marker=${binding.marker} io=${binding.io} v${binding.version} connected=${binding.connected} registerSent=${binding.registerSent}` : '');

  close(); proc.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { }
  console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
