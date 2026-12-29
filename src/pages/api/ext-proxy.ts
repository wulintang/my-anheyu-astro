import type { APIRoute } from 'astro';

const UPSTREAM = 'https://link.dao.js.cn/responsive.php';

function proxyKey(): string {
  return String(
    import.meta.env.EXTERNAL_LINK_PROXY_KEY ||
    (typeof process !== 'undefined' ? process.env.EXTERNAL_LINK_PROXY_KEY : '') ||
    ''
  ).trim();
}

export const GET: APIRoute = async ({ url, request }) => {
  const key = proxyKey();
  if (!key) return new Response('missing proxy key', { status: 503 });
  const target = url.searchParams.get('url') || '';
  if (!target) return new Response('missing url', { status: 400 });

  const upstream = new URL(UPSTREAM);
  upstream.searchParams.set('key', key);
  upstream.searchParams.set('url', target);
  if (url.searchParams.get('proxy') === '1') upstream.searchParams.set('proxy', '1');
  if (url.searchParams.get('asset') === '1') upstream.searchParams.set('asset', '1');

  const headers = new Headers();
  headers.set('X-Proxy-Origin', url.origin);
  headers.set('User-Agent', request.headers.get('user-agent') || '');
  headers.set('Accept', request.headers.get('accept') || '');
  headers.set('Accept-Language', request.headers.get('accept-language') || '');

  const res = await fetch(upstream.toString(), { headers, redirect: 'follow' });
  const out = new Headers();
  const contentType = res.headers.get('content-type');
  if (contentType) out.set('content-type', contentType);
  out.set('cache-control', 'no-store');
  out.set('referrer-policy', 'no-referrer');
  out.set('access-control-allow-origin', '*');
  return new Response(res.body, { status: res.status, headers: out });
};
