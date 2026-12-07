/**
 * 全站自检（零依赖，Node 自带 WebSocket 直连 Chrome DevTools 协议）
 *   node tools/site-audit.mjs [baseUrl]
 *
 * 对每条路由做：
 *   ① HTTP/SPA 加载是否成功、是否 404 页
 *   ② 页面结构：h1、内容块数量（商品卡/行/食谱卡/文章卡/正文段）
 *   ③ 图片：引用数 / 已加载 / 破图
 *   ④ 控制台报错（Runtime.exceptionThrown + console.error + Log 错误）
 *   ⑤ 网络失败（status>=400 的响应、loadingFailed）
 * 有失败项退出码 1。
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const BASE = (process.argv[2] || 'http://127.0.0.1:4181').replace(/\/$/, '');
const MOBILE = process.argv.includes('--mobile');
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(os.homedir(), 'AppData/Local/Google/Chrome/Application/chrome.exe'),
].filter(Boolean).find(p => { try { return fs.existsSync(p); } catch { return false; } });

const ROUTES = [
  '/',
  // 分类
  '/categories/', '/categories/78-mejeri-ost-juice/', '/categories/1130-jul/',
  '/categories/911-prismatch/', '/categories/1-frukt-gront/', '/categories/940-nytt-hos-oss/',
  '/categories/78-mejeri-ost-juice/91-mjolk/',
  // 商品
  '/products/', '/products/discounts/', '/products/news/',
  '/products/16822-skanemejerier-farsk-lattmjolk-05/', '/products/416-apple-svenska-i-pase-klass1/',
  '/products/2626-currykyckling-med-ris/', '/products/12041-scan-flaskytterfile/',
  // 品牌 / 搜索
  '/brand/50-skanemejerier/', '/search/', '/search/?q=mj%C3%B6lk', '/search/?q=ost',
  // 食谱
  '/recipes/', '/recipes/?tag=Middag&page=3', '/recipes/providers/mari-bergman/',
  '/recipes/2626-mari-bergman-currykyckling-med-ris/', '/recipes/5975-kokbok-magisk-misomarinerad-sotgrillad-lax/',
  // 文章 / 季节页
  '/inspiration/', '/inspiration/packa-bb-vaskan/', '/seasonal/julkalender/',
  // 购物流程
  '/cart/', '/checkout/', '/order/ORD-1/',
  // 账户
  '/login/', '/register/', '/account/', '/account/orders/', '/account/favorites/',
  // 内容页
  '/presentkort/', '/foretag/', '/villkor/', '/tillganglighet/', '/gdpr/', '/cookies/',
  '/info/kundtjanst/', '/info/hemleverans/', '/info/app/', '/info/om-mathem/',
  '/info/handla-pa-mathem/', '/info/farskvarugaranti/', '/info/leverantorsinformation/',
  // 404
  '/den-har-sidan-finns-inte/',
];

const EXTRACT = `() => {
  const q = (s) => [...document.querySelectorAll(s)];
  const rendered = (el) => el.getClientRects().length > 0;
  const imgs = q('img').filter(i => i.getAttribute('src'));
  return {
    title: document.title,
    h1: (q('h1')[0] || {}).textContent || null,
    h1Count: q('h1').filter(rendered).length,
    nodes: document.querySelectorAll('*').length,
    isEmpty: (document.body.innerText || '').replace(/\\s+/g, ' ').trim().length < 120,
    is404: /hittades inte|404|finns inte/i.test((document.body.innerText || '').slice(0, 600)),
    tiles: q('.tile').length,
    rows: q('.prow').length,
    recipeCards: q('.recipe-card').length,
    articleCards: q('.allt-card').length,
    richParas: q('.rich__p').length,
    sections: q('section').length,
    imgs: imgs.length,
    imgsOk: imgs.filter(i => i.naturalWidth > 0).length,
    imgsBroken: imgs.filter(i => i.complete && i.naturalWidth === 0).length,
    skeletons: q('.skeleton').length,
  };
}`;

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    for (const fn of listeners) fn(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise(res => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  return { send, on: (fn) => listeners.push(fn), close: () => ws.close() };
}

let fails = 0;
const rows = [];

(async () => {
  if (!CHROME) { console.error('找不到 Chrome'); process.exit(2); }
  const port = 9500 + Math.floor(Math.random() * 300);
  const profile = path.join(os.tmpdir(), 'mathem-site-audit-' + Date.now());
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 40; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(250); } }
  if (!version) { console.error('CDP 未就绪'); proc.kill(); process.exit(2); }

  const { send, on, close } = await cdp(version.webSocketDebuggerUrl);
  const t = await send('Target.createTarget', { url: 'about:blank' });
  const sid = (await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send('Page.enable', {}, sid);
  await send('Runtime.enable', {}, sid);
  await send('Log.enable', {}, sid);
  await send('Network.enable', {}, sid);
  await send('Emulation.setDeviceMetricsOverride', MOBILE
    ? { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }
    : { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
  if (MOBILE) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sid);

  let consoleErrs = [], netFails = [];
  on(msg => {
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      consoleErrs.push('异常: ' + (d.exception && d.exception.description ? d.exception.description.split('\n')[0] : d.text));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrs.push('console.error: ' + msg.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 160));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      const e = msg.params.entry;
      if (e.source !== 'network' || !/favicon/.test(e.url || '')) consoleErrs.push('log: ' + (e.text || '').slice(0, 140));
    } else if (msg.method === 'Network.responseReceived') {
      const r = msg.params.response;
      if (r.status >= 400) netFails.push(`${r.status} ${r.url.replace(BASE, '')}`);
    } else if (msg.method === 'Network.loadingFailed') {
      const u = msg.params.requestId;
      if (!msg.params.canceled && msg.params.errorText !== 'net::ERR_ABORTED') netFails.push(`FAILED ${msg.params.errorText} (${u})`);
    }
  });

  console.log(`全站自检 ${BASE}  （Chrome ${version['Browser']}）共 ${ROUTES.length} 条路由\n`);
  for (const route of ROUTES) {
    consoleErrs = []; netFails = [];
    await send('Page.navigate', { url: BASE + route }, sid);
    await sleep(1600);
    // 轻微滚动触发懒加载，再回到顶部
    await send('Runtime.evaluate', { expression: 'window.scrollTo(0, 1400); setTimeout(()=>window.scrollTo(0,0), 500);' }, sid);
    await sleep(1400);
    const r = await send('Runtime.evaluate', { expression: `(${EXTRACT})()`, returnByValue: true }, sid);
    const v = (r.result && r.result.result && r.result.result.value) || null;
    const issues = [];
    if (!v) issues.push('页面未返回结果');
    else {
      if (v.isEmpty) issues.push('页面几乎为空');
      if (!v.h1) issues.push('无 h1');
      if (v.imgsBroken) issues.push(`破图 ${v.imgsBroken}`);
      if (v.skeletons > 0) issues.push(`残留骨架 ${v.skeletons}`);
      if (route !== '/den-har-sidan-finns-inte/' && v.is404) issues.push('显示 404 文案');
      if (route === '/den-har-sidan-finns-inte/' && !v.is404) issues.push('404 路由未显示 404 文案');
    }
    // 认证角标不该盖住商品图：原站实测 16×16；曾被 `.prow__media img` 特异性压成 89px 整张图
    if (route === '/' || route === '/products/discounts/' || route === '/categories/78-mejeri-ost-juice/') {
      const cls = await send('Runtime.evaluate', {
        expression: `(() => {
          const icons = [...document.querySelectorAll('.prow__cls, .tile__classifier img')];
          const big = icons.filter(i => i.getBoundingClientRect().height > 20);
          const prodImgs = [...document.querySelectorAll('.prow__media img:not(.prow__cls), .tile__media img:not(.tile__classifier img)')];
          return { icons: icons.length, big: big.length, broken: icons.filter(i => i.complete && i.naturalWidth === 0).length, prod: prodImgs.length, prodOk: prodImgs.filter(i => i.naturalWidth > 0).length };
        })()`, returnByValue: true,
      }, sid);
      const c = cls.result && cls.result.result ? cls.result.result.value : null;
      if (c && c.big > 0) issues.push(`认证角标过大 ${c.big}/${c.icons} 个（>20px，会盖住商品图）`);
      if (c && c.broken > 0) issues.push(`认证角标破图 ${c.broken} 个`);
    }
    // 项目要求：站内不再有任何库存属性/库存限制（文案与禁用状态都不允许出现）
    if (route === '/' || route === '/products/discounts/' || route === '/categories/78-mejeri-ost-juice/' ||
        route === '/products/16822-skanemejerier-farsk-lattmjolk-05/' || route === '/products/' || route === '/search/?q=ost') {
      const stock = await send('Runtime.evaluate', {
        expression: `(() => {
          const txt = document.body.innerText.replace(/\\s+/g, ' ');
          const hits = ['kvar i lager','Slut i lager','Tillfälligt slut','Slut hos leverantör','Lagerstatus','Slut'].filter(k => txt.includes(k));
          const disabledAdds = [...document.querySelectorAll('.btn-add, .prow__add, #p-add-to-cart, .pdp__buy button')].filter(b => b.disabled).length;
          return { hits, disabledAdds };
        })()`, returnByValue: true,
      }, sid);
      const s = stock.result && stock.result.result ? stock.result.result.value : null;
      if (s && s.hits.length) issues.push(`出现库存文案: ${s.hits.join(' / ')}`);
      if (s && s.disabledAdds > 0) issues.push(`有 ${s.disabledAdds} 个加购按钮被禁用（不应再有库存限制）`);
    }
    // 数据文件 404 视为硬失败；图片 404 单独提示
    const dataFails = netFails.filter(f => f.includes('/data/'));
    const otherFails = netFails.filter(f => !f.includes('/data/') && !f.includes('/img/'));
    const imgFails = netFails.filter(f => f.includes('/img/'));
    if (dataFails.length) issues.push(`数据 404: ${dataFails.slice(0, 2).join(', ')}`);
    if (otherFails.length) issues.push(`资源失败: ${otherFails.slice(0, 2).join(', ')}`);
    if (imgFails.length > 3) issues.push(`图片 404: ${imgFails.length} 个`);
    if (consoleErrs.length) issues.push(`控制台: ${consoleErrs.slice(0, 2).join(' | ')}`);

    if (issues.length) fails++;
    rows.push({ route, issues, v });
    const tag = issues.length ? 'FAIL' : 'PASS';
    console.log(`${tag}  ${route.padEnd(52)} h1=${v && v.h1 ? String(v.h1).slice(0, 22) : '—'} 节点=${v ? v.nodes : '—'} 卡=${v ? v.tiles + v.rows + v.recipeCards + v.articleCards : '—'} 图=${v ? v.imgsOk + '/' + v.imgs : '—'}${issues.length ? '\n        ' + issues.join('\n        ') : ''}`);
  }

  close(); proc.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { }
  console.log(`\n结果: ${ROUTES.length - fails} 通过 / ${fails} 失败`);
  const withIssues = rows.filter(r => r.issues.length);
  if (withIssues.length) {
    console.log('\n问题汇总:');
    withIssues.forEach(r => console.log(`  ${r.route}: ${r.issues.join(' ; ')}`));
  }
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
