import type { APIRoute } from 'astro';

// 同源 API 代理：本站 /api/* -> anheyu 后端 /api/*，浏览器只打本站域名，绕开 CORS。
// 后端地址由 EO 控制台 PUBLIC_ANHEYU_API_BASE / PUBLIC_ANHEYU_ORIGIN 提供。
function backendOrigin(): string {
  const apiBase = import.meta.env.PUBLIC_ANHEYU_API_BASE;
  const origin = import.meta.env.PUBLIC_ANHEYU_ORIGIN;
  if (origin) return String(origin).replace(/\/$/, '');
  if (apiBase) return String(apiBase).replace(/\/api\/?$/, '').replace(/\/$/, '');
  return '';
}

const PASS_HEADERS = ['content-type', 'authorization', 'accept'];

export const ALL: APIRoute = async ({ request, params }) => {
  const origin = backendOrigin();
  if (!origin) {
    return new Response(
      JSON.stringify({ code: 500, message: '未配置后端地址：请在部署环境设置 PUBLIC_ANHEYU_API_BASE' }),
      { status: 500, headers: { 'content-type': 'application/json; charset=utf-8' } }
    );
  }

  const path = params.path || '';
  const url = new URL(request.url);
  const target = `${origin}/api/${path}${url.search}`;

  const headers = new Headers();
  for (const h of PASS_HEADERS) {
    const v = request.headers.get(h);
    if (v) headers.set(h, v);
  }

  try {
    const res = await fetch(target, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
    });
    const out = new Headers();
    const ct = res.headers.get('content-type');
    if (ct) out.set('content-type', ct);
    out.set('cache-control', 'no-store');
    return new Response(res.body, { status: res.status, headers: out });
  } catch (e: any) {
    return new Response(JSON.stringify({ code: 502, message: `代理失败: ${e.message}` }), {
      status: 502,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
};
