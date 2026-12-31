import type { APIRoute } from 'astro';
import { getAllPosts } from '../../lib/anheyu';
import { withGzip } from '../../lib/compress';

export const GET: APIRoute = async ({ request }) => {
  const posts = await getAllPosts();
  const items = posts.map((post) => ({
    title: post.data.title,
    description: post.data.description,
    url: `/posts/${post.id}`,
    lang: 'zh-cn',
    type: 'posts',
    tags: post.data.tags,
    date: post.data.date.toISOString(),
    content: post.body.replace(/<[^>]+>/g, ' ').slice(0, 8000)
  }));

  return withGzip(request, new Response(JSON.stringify(items), {
    headers: { 'content-type': 'application/json; charset=utf-8' }
  }));
}
