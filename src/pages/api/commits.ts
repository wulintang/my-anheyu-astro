import type { APIRoute } from 'astro';
import { getGithubCommits } from '../../lib/github-commits';
import { withGzip } from '../../lib/compress';

export const GET: APIRoute = async ({ request, url }) => {
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get('per_page')) || 20));
  try {
    const data = await getGithubCommits(page, perPage);
    return withGzip(request, new Response(JSON.stringify({ code: 200, data }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=600' },
    }));
  } catch (e: any) {
    return new Response(JSON.stringify({ code: 500, message: e?.message || '获取提交记录失败' }), {
      status: 502,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
};
