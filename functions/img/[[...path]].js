/**
 * 同源图片代理：/img/<原图路径>?width=NNN
 * 回源 images.mathem.se，长缓存，纯静态站也能“一张图都不少”。
 */
export async function onRequestGet(context) {
  const { request, params } = context;
  const url = new URL(request.url);
  let path = params.path;
  if (Array.isArray(path)) path = path.join('/');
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
