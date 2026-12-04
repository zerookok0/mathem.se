import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { readFileSync, existsSync, statSync, createReadStream } from 'node:fs';

/** 把契约 §3 ① 的 UTM 捕获脚本同步内联到每个 HTML 的 head 开头（每个页面都要有） */
function utmPlugin() {
  const snippet = readFileSync(resolve(__dirname, 'src/lib/utm-head.js'), 'utf8');
  const tag = `<script>${snippet}</script>`;
  return {
    name: 'mathem-utm-inline',
    enforce: 'pre' as const,
    transformIndexHtml(html: string) {
      if (html.includes('bp_utm')) return html;
      return html.replace(/<head>/i, `<head>\n  ${tag}`);
    },
  };
}

/** 开发态把 /data/ 指向 src/data（生产构建时由 build-data.mjs 复制到 dist/data） */
function devDataDir() {
  const root = resolve(__dirname, 'src/data');
  return {
    name: 'mathem-dev-data-dir',
    configureServer(server: any) {
      server.middlewares.use('/data', (req: any, res: any, next: any) => {
        const rel = decodeURIComponent((req.originalUrl || req.url).split('?')[0]).replace(/^\/data\/?/, '');
        const file = resolve(root, rel || 'index.html');
        if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
        if (!existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
        res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        createReadStream(file).pipe(res);
      });
    },
  };
}

/** 开发态图片转发：/img/?u=<绝对地址> 或 /img/<path>?<query>
    —— 原站图片 CDN 对非浏览器直连会 403，由本地服务端转发（签名参数必须原样保留，改 width 会 403）。 */
function devImageProxy() {
  return {
    name: 'mathem-dev-image-proxy',
    configureServer(server: any) {
      server.middlewares.use('/img', async (req: any, res: any) => {
        const u = new URL(req.originalUrl || req.url, 'http://localhost');
        const direct = u.searchParams.get('u');
        let target: string;
        if (direct) {
          target = direct;
        } else {
          const p = u.pathname.replace(/^\/img\/?/, '');
          if (!p) { res.statusCode = 400; return res.end('missing path'); }
          const qs = u.search.slice(1);
          target = 'https://images.mathem.se/' + p + (qs ? '?' + qs : '');
        }
        try {
          const r = await fetch(target, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
              'Referer': 'https://www.mathem.se/',
            },
          });
          if (!r.ok) { res.statusCode = r.status; return res.end(); }
          res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.end(Buffer.from(await r.arrayBuffer()));
        } catch (e) {
          res.statusCode = 502; res.end('proxy error');
        }
      });
    },
  };
}

// 多页入口：让 /checkout、/cart、/order 等路由天然是「目录形式」，接受尾斜杠且不 301
// （契约 §2 要求 /checkout 必须是目录形式且不重定向）
export default defineConfig({
  plugins: [utmPlugin(), devDataDir(), devImageProxy(), react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        checkout: resolve(__dirname, 'checkout/index.html'),
        cart: resolve(__dirname, 'cart/index.html'),
        order: resolve(__dirname, 'order/index.html'),
        login: resolve(__dirname, 'login/index.html'),
        register: resolve(__dirname, 'register/index.html'),
        account: resolve(__dirname, 'account/index.html'),
      },
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  server: {
    port: 4175,
    host: '127.0.0.1',
  },
  preview: {
    port: 4174,
    host: '127.0.0.1',
  },
});
