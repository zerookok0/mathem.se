// Shared HTTP client for crawling mathem.se
// - polite: meaningful UA, rate limit, exponential backoff, honors Retry-After
// - disk cache so re-runs resume without re-hitting the origin
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const UA = 'Mathem-Clone-Crawler-Bot/1.0 (+local dev fixture; contact: dev@example.invalid)';
const CACHE = path.join(__dirname, 'cache');
fs.mkdirSync(CACHE, { recursive: true });

let lastStart = 0;
const MIN_GAP_MS = Number(process.env.CRAWL_GAP_MS || 120);

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function gap() {
  const now = Date.now();
  const wait = lastStart + MIN_GAP_MS - now;
  if (wait > 0) await sleep(wait);
  lastStart = Date.now();
}

function cachePath(url) {
  const h = require('crypto').createHash('sha1').update(url).digest('hex');
  return path.join(CACHE, h + '.json');
}

/**
 * GET url -> { status, body(text), json(any|null), headers }
 */
async function get(url, { cache = true, retries = 4, accept = 'application/json, text/plain, */*' } = {}) {
  const cp = cachePath(url);
  if (cache && fs.existsSync(cp)) {
    try {
      const c = JSON.parse(fs.readFileSync(cp, 'utf8'));
      if (c && c.status === 200) return c;
    } catch (e) {}
  }
  let attempt = 0;
  for (;;) {
    await gap();
    const tmpBody = path.join(CACHE, `.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`);
    const tmpHdr = tmpBody + '.h';
    let status = 0;
    try {
      const out = execFileSync('curl.exe', [
        '-sS', '-o', tmpBody, '-D', tmpHdr, '-L', '--max-time', '60',
        '-A', UA, '-H', 'Accept-Language: sv-SE,sv;q=0.9,en;q=0.6', '-H', 'Accept: ' + accept,
        '-w', '%{http_code}', url
      ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      status = parseInt(String(out).trim().split(/\s+/).pop(), 10) || 0;
    } catch (e) {
      status = 0;
    }
    let body = '';
    try { body = fs.readFileSync(tmpBody, 'utf8'); } catch (e) {}
    let headers = {};
    try {
      const raw = fs.readFileSync(tmpHdr, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const m = line.match(/^([A-Za-z0-9\-]+):\s*(.*)$/);
        if (m) headers[m[1].toLowerCase()] = m[2];
      }
    } catch (e) {}
    try { fs.unlinkSync(tmpBody); } catch (e) {}
    try { fs.unlinkSync(tmpHdr); } catch (e) {}

    if (status === 429 || status >= 500 || status === 0) {
      attempt++;
      if (attempt > retries) return { status, body, json: null, headers, url };
      const ra = parseFloat(headers['retry-after'] || '0');
      const backoff = ra > 0 ? ra * 1000 : Math.min(30000, 800 * Math.pow(2, attempt));
      process.stderr.write(`[retry ${attempt}] ${status} ${url} wait ${Math.round(backoff)}ms\n`);
      await sleep(backoff);
      continue;
    }
    let json = null;
    if (body && /^[\{\[]/.test(body.trim())) { try { json = JSON.parse(body); } catch (e) {} }
    const rec = { status, body, json, headers, url, fetchedAt: Date.now() };
    if (cache && status === 200) { try { fs.writeFileSync(cp, JSON.stringify(rec)); } catch (e) {} }
    return rec;
  }
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    for (;;) {
      const idx = i++;
      if (idx >= items.length) return;
      try { out[idx] = await fn(items[idx], idx); } catch (e) { out[idx] = { error: String(e && e.message || e) }; }
    }
  });
  await Promise.all(workers);
  return out;
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 1));
  const kb = (fs.statSync(file).size / 1024).toFixed(0);
  console.log(`wrote ${file} (${kb} KB)`);
}

module.exports = { get, mapLimit, writeJson, sleep, UA, CACHE };
