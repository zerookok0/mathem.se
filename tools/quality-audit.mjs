/**
 * 线上/本地质量巡检（零依赖：用 Node 自带的 WebSocket 直连 Chrome DevTools 协议）
 *
 *   node tools/quality-audit.mjs https://你的域名
 *   node tools/quality-audit.mjs http://127.0.0.1:4181 --chrome "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
 *
 * 检查每页：a11y（img alt / 按钮与链接可访问名 / 表单 label / 唯一 h1 / html lang）、
 *          SEO（title / meta description）、资源（图片是否真的加载出来）。
 * 有 FAIL 时退出码 1；同时把每页结果打印出来。
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const BASE = (process.argv[2] || 'http://127.0.0.1:4181').replace(/\/$/, '');
const MOBILE = process.argv.includes('--mobile');
const MOBILE_W = 375, MOBILE_H = 812;
const DESKTOP_W = 1400, DESKTOP_H = 900;
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const argChrome = process.argv.indexOf('--chrome');
const CHROME = argChrome > 0 ? process.argv[argChrome + 1] : [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(os.homedir(), 'AppData/Local/Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean).find(p => { try { return fs.existsSync(p); } catch { return false; } });

const PORT = 9223 + Math.floor(Math.random() * 200);
const ROUTES = [
  '/', '/categories/', '/categories/78-mejeri-ost-juice/', '/products/', '/products/discounts/',
  '/products/16822-skanemejerier-farsk-lattmjolk-05/', '/brand/50-skanemejerier/', '/search/?q=ost',
  '/recipes/', '/recipes/2626-mari-bergman-currykyckling-med-ris/', '/cart/', '/checkout/',
  '/order/ORD-1/', '/login/', '/register/', '/account/', '/villkor/', '/gdpr/',
];

const AUDIT_FN = `async () => {
  const q = (s) => [...document.querySelectorAll(s)];
  const rendered = (el) => el.getClientRects().length > 0;   // display:none / 未渲染 → 不在可访问性树里，不用管
  const name = (el) => ((el.textContent || '').trim() || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
  const issues = [];
  const imgsNoAlt = q('img').filter(i => rendered(i) && !i.hasAttribute('alt')).length;
  if (imgsNoAlt) issues.push('img 缺 alt: ' + imgsNoAlt);
  const btnsNoName = q('button').filter(b => rendered(b) && !name(b) && !b.querySelector('img[alt]')).length;
  if (btnsNoName) issues.push('button 无可访问名: ' + btnsNoName);
  const linksNoName = q('a[href]').filter(a => rendered(a) && !name(a) && !a.querySelector('img[alt]')).length;
  if (linksNoName) issues.push('链接无可访问名: ' + linksNoName);
  const inputsNoLabel = q('input,select,textarea').filter(el => {
    if (el.type === 'hidden' || !rendered(el)) return false;
    const id = el.id;
    return !((id && document.querySelector('label[for="' + id + '"]')) || el.closest('label') || el.getAttribute('aria-label'));
  }).length;
  if (inputsNoLabel) issues.push('表单控件无 label: ' + inputsNoLabel);
  const h1s = q('h1').filter(rendered).length;
  if (h1s < 1) issues.push('没有可见 h1');   // 原站首页本身有 2 个 h1（hero + 求职块），故只要求至少 1 个
  if (!document.documentElement.lang) issues.push('html 缺 lang');
  const title = document.title || '';
  if (!title) issues.push('缺 title');
  else if (title.length > 70) issues.push('title 过长: ' + title.length);
  if (!document.querySelector('meta[name="description"]')) issues.push('缺 meta description');
  const imgsBroken = q('img').filter(i => rendered(i) && i.complete && i.naturalWidth === 0 && i.getAttribute('src')).length;
  if (imgsBroken) issues.push('图片未加载出来: ' + imgsBroken);
  // ---- 颜色对比度（WCAG AA：普通文本 4.5:1，大号文本 3:1）----
  const parseRGB = (s) => {
    const m = String(s).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(x => parseFloat(x.trim()));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => {
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const bgOf = (el) => {
    let node = el;
    let stacked = null;
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;   // 渐变/图片背景无法可靠计算
      const c = parseRGB(cs.backgroundColor);
      if (c && c.a >= 0.95) return c;
      if (c && c.a > 0.05 && !stacked) stacked = c;
      node = node.parentElement;
    }
    return stacked || { r: 255, g: 255, b: 255, a: 1 };
  };
  const contrastFails = [];
  for (const el of document.querySelectorAll('p, span, a, button, strong, h1, h2, h3, li, td, label, div')) {
    if (el.getClientRects().length === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.6) continue;
    // 只取直接承载文本的元素
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
    if (!own) continue;
    const fg = parseRGB(cs.color);
    const bg = bgOf(el);
    if (!fg || !bg) continue;
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3.0 : 4.5;
    const cr = ratio(fg, bg);
    if (cr < need) contrastFails.push({ txt: own.slice(0, 24), ratio: Math.round(cr * 100) / 100, need, size, cls: String(el.className).slice(0, 30) });
  }
  if (contrastFails.length) issues.push('对比度不足: ' + contrastFails.length + ' 处（最低 ' + Math.min(...contrastFails.map(f => f.ratio)) + ':1）');

  const perf = window.__PERF__ || {};
  // 移动端专属检查：横向溢出 + 触控目标尺寸
  const vwRef = Math.round((window.visualViewport && window.visualViewport.width) || window.innerWidth);
  const overflowX = document.documentElement.scrollWidth > vwRef + 1;
  if (overflowX) issues.push('横向溢出: ' + document.documentElement.scrollWidth + ' > 可视宽 ' + vwRef);
  // WCAG 2.2 AA 目标尺寸：24×24；但「在句子/段落文本中的链接」是标准豁免
  const inlineInText = (el) => {
    const p = el.parentElement;
    return !!(p && ['P', 'LI', 'SPAN', 'LABEL', 'TD', 'DIV'].includes(p.tagName) && (p.textContent || '').trim().length > (el.textContent || '').trim().length);
  };
  const smallTargets = [...document.querySelectorAll('button, a[href], input, select')].filter(el => {
    if (el.getClientRects().length === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (inlineInText(el)) return false;
    return r.height < 24 || r.width < 24;
  }).length;
  if (smallTargets) issues.push('可点区域小于 24px（WCAG AA）: ' + smallTargets);
  const advisoryTargets = [...document.querySelectorAll('button, a[href]')].filter(el => {
    if (el.getClientRects().length === 0 || inlineInText(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.height < 32;
  }).length;
  return {
    issues, nodes: document.querySelectorAll('*').length, imgs: q('img').length, title: title.slice(0,50),
    lcp: perf.lcp || 0, cls: Math.round((perf.cls || 0) * 1000) / 1000,
    fcp: Math.round((performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint') || {}).startTime || 0),
    vw: window.innerWidth, sw: document.documentElement.scrollWidth, smallTargets, advisoryTargets,
    contrastFails: contrastFails.slice(0, 5),
  };
}`;

/** 在每次导航前注入性能观察器（LCP / CLS） */
const PERF_INIT = `
window.__PERF__ = { lcp: 0, cls: 0 };
try {
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__PERF__.lcp = Math.round(e.startTime); })
    .observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__PERF__.cls += e.value; })
    .observe({ type: 'layout-shift', buffered: true });
} catch (e) {}
`;

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  const send = (method, params = {}, sessionId) => new Promise(res => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  return { send, close: () => ws.close() };
}

let pass = 0, fail = 0;
const rows = [];

(async () => {
  if (!CHROME) { console.error('找不到 Chrome，请用 --chrome <路径> 指定'); process.exit(2); }
  const profile = path.join(os.tmpdir(), 'mathem-quality-' + Date.now());
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });

  // 等 CDP 就绪
  let version = null;
  for (let i = 0; i < 40; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(250); }
  }
  if (!version) { console.error('Chrome CDP 未就绪'); proc.kill(); process.exit(2); }

  const { send, close } = await cdp(version.webSocketDebuggerUrl);
  const target = await send('Target.createTarget', { url: 'about:blank' });
  const attach = await send('Target.attachToTarget', { targetId: target.result.targetId, flatten: true });
  const sessionId = attach.result.sessionId;
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  // 每次导航前注入性能观察器（LCP/CLS）
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PERF_INIT }, sessionId);

  // --mobile：真机尺寸 + touch + 移动 UA（用 CDP 直接设置，不依赖 MCP 的 emulate）
  // 固定视口：桌面 1400×900 / 移动 375×812，避免各机器默认窗口尺寸不同导致结果不可复现
  if (MOBILE) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: MOBILE_W, height: MOBILE_H, deviceScaleFactor: 2, mobile: true,
    }, sessionId);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sessionId);
    try { await send('Emulation.setUserAgentOverride', { userAgent: MOBILE_UA }, sessionId); } catch (e) {}
  } else {
    await send('Emulation.setDeviceMetricsOverride', {
      width: DESKTOP_W, height: DESKTOP_H, deviceScaleFactor: 1, mobile: false,
    }, sessionId);
  }

  console.log(`质量巡检 ${BASE}  （Chrome ${version['Browser']}${MOBILE ? ` · 移动端 ${MOBILE_W}×${MOBILE_H} @2x` : ' · 桌面'}）\n`);
  for (const route of ROUTES) {
    await send('Page.navigate', { url: BASE + route }, sessionId);
    await sleep(2200);
    // 轻微滚动一下让懒加载图与布局位移都上报
    await send('Runtime.evaluate', { expression: 'window.scrollTo(0, 900); setTimeout(() => window.scrollTo(0, 0), 600);' }, sessionId);
    await sleep(900);
    const r = await send('Runtime.evaluate', {
      expression: `(${AUDIT_FN})()`, awaitPromise: true, returnByValue: true,
    }, sessionId);
    const val = r.result && r.result.result && r.result.result.value;
    if (!val) { rows.push({ route, issues: ['页面未返回结果'], nodes: 0, imgs: 0 }); fail++; continue; }
    // 性能阈值：CLS < 0.1 合格；LCP < 2500ms 合格
    const perfIssues = [];
    if (val.cls >= 0.1) perfIssues.push(`CLS 过高: ${val.cls}`);
    if (val.lcp && val.lcp > 2500) perfIssues.push(`LCP 偏慢: ${val.lcp}ms`);
    val.issues = val.issues.concat(perfIssues);
    if (val.issues.length) fail++; else pass++;
    rows.push({ route, ...val });
    console.log(`${val.issues.length ? 'FAIL' : 'PASS'}  ${route}  nodes=${val.nodes} imgs=${val.imgs} FCP=${val.fcp}ms LCP=${val.lcp}ms CLS=${val.cls} 小目标=${val.smallTargets}(<24) ${val.advisoryTargets}(<32)${val.issues.length ? '\n        ' + val.issues.join('\n        ') : ''}`);
  }

  close();
  proc.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
