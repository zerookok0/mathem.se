/**
 * 抓原站内容页的「主体结构」（只取 <main id="main-content"> 内，剔除导航/页脚碎片），
 * 输出 tools/crawl/work/pages-content.json + 逐页 JSON 到 src/data/pages/<slug>.json
 *   node tools/crawl/21-pages-content.cjs
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const WORK = path.join(__dirname, 'work');
const OUT = path.resolve(__dirname, '..', '..', 'src', 'data', 'pages');
fs.mkdirSync(OUT, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TARGETS = [
  { slug: 'presentkort', url: 'https://www.mathem.se/se/about/presentkort/' },
  { slug: 'foretag', url: 'https://www.mathem.se/se/business/foretag/' },
  { slug: 'handla-pa-mathem', url: 'https://www.mathem.se/se/about/handla-pa-mathem/' },
  { slug: 'hemleverans', url: 'https://www.mathem.se/se/about/hemleverans/' },
  { slug: 'farskvarugaranti', url: 'https://www.mathem.se/se/about/farskvarugaranti/' },
  { slug: 'kundtjanst', url: 'https://www.mathem.se/se/about/kundtjanst/' },
  { slug: 'leverantorsinformation', url: 'https://www.mathem.se/se/about/leverantorsinformation/' },
  { slug: 'om-mathem', url: 'https://www.mathem.se/se/about/om-mathem/' },
  { slug: 'allmanna-villkor', url: 'https://www.mathem.se/se/legal/allmanna-villkor/' },
  { slug: 'accessibility', url: 'https://www.mathem.se/se/legal/accessibility/' },
  { slug: 'gdpr', url: 'https://www.mathem.se/se/legal/gdpr/' },
  { slug: 'app', url: 'https://www.mathem.se/se/download-app/' },
];

const unesc = (s) => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö').replace(/&aring;/g, 'å');

/* ---------- 取 main 内 HTML ---------- */
const mainOf = (html) => {
  const m = html.match(/<main[\s\S]*?<\/main>/i);
  return m ? m[0] : '';
};

/* ---------- 把 main HTML 转成结构化块 ---------- */
const parseBlocks = (mainHtml) => {
  const blocks = [];
  const images = [];
  const ctas = [];
  let title = null;

  let h = mainHtml
    .replace(/<!--[\s\S]*?-->/g, '')                                   // 注释（含 Remix 的 <!--$--> 标记）
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<template[\s\S]*?<\/template>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '');

  let cur = null;                       // 当前块
  let curCta = null;                    // <a class="k-button"> 内部文本的归属
  const SKIP = new Set(['script', 'style', 'svg', 'path', 'button', 'select', 'input', 'form', 'label', 'option', 'template', 'iframe']);
  let skipDepth = 0;

  const close = () => {
    if (!cur) return;
    if (cur.type === 'ul') {
      // 列表：把剩余缓冲压入
      if (cur.buf != null) { const t = cur.buf.trim(); if (t) cur.items.push(t); cur.buf = null; }
      if (cur.items.length) blocks.push({ type: 'ul', items: cur.items });
    } else if (cur.text && cur.text.trim()) {
      const t = cur.text.replace(/\s+/g, ' ').trim();
      if (cur.type === 'h') blocks.push({ type: 'h', level: cur.level, text: t });
      else blocks.push({ type: 'p', text: t });
    }
    cur = null;
  };

  const collect = (chunk) => {
    if (!chunk) return;
    const t = unesc(chunk.replace(/[ \t\f\v]+/g, ' '));
    if (!t.trim() && t.indexOf('\n') < 0) {
      if (cur && cur.type === 'ul' && cur.buf != null && / /.test(t)) cur.buf += t;
      return;
    }
    if (!cur) cur = { type: 'p', text: '' };
    if (cur.type === 'ul') { if (cur.buf != null) cur.buf += t; }
    else cur.text += t;
  };

  const tagRe = /<(\/?)([a-zA-Z0-9]+)([^>]*)>/g;
  let lastIndex = 0, m;
  while ((m = tagRe.exec(h))) {
    const chunk = h.slice(lastIndex, m.index);
    lastIndex = tagRe.lastIndex;
    if (skipDepth === 0) collect(chunk);        // ← 标签之间的文本先收进当前块
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    if (tag === 'br') { if (cur && cur.type !== 'ul') cur.text += '\n'; else collect(chunk); continue; }
    if (SKIP.has(tag)) {
      if (closing) skipDepth = Math.max(0, skipDepth - 1); else skipDepth++;
      continue;
    }
    if (skipDepth > 0) continue;

    if (tag === 'img' && !closing) {
      const src = attrs.match(/src="([^"]+)"/)?.[1];
      const alt = attrs.match(/alt="([^"]*)"/)?.[1];
      if (src) {
        close();
        images.push(unesc(src));
        blocks.push({ type: 'img', src: unesc(src), alt: unesc(alt || '') });
      }
      continue;
    }
    if (tag === 'a') {
      const cls = attrs.match(/class="([^"]*)"/)?.[1] || '';
      const href = attrs.match(/href="([^"]+)"/)?.[1];
      if (!closing && /k-button/.test(cls) && href) { ctas.push({ text: null, href: unesc(href) }); curCta = ctas[ctas.length - 1]; }
      else if (closing && curCta) { curCta = null; }
      if (closing) continue;
      const t1 = attrs.match(/title="([^"]*)"/)?.[1];
      if (t1) collect(t1);
      continue;
    }
    if (['h1', 'h2', 'h3', 'h4'].includes(tag)) {
      if (closing) {
        if (cur && cur.type === 'h') {
          const t = (cur.text || '').replace(/\s+/g, ' ').trim();
          if (t) {
            if (!title && cur.level === 1) title = t;
            blocks.push({ type: 'h', level: cur.level, text: t });
          }
        }
        cur = null;
      } else { close(); cur = { type: 'h', level: Number(tag[1]), text: '' }; }
      continue;
    }
    if (tag === 'p') { if (closing) close(); else { close(); cur = { type: 'p', text: '' }; } continue; }
    if (tag === 'ul' || tag === 'ol') { if (closing) close(); else { close(); cur = { type: 'ul', items: [], buf: null }; } continue; }
    if (tag === 'li') {
      if (closing) { if (cur && cur.type === 'ul' && cur.buf != null) { const t = cur.buf.replace(/\s+/g, ' ').trim(); if (t) cur.items.push(t); cur.buf = null; } }
      else { if (!cur || cur.type !== 'ul') { close(); cur = { type: 'ul', items: [], buf: null }; } cur.buf = ''; }
      continue;
    }
    // 其它容器/内联标签：文本照收（此时 chunk 已经先收了，这里只做块类型提示）
    if (curCta && curCta.mark == null) curCta.mark = blocks.length;
  }
  collect(h.slice(lastIndex));
  close();

  // 给 CTA 绑定可见文本：按它们在文档中的顺序，从后面的段落里找同名文本
  for (const c of ctas) {
    if (!c.text) {
      const hit = blocks.find(b => b.text && b.text.length <= 40 && /Bli|Logga in|Skapa|Köp|Läs|Se |Kontakta|Handla|Ladda/.test(b.text) && !c._used);
      if (hit) { c.text = hit.text; c._used = true; }
    }
  }
  for (const c of ctas) delete c._used;
  return { title, blocks, images, ctas };
};

/* ---------- 逐页抓取 ---------- */
const todo = [];
const result = fs.existsSync(path.join(WORK, 'pages-content.json'))
  ? JSON.parse(fs.readFileSync(path.join(WORK, 'pages-content.json'), 'utf8'))
  : {};

const mapPath = path.join(WORK, 'img-extra-map.json');
const imgMap = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const hashOf = (u) => crypto.createHash('sha1').update(String(u).split('?')[0]).digest('hex').slice(0, 16);

for (const t of TARGETS) {
  try {
    const html = execFileSync('curl.exe', ['-sS', '-L', '--max-time', '45', '-A', UA, '-H', 'Accept-Language: sv-SE,sv;q=0.9', t.url], { encoding: 'utf8', maxBuffer: 64 << 20 });
    const main = mainOf(html);
    if (!main) { console.log(`  ${t.slug}: 未找到 main（跳过）`); continue; }
    const parsed = parseBlocks(main);
    // 去掉面包屑首段
    parsed.blocks = parsed.blocks.filter((b, i) => !(i === 0 && b.type === 'p' && /^Hem\s*\//.test(b.text || '')));
    result[t.slug] = {
      slug: t.slug, url: t.url, title: parsed.title || t.slug,
      blocks: parsed.blocks.filter(b => (b.text && b.text.trim()) || b.type === 'img'),
      ctas: parsed.ctas.slice(0, 8),
    };
    // 图片登记 + 本地化路径
    for (const b of result[t.slug].blocks) {
      if (b.type === 'img' && b.src) {
        if (!imgMap[b.src]) { imgMap[b.src] = hashOf(b.src); }
        b.local = '/img/' + imgMap[b.src] + '.webp';
      }
    }
    console.log(`  ${t.slug}: ${result[t.slug].blocks.length} 块 · ${parsed.images.length} 图 · ${parsed.ctas.length} 按钮 · title="${(result[t.slug].title || '').slice(0, 40)}"`);
  } catch (e) {
    console.log(`  ${t.slug}: 抓取失败 ${String(e.message).slice(0, 60)}`);
  }
}

fs.writeFileSync(path.join(WORK, 'pages-content.json'), JSON.stringify(result, null, 1));
fs.writeFileSync(mapPath, JSON.stringify(imgMap, null, 1));
for (const [slug, v] of Object.entries(result)) {
  fs.writeFileSync(path.join(OUT, slug + '.json'), JSON.stringify(v));
}
console.log(`\n写入 ${Object.keys(result).length} 页 → src/data/pages/；图片登记 ${Object.keys(imgMap).length}`);
