/**
 * 全站文案排查：demo / test / 占位字样
 *   node tools/copy-audit.mjs            # 扫描源码 + 数据
 * 输出每处命中的文件、行号、上下文，便于逐条判定真伪。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = '.';
const patterns = [
  ['demo', /\bdemo\b|demoläge|demoprodukt/i],
  ['test', /\btest\b|\btesta\b|testprodukt|testvara|testkund|測試|测试/i],
  ['lorem/ipsum', /lorem\s+ipsum|\blorem\b|\bipsum\b/i],
  ['placeholder', /placeholdertext|\blorem\b|占位|placeholder-kund|\bfoo\b|\bbar\b\b|\bbaz\b/i],
  ['dummy/mock/fake', /\bdummy\b|\bmock\b|\bfake\b|\bfaker\b|\bsample\b|\bsandbox\b|\bplayground\b/i],
  ['TODO/FIXME', /\bTODO\b|\bFIXME\b|\bXXX\b|\bTBD\b/i],
  ['example', /\bexample\b|\be\.g\.\b|\bsample@|\bexempel\b|\bexempelvis\b/i],
  ['asdf/1234', /\basdf\b|\basdfasdf|1234\s*5678|\bqwerty\b|\bletmein\b/i],
  ['本地/测试字样', /本地测试|测试用|做测试|临时|调试|debug-fake/i],
];

const SCAN_DIRS = ['src', 'public'];
const EXT = ['.ts', '.tsx', '.html', '.css', '.json', '.txt', '.md'];
const IGNORE = /node_modules|dist|\.git|_msg|tools\/crawl\/work/;

let hits = 0;
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (IGNORE.test(p.replace(/\\/g, '/')) || p.includes('node_modules') || p.includes('dist')) continue;
    if (e.isDirectory()) { walk(p); continue; }
    if (!EXT.includes(path.extname(e.name))) continue;
    if (p.includes('src/data')) continue;             // 数据单独扫
    if (p.includes('public/img') || p.includes('public/bp') || p.includes('public/favicons')) continue;
    const text = fs.readFileSync(p, 'utf8');
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      for (const [name, re] of patterns) {
        if (!re.test(lines[i])) continue;
        // 跳过注释里对"测试/巡检"的说明（那是我写给自己的注释，不是站点文案）
        const line = lines[i].trim();
        const isComment = line.startsWith('*') || line.startsWith('//') || line.startsWith('/*') || line.startsWith('#');
        if (isComment) continue;
        hits++;
        console.log(`[${name}] ${p}:${i + 1}\n     ${line.slice(0, 160)}`);
      }
    }
  }
};
console.log('=== ① 源码扫描（已排除注释）===');
walk(ROOT + '/src');
walk(ROOT + '/public');
if (!hits) console.log('   （无命中）');

/* ② 数据层扫描 */
console.log('\n=== ② 数据层扫描（商品/分类/食谱/文章/内容页的文案字段）===');
const D = 'src/data';
const BAD = /\bdemo\b|\btest\b|testprodukt|testvara|lorem|\bipsum\b|\bdummy\b|\bfake\b|\bsample\b|asdf|qwerty|placeholder|占位/i;
let dataHits = 0;
const checkName = (where, s) => { if (s && BAD.test(s)) { dataHits++; console.log(`[${where}] ${String(s).slice(0, 120)}`); } };

const catalog = JSON.parse(fs.readFileSync(`${D}/catalog.json`, 'utf8'));
catalog.categories.forEach(c => checkName('分类', c.name));
catalog.brands.forEach(b => checkName('品牌', b.name));
(catalog.articles || []).forEach(a => checkName('文章', (a.title || '') + ' ' + (a.lead || '')));

const recipes = JSON.parse(fs.readFileSync(`${D}/recipes.json`, 'utf8'));
recipes.forEach(r => checkName('食谱', (r.title || '') + ' ' + (r.lead || '')));

const editorial = JSON.parse(fs.readFileSync(`${D}/editorial.json`, 'utf8'));
editorial.forEach(a => { checkName('编辑内容标题', a.title); a.sections.forEach(s => checkName('编辑段落', s.title)); });

const rows = JSON.parse(fs.readFileSync(`${D}/index-light.json`, 'utf8'));
rows.forEach(r => checkName('商品', r[1] + ' ' + (r[2] || '') + ' ' + (r[3] || '')));

for (const f of fs.readdirSync(`${D}/pages`)) {
  const p = JSON.parse(fs.readFileSync(`${D}/pages/${f}`, 'utf8'));
  checkName('内容页 ' + f, p.title);
  (p.blocks || []).forEach(b => checkName('内容页块 ' + f, b.text));
}
if (!dataHits) console.log('   （无命中）');

/* ③ 页面上的示例邮箱/占位账号（表单 placeholder 之类） */
console.log('\n=== ③ 表单 placeholder 与示例值 ===');
const src = fs.readFileSync('src/pages/Auth.tsx', 'utf8') + fs.readFileSync('src/pages/Checkout.tsx', 'utf8');
for (const m of src.matchAll(/placeholder="([^"]+)"/g)) console.log('   placeholder:', m[1]);
for (const m of src.matchAll(/value="([^"]+)"/g)) console.log('   value:', m[1]);
