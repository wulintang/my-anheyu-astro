import type { APIRoute } from 'astro';
import { getChangelog } from '../../lib/changelog';
import { withGzip } from '../../lib/compress';
import { marked } from 'marked';

export const GET: APIRoute = async ({ request, url }) => {
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20));
  try {
    const data = await getChangelog(page, limit);
    const list = data.list.map((it) => ({
      ...it,
      html: marked.parse(it.body || '', { async: false }) as string,
    }));
    return withGzip(request, new Response(JSON.stringify({ code: 200, data: { list, total: data.total } }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=600' },
    }));
  } catch (e: any) {
    return new Response(JSON.stringify({ code: 500, message: e?.message || '获取更新日志失败' }), {
      status: 502,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
};
