// 把 11739 个商品原始 JSON 归档成单个 gz（仓库只存归档，构建时自动解）
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DIR = path.join(__dirname, 'work', 'raw', 'products');
const OUT = path.join(__dirname, 'work', 'raw', 'products.ndjson.gz');

const files = fs.readdirSync(DIR).filter(f => /^\d+\.json$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
console.log('archiving', files.length, 'product records ...');

const gz = zlib.createGzip({ level: 9 });
const ws = fs.createWriteStream(OUT);
gz.pipe(ws);
let done = false;
ws.on('finish', () => { done = true; });
gz.on('error', e => { console.error(e); process.exit(1); });

(async () => {
  let buf = [];
  for (const f of files) {
    const t = fs.readFileSync(path.join(DIR, f), 'utf8').trim();
    buf.push(t);
    if (buf.length >= 200) {
      if (!gz.write(buf.join('\n') + '\n')) await new Promise(r => gz.once('drain', r));
      buf = [];
    }
  }
  if (buf.length) gz.write(buf.join('\n') + '\n');
  gz.end();
  await new Promise(r => ws.on('close', r));
  console.log('written', OUT, (fs.statSync(OUT).size / 1024 / 1024).toFixed(1), 'MB');
})();
