/**
 * 同源图片代理：/img/<原图路径>?width=NNN
 * 回源 images.mathem.se，长缓存，纯静态站也能“一张图都不少”。
 *
 * 路由放在 /img-proxy/* 而不是 /img/*：Pages 里 Functions 优先于静态资源，
 * 若挂在 /img/* 会把 dist/img/ 里 18560 张镜像图全部抢走（实测它们会返回 403）。
 * 路由文件名是 functions/img-proxy/[[path]].js —— Cloudflare Pages Functions 只接受
 * 字母/数字/下划线的参数名，Next.js 风格的 [[...path]] 会被拒（实测报错：
 * "Parameters names must only contain alphanumeric and underscore characters"）。
 * 这里也不依赖 params.path 的形状（catch-all 可能给数组或字符串），
 * 一律从请求 URL 里还原路径，语义最稳。
 */
export async function onRequestGet(context) {
  const { request, params } = context;
  const url = new URL(request.url);

  let path = '';
  const m = url.pathname.match(/^\/img\/(.*)$/);
  if (m) path = m[1];
  if (!path && params && params.path) {
    path = Array.isArray(params.path) ? params.path.join('/') : String(params.path);
  }
  path = path.replace(/^\/+/, '');
  if (!path) return new Response('missing path', { status: 400 });

  const target = new URL('https://images.mathem.se/' + path);
  // 透传可控参数（width/height/fit/crop/format/optimize/s）
  for (const k of ['width', 'height', 'fit', 'crop', 'format', 'optimize', 's', 'rect']) {
    const v = url.searchParams.get(k);
    if (v) target.searchParams.set(k, v);
  }

  const res = await fetch(target.toString(), {
    headers: { Accept: request.headers.get('Accept') || 'image/avif,image/webp,image/*,*/*' },
    cf: { cacheEverything: true, cacheTtl: 31536000 },
  });

  const headers = new Headers();
  headers.set('Content-Type', res.headers.get('Content-Type') || 'image/jpeg');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Access-Control-Allow-Origin', '*');
  return new Response(res.body, { status: res.status, headers });
}
