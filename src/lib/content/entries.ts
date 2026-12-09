// 对接 anheyu API 的内容数据层，保持 astro-narrow 组件原有的函数签名。
import { getAllPosts, getPost, type PostEntry } from '../anheyu';
import { getLocalePath, localeMeta, type Locale } from '../../config/i18n';

export type ContentType = 'posts' | 'projects' | 'pages';

export function entryDate(entry: PostEntry): Date {
  return entry.data.date;
}

export async function getLocalizedEntries(_collection: ContentType, _locale: Locale): Promise<PostEntry[]> {
  return getAllPosts();
}

export async function getEntryBySlug(slug: string): Promise<PostEntry | null> {
  return getPost(slug);
}

export function localizedEntryPath(_collection: 'posts' | 'pages', entry: PostEntry): string {
  return getLocalePath('zh-cn', `/posts/${entry.id}/`);
}

export function formatDate(date: Date | undefined, locale: Locale): string {
  if (!date) return '';
  return new Intl.DateTimeFormat(localeMeta[locale].dateLocale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(date);
}

export function adjacentEntries(entries: PostEntry[], current: PostEntry) {
  const index = entries.findIndex((e) => e.id === current.id);
  // 上一篇 / 下一篇是两个独立方向，不能二选一：后端给了就用后端的，
  // 否则按列表位置兜底，保证有上有下的文章同时显示两个导航。
  return {
    previous: current.prev || (index >= 0 ? entries[index + 1] : undefined),
    next: current.next || (index > 0 ? entries[index - 1] : undefined)
  };
}

export function relatedPosts(posts: PostEntry[], current: PostEntry, limit = 3) {
  const currentTerms = new Set(current.data.tags || []);
  return posts
    .filter((entry) => entry.id !== current.id)
    .map((entry) => ({ entry, score: (entry.data.tags || []).filter((t) => currentTerms.has(t)).length }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || entryDate(b.entry).getTime() - entryDate(a.entry).getTime())
    .slice(0, limit)
    .map((item) => item.entry);
}

// anheyu 没有子文章概念，保留透传实现让调用方签名不报错
export function excludeSubposts(posts: PostEntry[]): PostEntry[] { return posts; }

export function paginateEntries(posts: PostEntry[], pageSize: number): PostEntry[][] {
  if (posts.length === 0) return [[]];
  const pages: PostEntry[][] = [];
  for (let i = 0; i < posts.length; i += pageSize) pages.push(posts.slice(i, i + pageSize));
  return pages;
}
export function postListPagePath(locale: Locale, page: number) {
  return page <= 1
    ? getLocalePath(locale, '/posts/')
    : getLocalePath(locale, `/posts/page/${page}/`);
}
