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

// 透传浏览器请求头：referer 是后端图片/附件接口可能校验的来源；user-agent 等保持原样。
// IP 头在下方按 EO 注入的访客真实 IP 显式重写（见 realClientIp），不用 SSR 边缘节点出口 IP。
// Host 由 fetch 按目标 URL 自动设置，不在这里手写，避免代理到错误主机。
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

/** 只允许跟随后端自己域名及其子域名的 302，避免把代理变成任意 URL 跳转器。 */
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
  // api.<主域> -> <主域>，允许 api / img / www 等兄弟子域。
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

/**
 * 取访客真实 IP：本站是 EO Pages SSR，浏览器请求先到 EO 边缘节点，EO 把访客 IP 写进
 * EO-Connecting-IP（单值、最可信）。SSR 再从边缘节点 fetch 到后端，若原样透传，
 * 后端拿到的 XFF 是 SSR 出口节点 IP，属地就成了节点城市。这里按后端 GetRealClientIP
 * 的优先级把访客 IP 显式写进 XFF/X-Real-IP/EO-Connecting-IP，让后端第一个就读到真值。
 * 只取 EO 明确注入的头，不解析用户可控的 XFF（避免伪造）。
 */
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

  // 自检测：后端地址不能指向本站自己，否则 /api 反代会无限自我调用（fetch failed / 502）
  const selfOrigin = new URL(request.url).origin;
  if (origin === selfOrigin || origin.replace(/^https?:\/\//, '') === selfOrigin.replace(/^https?:\/\//, '')) {
    return jsonResponse(500, '后端地址配置错误：PUBLIC_ANHEYU_ORIGIN 指向了本站自己。请填写 anheyu 后端的真实源站地址（不是当前博客域名）', 500);
  }

  const path = params.path || '';
  const url = new URL(request.url);
  const target = `${origin}/api/${path}${url.search}`;

  const headers = new Headers();
  for (const h of PASS_HEADERS) {
    const v = request.headers.get(h);
    if (v) headers.set(h, v);
  }
  // 用 EO 注入的访客 IP 覆盖 SSR 出口节点 IP，后端 GetRealClientIP 从 XFF 起第一个就读到真值。
  const clientIp = realClientIp(request);
  if (clientIp) {
    headers.set('x-forwarded-for', clientIp);
    headers.set('x-real-ip', clientIp);
    headers.set('eo-connecting-ip', clientIp);
    // EO 不识别自定义头，不会在 SSR→后端这一跳重写它；供反代层取值兜底。
    headers.set('x-visitor-ip', clientIp);
  }
  // 后端图片接口可能按来源校验；浏览器没带 referer 时用后端源站兜底，不硬编码域名。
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

    // 对齐后端 toSameOriginMediaUrl：只有本站托管路径（/api/f/、/static/ 等）走同源。
    // 后端对 /api/pro/images/* 的 302：
    //  - 目标是后端主域/兄弟子域 → 服务端跟随，同源返回字节（保留登录态）。
    //  - 目标是七牛/OSS/第三方图床 → 后端已是绝对地址，本就该浏览器直连；
    //    旧逻辑在服务端 fetch 外部图床，网络波动即 502 fetch failed，整页图片裂。
    //    这里把 Location 原样透传给浏览器直连，不再服务端代理。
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
