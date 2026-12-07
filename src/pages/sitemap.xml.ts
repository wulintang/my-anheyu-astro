import type { APIRoute } from 'astro';

// 站点地图：后端 Go handler 在根路径 /sitemap.xml 生成（非 /api）。
// 本站同源代理，浏览器只打本站域名；后端地址来自部署环境变量，零硬编码。
function backendOrigin(): string {
  const origin = import.meta.env.PUBLIC_ANHEYU_ORIGIN;
  const apiBase = import.meta.env.PUBLIC_ANHEYU_API_BASE;
  if (origin) return String(origin).replace(/\/$/, '');
  if (apiBase) return String(apiBase).replace(/\/api\/?$/, '').replace(/\/$/, '');
  return '';
}

export const GET: APIRoute = async () => {
  const origin = backendOrigin();
  if (!origin) {
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>', {
      status: 200,
      headers: { 'content-type': 'text/xml; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  try {
    const res = await fetch(`${origin}/sitemap.xml`, {
      headers: { accept: 'application/xml' },
    });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { 'content-type': 'text/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
    });
  } catch {
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>', {
      status: 200,
      headers: { 'content-type': 'text/xml; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
};
