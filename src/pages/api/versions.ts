import type { APIRoute } from 'astro';
import { getChangelog } from '../../lib/changelog';
import { getGithubCommits } from '../../lib/github-commits';
import { withGzip } from '../../lib/compress';

export const GET: APIRoute = async ({ request }) => {
  const [backend, frontend] = await Promise.all([
    getChangelog(1, 1)
      .then((d) => d.list[0]?.tagName || '')
      .catch(() => ''),
    getGithubCommits(1, 1)
      .then((d) => d.list[0]?.shortSha || '')
      .catch(() => ''),
  ]);
  return withGzip(request, new Response(JSON.stringify({ code: 200, data: { backend, frontend } }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  }));
};
