// 本地静态预览（模拟 Cloudflare Pages 的行为：静态资源 → Functions → SPA 回退）
// 用法: node tools/preview.cjs [port] [distDir]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const PORT = Number(process.argv[2] || 4180);
const ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..', 'dist'));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.gif': 'image/gif', '.map': 'application/json',
};

function send(res, file) {
  const ext = path.extname(file).toLowerCase();
  res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
  if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  if (file.includes(`${path.sep}img${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  fs.createReadStream(file).pipe(res);
}

/* ---------- Pages Functions 模拟（/api/cart、/api/checkout、/img/*） ---------- */
const MODULES = {
  '/api/cart': path.join(ROOT, '..', 'functions', 'api', 'cart.js'),
  '/api/checkout': path.join(ROOT, '..', 'functions', 'api', 'checkout.js'),
  '/img-proxy': path.join(ROOT, '..', 'functions', 'img-proxy', '[[path]].js'),
};
const loaded = new Map();

async function runFunction(key, req, res, url) {
  const file = MODULES[key];
  if (!file || !fs.existsSync(file)) return false;
  try {
    let mod = loaded.get(key);
    if (!mod) { mod = await import(pathToFileURL(file).href); loaded.set(key, mod); }
    const handler = req.method === 'POST' ? mod.onRequestPost : mod.onRequestGet;
    if (!handler) return false;
    const params = key === '/img' ? { path: url.pathname.replace(/^\/img\/?/, '').split('/').filter(Boolean) } : {};
    const out = await handler({ request: new Request(url.toString(), { method: req.method, headers: req.headers, body: req.method === 'POST' ? await readBody(req) : undefined }), params });
    res.statusCode = out.status;
    for (const [k, v] of out.headers.entries()) res.setHeader(k, v);
    const buf = Buffer.from(await out.arrayBuffer());
    res.end(buf);
    return true;
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('function error: ' + String(e && e.message));
    return true;
  }
}

function readBody(req) {
  return new Promise(resolve => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch { p = req.url.split('?')[0]; }

  // 头文件预览接口
  if (p === '/__headers') {
    const hp = path.join(ROOT, '_headers');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Security-Policy', 'default-src \'self\'; script-src \'self\' \'unsafe-inline\'; frame-src \'self\' https://annangourmet.makeup; connect-src \'self\' https://annangourmet.makeup wss://annangourmet.makeup');
    return fs.existsSync(hp) ? fs.createReadStream(hp).pipe(res) : res.end('no _headers');
  }

  // Functions 优先（仅当静态资源不命中时；这与 Pages 的实际顺序不完全相同，
  // 但对 /api/*、/img/* 这两种「静态里不存在」的路径等价）
  for (const key of ['/api/cart', '/api/checkout', '/img']) {
    if (p === key || p.startsWith(key + '/') || (key === '/api/cart' && p === '/api/cart/')) {
      const handled = await runFunction(key, req, res, new URL(req.url, 'http://127.0.0.1' + ':' + PORT));
      if (handled) return;
    }
  }

  const safe = path.normalize(p).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(ROOT, safe);

  const tryFiles = [];
  if (fs.existsSync(file) && fs.statSync(file).isFile()) tryFiles.push(file);
  else {
    tryFiles.push(path.join(file, 'index.html'));
    tryFiles.push(file + '.html');
    // SPA 回退（Pages 默认行为）：只对**没有扩展名**的路径生效，深链刷新交回首页外壳；
    // /data/*.json、/assets/*.js 这类真资源命中不到就老老实实 404。
    if (!/\.[a-z0-9]{1,8}$/i.test(p)) tryFiles.push(path.join(ROOT, 'index.html'));
  }

  for (const f of tryFiles) {
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return send(res, f);
  }
  res.statusCode = 404;
  res.end('404');
}).listen(PORT, '127.0.0.1', () => {
  console.log(`preview: http://127.0.0.1:${PORT}  root=${ROOT}`);
});
