import type { APIRoute } from 'astro';



function backendOrigin(): string {
  const apiBase = import.meta.env.PUBLIC_ANHEYU_API_BASE;
  const origin = import.meta.env.PUBLIC_ANHEYU_ORIGIN;
  if (origin) return String(origin).replace(/\/$/, '');
  if (apiBase) return String(apiBase).replace(/\/api\/?$/, '').replace(/\/$/, '');
  return '';
}




const PASS_HEADERS = [
  'content-type',
  'authorization',
  'accept',
  'referer',
  'origin',
  'user-agent',
  'accept-language',
  'x-forwarded-for',
  'x-real-ip',
  'eo-connecting-ip',
  'cf-connecting-ip',
  'ali-cdn-real-ip',
  'true-client-ip',
];

 
function isAllowedRedirect(location: string, base: string, origin: string): boolean {
  let target: URL;
  let backend: URL;
  try {
    target = new URL(location, base);
    backend = new URL(origin);
  } catch {
    return false;
  }
  if (!['http:', 'https:'].includes(target.protocol)) return false;
  
  const bareHost = backend.hostname.replace(/^api\./, '');
  return (
    target.hostname === backend.hostname ||
    target.hostname === bareHost ||
    target.hostname.endsWith(`.${bareHost}`)
  );
}

function jsonResponse(code: number, message: string, status: number): Response {
  return new Response(JSON.stringify({ code, message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}








function realClientIp(request: Request): string {
  const clean = (v: string | null): string => {
    if (!v) return '';
    const first = v.split(',')[0]?.trim() || '';
    return /^(\d{1,3}\.){3}\d{1,3}$/.test(first) || first.includes(':') ? first : '';
  };
  return (
    clean(request.headers.get('eo-connecting-ip')) ||
    clean(request.headers.get('cf-connecting-ip')) ||
    clean(request.headers.get('ali-cdn-real-ip')) ||
    clean(request.headers.get('true-client-ip'))
  );
}

export const ALL: APIRoute = async ({ request, params }) => {
  const origin = backendOrigin();
  if (!origin) {
    return jsonResponse(500, '未配置后端地址：请在部署环境设置 PUBLIC_ANHEYU_ORIGIN 为 anheyu 后端源站地址', 500);
  }

  
  const selfOrigin = new URL(request.url).origin;
  if (origin === selfOrigin || origin.replace(/^https?:\/\//, '') === selfOrigin.replace(/^https?:\/\//, '')) {
    return jsonResponse(500, '后端地址配置错误：PUBLIC_ANHEYU_ORIGIN 指向了本站自己。请填写 anheyu 后端的真实源站地址（不是当前博客域名）', 500);
  }

  const path = params.path || '';
  if (/(@fs\/|@id\/|\/proc\/|environ|node_modules|\.env|_next\/)/i.test(path)) {
    return new Response(null, { status: 404 });
  }
  if (/\.(js|mjs|cjs|css|map|ico|png|jpe?g|gif|svg|webp|avif|woff2?|ttf|eot|otf)$/i.test(path)) {
    return new Response(null, { status: 404 });
  }
  const url = new URL(request.url);
  const target = `${origin}/api/${path}${url.search}`;

  const headers = new Headers();
  for (const h of PASS_HEADERS) {
    const v = request.headers.get(h);
    if (v) headers.set(h, v);
  }
  
  const clientIp = realClientIp(request);
  if (clientIp) {
    headers.set('x-forwarded-for', clientIp);
    headers.set('x-real-ip', clientIp);
    headers.set('eo-connecting-ip', clientIp);
    
    headers.set('x-visitor-ip', clientIp);
  }
  
  if (!headers.has('referer')) headers.set('referer', `${origin}/`);

  const isBodyMethod = !['GET', 'HEAD'].includes(request.method);
  const body = isBodyMethod ? await request.arrayBuffer() : undefined;

  try {
    let res = await fetch(target, {
      method: request.method,
      headers,
      body,
      redirect: 'manual',
    });

    
    
    
    
    
    
    let hops = 0;
    while (res.status >= 300 && res.status < 400 && hops < 3) {
      const location = res.headers.get('location');
      if (!location) break;
      if (!isAllowedRedirect(location, target, origin)) {
        const out = new Headers();
        out.set('location', location);
        out.set('cache-control', 'no-store');
        return new Response(null, { status: res.status, headers: out });
      }
      if (isBodyMethod) {
        return jsonResponse(502, '代理拒绝跟随非 GET 请求的重定向', 502);
      }
      const next = new URL(location, target).toString();
      res = await fetch(next, { method: 'GET', headers, redirect: 'manual' });
      hops += 1;
    }

    const out = new Headers();
    const ct = res.headers.get('content-type');
    if (ct) out.set('content-type', ct);
    out.set('cache-control', 'no-store');
    return new Response(res.body, { status: res.status, headers: out });
  } catch (e: any) {
    return jsonResponse(502, `代理失败: ${e.message}`, 502);
  }
};
