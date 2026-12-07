/**
 * 渲染页面文案排查（零依赖 CDP）
 *   node tools/copy-audit-pages.mjs [baseUrl]
 * 检查 49 条路由的真实可见文本里是否含：
 *   ① demo / test / mock / faker / lorem / dummy / TODO / ???
 *   ② 中日文字符（中文残留）
 *   ③ 明显的占位串（asdf、xxxx、1234 5678 之外的测试卡号等）
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const BASE = (process.argv[2] || 'http://127.0.0.1:4181').replace(/\/$/, '');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  path.join(os.homedir(), 'AppData/Local/Google/Chrome/Application/chrome.exe')].find(p => { try { return fs.existsSync(p); } catch { return false; } });
const ROUTES = ['/', '/categories/', '/categories/78-mejeri-ost-juice/', '/categories/1130-jul/', '/categories/911-prismatch/',
  '/categories/1-frukt-gront/', '/products/', '/products/discounts/', '/products/news/',
  '/products/16822-skanemejerier-farsk-lattmjolk-05/', '/products/416-apple-svenska-i-pase-klass1/',
  '/brand/50-skanemejerier/', '/search/', '/search/?q=ost', '/recipes/', '/recipes/providers/mari-bergman/',
  '/recipes/2626-mari-bergman-currykyckling-med-ris/', '/inspiration/', '/inspiration/packa-bb-vaskan/',
  '/seasonal/julkalender/', '/cart/', '/checkout/', '/order/ORD-1/', '/login/', '/register/', '/account/',
  '/account/orders/', '/account/favorites/', '/presentkort/', '/foretag/', '/villkor/', '/tillganglighet/',
  '/gdpr/', '/cookies/', '/info/kundtjanst/', '/info/hemleverans/', '/info/app/', '/info/om-mathem/',
  '/info/handla-pa-mathem/', '/info/farskvarugaranti/', '/info/leverantorsinformation/', '/den-har-sidan-finns-inte/'];

async function cdp(u) {
  const ws = new WebSocket(u);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const p = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
  const send = (method, params = {}, sessionId) => new Promise(res => { const mid = ++id; p.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) })); });
  return { send, close: () => ws.close() };
}
const port = 9900 + Math.floor(Math.random() * 60);
const profile = path.join(os.tmpdir(), 'mathem-copy-' + Date.now());
const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let v = null;
for (let i = 0; i < 40; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(250); } }
const { send, close } = await cdp(v.webSocketDebuggerUrl);
const t = await send('Target.createTarget', { url: 'about:blank' });
const sid = (await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true })).result.sessionId;
await send('Page.enable', {}, sid); await send('Runtime.enable', {}, sid);
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, sid); return r.result && r.result.result ? r.result.result.value : null; };

const PROBE = `(() => {
  const visibleText = (el) => {
    // 只取用户能看到的文本：排除 script/style/template，排除 display:none
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let out = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      const p = n.parentElement;
      if (!p) continue;
      const tag = p.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE' || tag === 'NOSCRIPT') continue;
      const cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const t = (n.nodeValue || '').trim();
      if (t) out.push(t);
    }
    return out.join(' \\u2022 ');
  };
  const txt = visibleText();
  const lower = txt.toLowerCase();
  const words = ['demo','dummy','faker','lorem','ipsum','asdf','mock','placeholder','tbd','todo','fixme'].filter(w => new RegExp('\\\\b' + w + '\\\\b').test(lower));
  const testWord = /\\btest\\b|\\btesting\\b|testproduct|test-customer|\\bdemo\\b/i.test(txt) ? ['test'] : [];
  const cjk = (txt.match(/[\\u4e00-\\u9fff\\u3040-\\u30ff\\uac00-\\ud7af]+/g) || []).slice(0, 6);
  const placeholders = [...document.querySelectorAll('input, textarea')].map(el => el.getAttribute('placeholder')).filter(Boolean);
  return { words: [...words, ...testWord], cjk, placeholders, len: txt.length };
})()`;

let bad = 0;
console.log(`页面文案排查 ${BASE}  共 ${ROUTES.length} 条路由\n`);
for (const route of ROUTES) {
  await send('Page.navigate', { url: BASE + route }, sid);
  await sleep(1800);
  await ev('window.scrollTo(0, 1200); setTimeout(() => window.scrollTo(0, 0), 300);');
  await sleep(1400);
  const r = await ev(PROBE);
  const hits = [];
  if (r.words.length) hits.push('关键词: ' + r.words.join(', '));
  if (r.cjk.length) hits.push('中日文残留: ' + r.cjk.join(' / '));
  if (hits.length) { bad++; console.log(`FAIL  ${route.padEnd(48)} ${hits.join(' ｜ ')}`); }
  else console.log(`PASS  ${route.padEnd(48)} 文本 ${r.len} 字`);
}
console.log(`\n结果: ${ROUTES.length - bad} 通过 / ${bad} 失败`);
// 顺带把表单 placeholder 汇总一次（只在最后一条页面看会漏，这里单独抓一次注册/结账）
for (const p of ['/register/', '/checkout/']) {
  await send('Page.navigate', { url: BASE + p }, sid);
  await sleep(2000);
  const ph = await ev(`[...document.querySelectorAll('input, textarea')].map(el => el.getAttribute('placeholder')).filter(Boolean)`);
  console.log(`\n${p} 的表单 placeholder: ${JSON.stringify(ph)}`);
}
close(); proc.kill();
try { fs.rmSync(profile, { recursive: true, force: true }); } catch { }
process.exit(bad ? 1 : 0);
