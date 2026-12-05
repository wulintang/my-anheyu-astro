// 对接 anheyu API 的内容数据层，保持 astro-narrow 组件原有的函数签名。
import { getAllPosts, getPost, type PostEntry } from '../anheyu';
import { getLocalePath, localeMeta, type Locale } from '../../config/i18n';

export type ContentType = 'posts' | 'projects' | 'pages';
export type Post = PostEntry;

export function entryLocale(entry: PostEntry): Locale {
  return entry.data.lang;
}
export function entrySlug(entry: PostEntry): string {
  return entry.id;
}
export function entryDate(entry: PostEntry): Date {
  return entry.data.date;
}
export function isPublished(entry: PostEntry): boolean {
  return !entry.data.draft;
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

export function tagFilterPath(locale: Locale, tag: string) {
  const query = new URLSearchParams({ tag });
  return `${getLocalePath(locale, '/archives/')}?${query.toString()}`;
}

export type ArchiveTerm = { value: string; count: number };

export function collectTagTerms(posts: PostEntry[], locale: Locale): ArchiveTerm[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const term of new Set((post.data.tags || []).map((t) => t.trim()).filter(Boolean))) {
      counts.set(term, (counts.get(term) || 0) + 1);
    }
  }
  const collator = new Intl.Collator(locale === 'zh-cn' ? 'zh-CN' : locale);
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || collator.compare(a.value, b.value));
}

export function adjacentEntries(entries: PostEntry[], current: PostEntry) {
  if (current.prev) return { previous: current.prev, next: undefined };
  if (current.next) return { previous: undefined, next: current.next };
  const index = entries.findIndex((e) => e.id === current.id);
  return {
    previous: index >= 0 ? entries[index + 1] : undefined,
    next: index > 0 ? entries[index - 1] : undefined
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

// anheyu 没有子文章概念，保留空实现让组件签名不报错
export type SubpostGroup = { parent: PostEntry; subposts: PostEntry[]; sequence: PostEntry[] };
export type SubpostContext = SubpostGroup & { position: number; previous?: PostEntry; next?: PostEntry };
export function collectSubpostGroups(_posts: PostEntry[]): SubpostGroup[] { return []; }
export function isSubpost(_entry: PostEntry, _posts: PostEntry[]): boolean { return false; }
export function excludeSubposts(posts: PostEntry[]): PostEntry[] { return posts; }
export function getSubpostContext(_entry: PostEntry, _posts: PostEntry[]): SubpostContext | undefined { return undefined; }

export type PostListPage = { entries: PostEntry[]; current: number; total: number };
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
