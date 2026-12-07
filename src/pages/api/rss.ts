import type { APIRoute } from 'astro';
import { getLinks } from '../../lib/anheyu';

// 同源 RSS 代理：客户端 /api/rss?url=<后台友链 rssUrl> -> 该 RSS 源。
// 只允许后台友链里登记过的 rssUrl，杜绝把本站当作任意 URL 抓取器（SSRF）。
function json(code: number, message: string, status: number): Response {
  return new Response(JSON.stringify({ code, message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export const GET: APIRoute = async ({ url }) => {
  const target = url.searchParams.get('url') || '';
  if (!/^https?:\/\//i.test(target)) return json(400, '缺少有效的 url 参数', 400);

  let allowed = false;
  try {
    const links = await getLinks();
    allowed = links.some((l) => l.rssUrl === target);
  } catch {}
  if (!allowed) return json(403, '该 RSS 地址不在后台友链白名单内', 403);

  try {
    const res = await fetch(target, {
      headers: { 'user-agent': 'anheyu-astro/1.0', accept: 'application/rss+xml, application/atom+xml, application/xml' },
      signal: AbortSignal.timeout(8000),
    });
    const body = await res.text();
    const ct = res.headers.get('content-type') || 'application/xml; charset=utf-8';
    return new Response(body, {
      status: res.ok ? 200 : 502,
      headers: { 'content-type': ct, 'cache-control': 'public, max-age=600' },
    });
  } catch (e: any) {
    return json(502, `RSS 抓取失败: ${e?.message || ''}`, 502);
  }
};
