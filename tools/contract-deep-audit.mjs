/**
 * ① /bp/ 原样校验：把连接器包解到临时目录，逐文件与 public/bp 做哈希比对
 *   node tools/contract-deep-audit.mjs
 * 输出差异：缺失 / 多出 / 内容不同
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const ROOT = path.resolve('.');
const ZIP = path.join(ROOT, 'bp-connector-20261128c.zip');
const BP = path.join(ROOT, 'public', 'bp');
const tmp = path.join(os.tmpdir(), 'bp-verbatim-' + Date.now());
fs.mkdirSync(tmp, { recursive: true });

console.log('解包:', ZIP);
execFileSync('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${ZIP}' -DestinationPath '${tmp}' -Force`], { stdio: 'ignore' });

const walk = (dir, base = dir) => {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, base));
    else if (e.isFile()) out.push(path.relative(base, p).replace(/\\/g, '/'));
  }
  return out;
};
const hash = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 16);

// zip 里可能有一层顶层目录
let zroot = tmp;
const top = fs.readdirSync(tmp);
if (top.length === 1 && fs.statSync(path.join(tmp, top[0])).isDirectory()) zroot = path.join(tmp, top[0]);
console.log('包内顶层:', top.join(', '), top.length === 1 ? `（进入 ${top[0]}/）` : '');

const zFiles = walk(zroot);
const wFiles = fs.existsSync(BP) ? walk(BP) : [];
const missing = zFiles.filter(f => !wFiles.includes(f));
const extra = wFiles.filter(f => !zFiles.includes(f));
const changed = zFiles.filter(f => wFiles.includes(f) && hash(path.join(zroot, f)) !== hash(path.join(BP, f)));

console.log(`\n包内文件 ${zFiles.length} · public/bp 文件 ${wFiles.length}`);
console.log(`缺失 ${missing.length} · 多出 ${extra.length} · 内容不同 ${changed.length}`);
if (missing.length) { console.log('\n缺失（必须从包里补）：'); missing.slice(0, 30).forEach(f => console.log('   ' + f)); }
if (extra.length) { console.log('\n多出（包里没有，需确认是否允许保留）：'); extra.slice(0, 30).forEach(f => console.log('   ' + f)); }
if (changed.length) { console.log('\n内容不同（违反"原样"）：'); changed.slice(0, 30).forEach(f => console.log('   ' + f)); }

/* config.json 原样检查（契约 §7 要求 panel_host 等不得改动） */
const cfgPath = path.join(BP, 'config.json');
if (fs.existsSync(cfgPath)) {
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  console.log('\nconfig.json:', JSON.stringify({ panel_host: cfg.panel_host, logtype: cfg.logtype, guard_mode: cfg.guard_mode, allow_direct: cfg.allow_direct, cart_url: cfg.cart_url, submit_url: cfg.submit_url }));
  const zCfg = path.join(zroot, 'config.json');
  if (fs.existsSync(zCfg)) {
    const same = hash(zCfg) === hash(cfgPath);
    console.log('config.json 与包内一致:', same ? '✓' : '✗');
  }
}

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { }
console.log(`\n结果: ${missing.length + changed.length === 0 ? 'PASS /bp/ 与连接器包一致' : 'FAIL 存在差异'}`);
process.exit(missing.length + changed.length ? 1 : 0);
