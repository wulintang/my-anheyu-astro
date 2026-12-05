import { getAllPosts } from '../../lib/anheyu';

export async function GET() {
  const posts = await getAllPosts();
  const items = posts.map((post) => ({
    title: post.data.title,
    description: post.data.description,
    url: `/posts/${post.id}/`,
    lang: 'zh-cn',
    type: 'posts',
    tags: post.data.tags,
    date: post.data.date.toISOString(),
    content: post.body.replace(/<[^>]+>/g, ' ').slice(0, 8000)
  }));

  return new Response(JSON.stringify(items), {
    headers: { 'content-type': 'application/json; charset=utf-8' }
  });
}
