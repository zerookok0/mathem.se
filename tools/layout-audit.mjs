/**
 * 布局/遮挡几何巡检（零依赖，CDP 驱动真实 Chrome）
 *   node tools/layout-audit.mjs [baseUrl] [--mobile] [--selftest]
 *
 * 专门抓「同类问题」：
 *   A. 小图标被宽泛规则放大（width/height 属性 12px 却渲染成 89px —— 曾把商品图整个盖住）
 *   B. 绝对定位浮层遮住卡内主图（角标/徽章/收藏钮/加号/stepper 等）
 *   C. 横向溢出（scrollWidth > innerWidth），移动端尤甚
 *   D. 元素跑出视口左右边界
 *   E. 被 overflow:hidden 裁掉且没有省略号的长文本（可能藏内容）
 *
 * --selftest：注入一个合成坏例（把某张图撑到 400px + 加一个覆盖浮层），
 *             验证巡检确实能抓到；抓不到就退出码 2（仪器无效）。
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const ARGS = process.argv.slice(2);
const BASE = (ARGS.find(a => !a.startsWith('--')) || 'http://127.0.0.1:4181').replace(/\/$/, '');
const MOBILE = ARGS.includes('--mobile');
const SELFTEST = ARGS.includes('--selftest');
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  path.join(os.homedir(), 'AppData/Local/Google/Chrome/Application/chrome.exe')].filter(Boolean).find(p => { try { return fs.existsSync(p); } catch { return false; } });

const ROUTES = [
  '/', '/categories/', '/categories/78-mejeri-ost-juice/', '/categories/1130-jul/', '/categories/911-prismatch/',
  '/products/', '/products/discounts/', '/products/news/',
  '/products/16822-skanemejerier-farsk-lattmjolk-05/', '/products/416-apple-svenska-i-pase-klass1/',
  '/brand/50-skanemejerier/', '/search/?q=ost',
  '/recipes/', '/recipes/2626-mari-bergman-currykyckling-med-ris/', '/recipes/providers/mari-bergman/',
  '/inspiration/', '/inspiration/packa-bb-vaskan/', '/seasonal/julkalender/',
  '/cart/', '/checkout/', '/order/ORD-1/', '/login/', '/register/', '/account/',
  '/presentkort/', '/foretag/', '/villkor/', '/tillganglighet/', '/gdpr/', '/cookies/',
  '/info/kundtjanst/', '/info/hemleverans/', '/info/app/', '/info/om-mathem/',
];

const PROBE = `(() => {
  // 参照宽必须用 visualViewport：移动端内容撑宽时 innerWidth 会一起膨胀，
  // 用 innerWidth 判断「scrollWidth > innerWidth」会恒为假，等于漏检（曾因此漏掉头部超出 145px）。
  const vw = Math.round((window.visualViewport && window.visualViewport.width) || window.innerWidth);
  const vh = window.innerHeight;
  const out = { A: [], B: [], C: [], D: [], E: [] };
  const vis = (el) => el.getClientRects().length > 0;
  const box = (el) => el.getBoundingClientRect();
  const label = (el) => (el.tagName + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')).slice(0, 60);

  // ---- A. 小图标被放大：① 有 width/height 属性声明为小尺寸却被渲染得很大；② 位于「小图标容器」内却很大
  const ICON_HOSTS = '.prow__classifiers, .tile__classifier, .footer__badges, .pay-icons, .tile__fav, .header__actions, .tabbar, .pdp__classifiers, .bp-brands';
  for (const el of document.querySelectorAll('img')) {
    if (!vis(el)) continue;
    const b = box(el);
    const ah = Number(el.getAttribute('height')) || 0;
    const inIconHost = !!el.closest(ICON_HOSTS);
    const declaredSmall = ah > 0 && ah <= 40;
    if (!declaredSmall && !inIconHost) continue;
    const limit = declaredSmall ? Math.max(ah * 3, ah + 24) : 32;
    if (b.height > limit) {
      out.A.push({ el: label(el), 依据: declaredSmall ? ('声明 ' + el.getAttribute('width') + 'x' + ah) : '小图标容器内', 实际: Math.round(b.width) + 'x' + Math.round(b.height), src: String(el.getAttribute('src') || '').slice(-34) });
    }
  }

  // ---- B. 浮层遮住卡内主图
  const cards = document.querySelectorAll('.kcard, .tile, .recipe-card, .pdp__gallery, .article-card, .allt-card');
  for (const card of cards) {
    if (!vis(card)) continue;
    const imgs = [...card.querySelectorAll('img')].filter(i => vis(i) && i.getBoundingClientRect().width > 60);
    if (!imgs.length) continue;
    const main = imgs[0];
    const mb = box(main); const mArea = mb.width * mb.height;
    if (mArea <= 0) continue;
    const overlays = [...card.querySelectorAll('*')].filter(el => {
      if (el === main || el.contains(main)) return false;
      const cs = getComputedStyle(el);
      if (cs.position !== 'absolute' && cs.position !== 'fixed') return false;
      if (!vis(el)) return false;
      return el.querySelectorAll('img').length > 0 || el.tagName === 'IMG';
    });
    let covered = 0;
    for (const o of overlays) {
      const ob = box(o);
      const w = Math.max(0, Math.min(mb.right, ob.right) - Math.max(mb.left, ob.left));
      const h = Math.max(0, Math.min(mb.bottom, ob.bottom) - Math.max(mb.top, ob.top));
      covered += w * h;
    }
    const ratio = covered / mArea;
    if (ratio > 0.4) out.B.push({ 卡: label(card), 主图: Math.round(mb.width) + 'x' + Math.round(mb.height), 被遮: Math.round(ratio * 100) + '%', 浮层数: overlays.length });
  }

  // ---- C. 横向溢出
  const de = document.documentElement;
  if (de.scrollWidth > vw + 1) out.C.push({ 文档: de.scrollWidth + ' > ' + vw });
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflow === 'hidden' || cs.overflowX === 'hidden') continue;
    if (el.scrollWidth > el.clientWidth + 4 && el.clientWidth > 0) {
      const b = box(el);
      if (b.width > vw * 0.6 && el.scrollWidth > vw * 0.8) out.C.push({ el: label(el), 滚动宽: el.scrollWidth, 可视宽: el.clientWidth });
    }
  }

  // ---- D. 跑出视口左右边界
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' && cs.right === 'auto' && cs.left === 'auto') continue;
    const b = box(el);
    if (b.width === 0 || b.height === 0) continue;
    if (b.right > vw + 2 || b.left < -2) {
      // 轮播/抽屉轨道等被父级 overflow 裁掉的不算
      let p = el.parentElement, clipped = false;
      while (p && p !== document.body) {
        const pcs = getComputedStyle(p);
        if (pcs.overflowX !== 'visible' || pcs.overflow === 'hidden') { clipped = true; break; }
        p = p.parentElement;
      }
      if (!clipped) out.D.push({ el: label(el), 位置: Math.round(b.left) + '..' + Math.round(b.right), 视口: vw });
    }
  }

  // ---- E. 被裁掉且无省略号的长文本
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el) || el.children.length > 0) continue;
    const t = (el.textContent || '').trim();
    if (t.length < 8) continue;
    const cs = getComputedStyle(el);
    if (cs.overflow !== 'hidden' && cs.overflowX !== 'hidden') continue;
    if (cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none') continue;
    if (el.scrollWidth > el.clientWidth + 20 && el.clientWidth > 0) out.E.push({ el: label(el), 文本: t.slice(0, 30), 滚动宽: el.scrollWidth, 可视宽: el.clientWidth });
  }

  return { vw, vh, docW: de.scrollWidth, counts: { A: out.A.length, B: out.B.length, C: out.C.length, D: out.D.length, E: out.E.length }, samples: { A: out.A.slice(0, 3), B: out.B.slice(0, 3), C: out.C.slice(0, 3), D: out.D.slice(0, 3), E: out.E.slice(0, 3) } };
})()`;

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}, sessionId) => new Promise(res => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) })); });
  return { send, close: () => ws.close() };
}

let fail = 0;
(async () => {
  if (!CHROME) { console.error('找不到 Chrome'); process.exit(2); }
  const port = 9150 + Math.floor(Math.random() * 120);
  const profile = path.join(os.tmpdir(), 'mathem-layout-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let v = null;
  for (let i = 0; i < 40; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(250); } }
  const { send, close } = await cdp(v.webSocketDebuggerUrl);
  const t = await send('Target.createTarget', { url: 'about:blank' });
  const sid = (await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send('Page.enable', {}, sid); await send('Runtime.enable', {}, sid);
  if (MOBILE) {
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }, sid);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sid);
  } else {
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
  }
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sid); return r.result && r.result.result ? r.result.result.value : null; };

  const tag = MOBILE ? '移动 375×812@2x' : '桌面 1400×900';
  console.log(`布局/遮挡几何巡检 ${BASE} · ${tag}${SELFTEST ? ' · 自检模式（注入合成坏例）' : ''}\n`);

  const routes = SELFTEST ? ['/products/discounts/'] : ROUTES;
  for (const route of routes) {
    await send('Page.navigate', { url: BASE + route }, sid);
    await sleep(1800);
    await ev(`window.scrollTo(0, 1200); setTimeout(() => window.scrollTo(0, 0), 400);`);
    await sleep(1400);
    if (SELFTEST) {
      // 合成坏例：① 角标放大到 90px（必须同时放开 max-height —— max-height 会压过 height 的 !important）
      //           ② 商品图撑到 400px  ③ 覆盖主图的浮层
      await ev(`(() => {
        const st = document.createElement('style');
        st.textContent = '.tile__classifier img, .prow__cls { width: 90px !important; height: 90px !important; max-width: none !important; max-height: none !important; }'
          + ' .tile__media img:not(.tile__classifier img), .prow__media img:not(.prow__cls) { width: 400px !important; height: 400px !important; max-width: none !important; max-height: none !important; }';
        document.head.appendChild(st);
        const card = document.querySelector('.tile, .kcard');
        if (card) {
          const ov = document.createElement('div');
          ov.style.cssText = 'position:absolute;left:0;top:0;width:300px;height:300px;z-index:5';
          const ic = document.createElement('img'); ic.src = '/favicons/mathem/favicon.png'; ov.appendChild(ic);
          card.appendChild(ov);
        }
      })()`);
      await sleep(600);
    }
    const r = await ev(PROBE);
    const total = r ? (r.counts.A + r.counts.B + r.counts.C + r.counts.D + r.counts.E) : 0;
    const bad = SELFTEST ? total > 0 : total > 0;
    if (bad && !SELFTEST) fail++;
    console.log(`${SELFTEST ? (total > 0 ? 'PASS(抓到坏例)' : 'FAIL(没抓到)') : (total ? 'FAIL' : 'PASS')}  ${route.padEnd(50)} A放大=${r ? r.counts.A : '?'} B遮挡=${r ? r.counts.B : '?'} C横向=${r ? r.counts.C : '?'} D出界=${r ? r.counts.D : '?'} E裁字=${r ? r.counts.E : '?'}  文档宽=${r ? r.docW : '?'}/${r ? r.vw : '?'}`);
    if (total) {
      for (const k of ['A', 'B', 'C', 'D', 'E']) {
        for (const s of (r.samples[k] || [])) console.log(`        [${k}] ${JSON.stringify(s)}`);
      }
    }
    if (SELFTEST) { console.log(`\n自检结论：${total > 0 ? '巡检有效（能抓到放大的图标与覆盖浮层）' : '巡检无效，需修工具'}`); close(); proc.kill(); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { } process.exit(total > 0 ? 0 : 2); }
  }

  close(); proc.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { }
  console.log(`\n结果: ${routes.length - fail} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
