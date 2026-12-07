import type { APIRoute } from 'astro';

// RSS/Atom：后端 Go handler 在根路径 /atom.xml 生成（Next 侧同路径反代）。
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
    return new Response('<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', {
      status: 200,
      headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  try {
    const res = await fetch(`${origin}/atom.xml`, {
      headers: { accept: 'application/atom+xml, application/xml' },
    });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'public, max-age=1800' },
    });
  } catch {
    return new Response('<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', {
      status: 200,
      headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
};
