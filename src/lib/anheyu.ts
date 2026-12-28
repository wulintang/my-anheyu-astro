import { AsyncLocalStorage } from "node:async_hooks";

const BACKEND_ORIGIN = String(
  import.meta.env.PUBLIC_ANHEYU_ORIGIN || import.meta.env.PUBLIC_ANHEYU_API_BASE || ""
).replace(/\/api\/?$/, "").replace(/\/$/, "");
const API_BASE = BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/api` : "";

type Envelope<T> = { code: number; message: string; data: T };

const API_TIMEOUT_MS = 3000;
const API_RETRIES = 0;

const SCANNER_PATH = /(@fs\/|@id\/|\/proc\/|environ|node_modules|\.env|_next\/)/i;

async function apiOnce<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as Envelope<T>;
    if (json.code !== 200) throw new Error(json.message || "接口返回失败");
    return json.data;
  } finally {
    clearTimeout(timer);
  }
}

async function api<T>(path: string): Promise<T> {
  if (SCANNER_PATH.test(path)) {
    throw new Error("拒绝请求：疑似扫描器路径");
  }
  if (!API_BASE) {
    throw new Error("未配置后端地址：请在部署环境设置 PUBLIC_ANHEYU_ORIGIN");
  }
  const url = API_BASE + path;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= API_RETRIES; attempt++) {
    try {
      return await apiOnce<T>(url);
    } catch (err) {
      lastErr = err;
      if (attempt < API_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
      }
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);

  console.error(`[anheyu] API ${path} 取数失败（重试 ${API_RETRIES} 次）：${msg}`);
  throw new Error(`API ${path} 取数失败：${msg}`);
}

const SAME_ORIGIN_MEDIA = /^\/api\/(?:f|pro\/f|pro\/images)\//;

function absUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) {

    try {
      const parsed = new URL(url);
      const backendHost = BACKEND_ORIGIN ? new URL(BACKEND_ORIGIN).host : "";
      if (backendHost && parsed.host === backendHost && SAME_ORIGIN_MEDIA.test(parsed.pathname)) {
        return parsed.pathname + parsed.search;
      }
    } catch {

    }
    return url;
  }
  if (url.startsWith("/")) {

    if (SAME_ORIGIN_MEDIA.test(url)) return url;
    return BACKEND_ORIGIN ? new URL(url, BACKEND_ORIGIN).toString() : url;
  }
  return url;
}

export interface PostEntry {
  id: string;
  body: string;
  data: {
    title: string;
    description: string;
    date: Date;
    updatedDate?: Date;
    tags: string[];
    cover?: string;
    toc: boolean;
    comments: boolean;
    draft: boolean;
    lang: "zh-cn";
    copyright?: boolean;
    showRewardButton?: boolean;
    showShareButton?: boolean;
    showSubscribeButton?: boolean;
  };
  contentHtml: string;
  wordCount: number;
  readingTime: number;
  viewCount: number;
  ipLocation?: string;
  prev?: PostEntry | null;
  next?: PostEntry | null;
}

interface AnheyuArticle {
  id: string;
  created_at: string;
  updated_at?: string;
  title: string;
  content_html?: string;
  cover_url?: string;
  top_img_url?: string;
  abbrlink?: string;
  summaries?: string[];
  word_count?: number;
  reading_time?: number;
  view_count?: number;
  comment_count?: number;
  ip_location?: string;
  owner_nickname?: string;
  copyright?: boolean;
  show_reward_button?: boolean;
  show_share_button?: boolean;
  show_subscribe_button?: boolean;
  post_tags?: { id: string; name: string }[];
  prev_article?: AnheyuArticle | null;
  next_article?: AnheyuArticle | null;
}

function toEntry(a: AnheyuArticle): PostEntry {
  return {
    id: a.abbrlink || a.id,
    body: a.content_html || "",
    data: {
      title: a.title,
      description: (a.summaries || []).join(" ").slice(0, 200),
      date: new Date(a.created_at),
      updatedDate: a.updated_at ? new Date(a.updated_at) : undefined,
      tags: (a.post_tags || []).map((t) => t.name),
      cover: absUrl(a.top_img_url || a.cover_url),
      toc: true,
      comments: true,
      draft: false,
      lang: "zh-cn",
      copyright: a.copyright,
      showRewardButton: a.show_reward_button,
      showShareButton: a.show_share_button,
      showSubscribeButton: a.show_subscribe_button,
    },
    contentHtml: a.content_html || "",
    wordCount: a.word_count || 0,
    readingTime: a.reading_time || 0,
    viewCount: a.view_count || 0,
    ipLocation: a.ip_location,
  };
}

async function getArticles(page = 1, pageSize = 100) {
  return api<{ list: AnheyuArticle[]; total: number; page: number; pageSize: number }>(
    `/public/articles?page=${page}&pageSize=${pageSize}`
  );
}

let cachedPosts: PostEntry[] | null = null;
let cachedPostsAt = 0;
const POSTS_TTL = 30_000;

export async function getAllPosts(): Promise<PostEntry[]> {
  const now = Date.now();
  if (cachedPosts && cachedPosts.length > 0 && now - cachedPostsAt < POSTS_TTL) return cachedPosts;
  try {
    const first = await getArticles(1, 100);
    const totalPages = Math.ceil(first.total / first.pageSize);
    const rest = totalPages > 1
      ? await Promise.all(Array.from({ length: totalPages - 1 }, (_, i) => getArticles(i + 2, 100)))
      : [];
    const all = [first, ...rest].flatMap((r) => r.list);
    const entries = all.map(toEntry);
    if (entries.length > 0) {
      cachedPosts = entries;
      cachedPostsAt = Date.now();
    }
    return entries;
  } catch {
    return cachedPosts ?? [];
  }
}

export async function getPost(slug: string): Promise<PostEntry | null> {
  return cachedContent(`post:${slug}`, async () => {
    try {
      const a = await api<AnheyuArticle>(`/public/articles/${encodeURIComponent(slug)}`);
      const post = toEntry(a);
      post.prev = a.prev_article ? toEntry(a.prev_article) : null;
      post.next = a.next_article ? toEntry(a.next_article) : null;
      return post;
    } catch {
      const posts = await getAllPosts();
      return posts.find((p) => p.id === slug) || null;
    }
  });
}

export interface MenuEntry {
  title: string;
  href: string;
  icon?: string;
  external: boolean;
  type: 'link' | 'dropdown';
  items?: MenuEntry[];
}

export interface CommentConfig {
  enable: boolean;
  loginRequired: boolean;
  placeholder: string;
  limitLength: number;
  pageSize: number;
  masterTag: string;
  showRegion: boolean;
  showUa: boolean;
  allowImageUpload: boolean;
  emojiCdn: string;
  barrageEnable: boolean;
  randomPraise: boolean;
  anonymousEmail: string;
  bloggerEmail: string;
}

export interface FriendLinkConfig {
  defaultCategory: string;
  conditions: string[];
  placeholders: {
    name: string;
    url: string;
    description: string;
    logo: string;
    siteshot: string;
  };
  customCodeHtml: string;
}

export interface SiteSettings {
  title: string;
  subtitle: string;
  description: string;

  siteUrl: string;

  keywords: string[];
  author: string;
  authorTitle: string;
  authorDescription: string;
  email: string;
  avatar: string;

  gravatarUrl: string;
  gravatarDefault: string;
  socials: { name: string; href: string; icon?: string }[];
  registrationEnabled: boolean;
  commentLoginRequired: boolean;
  commentEnabled: boolean;
  comment: CommentConfig;
  friendLink: FriendLinkConfig;

  menu: MenuEntry[];

  iconUrl: string;
  logoUrl: string;
  logo192: string;
  logo512: string;

  customCss: string;
  customJs: string;
  customHeaderHtml: string;
  customFooterHtml: string;
  customPostTopHtml: string;
  customPostBottomHtml: string;
}

function asBool(v: unknown, fallback = false): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return ["1", "true", "yes", "on"].includes(v.toLowerCase());
  if (typeof v === "number") return v === 1;
  return fallback;
}

interface ConfigScope {
  inflight: Promise<any> | null;
}

const configScope = new AsyncLocalStorage<ConfigScope>();
let configInflight: Promise<any> | null = null;
let lastGoodConfig: any = null;
let lastGoodConfigAt = 0;
const CONFIG_TTL = 30_000;

export function runWithConfigScope<T>(fn: () => T): T {
  const scope: ConfigScope = { inflight: null };
  return configScope.run(scope, fn);
}

async function loadSiteConfig(): Promise<any> {
  if (lastGoodConfig && Date.now() - lastGoodConfigAt < CONFIG_TTL) return lastGoodConfig;
  try {
    const cfg = await api<any>("/public/site-config");
    if (cfg && typeof cfg === "object") {
      lastGoodConfig = cfg;
      lastGoodConfigAt = Date.now();
    }
    return cfg;
  } catch {
    return lastGoodConfig ?? {};
  } finally {
    configInflight = null;
  }
}

function fetchSiteConfigRaw(): Promise<any> {
  const scope = configScope.getStore();
  if (scope) {
    if (!scope.inflight) scope.inflight = loadSiteConfig();
    return scope.inflight;
  }
  if (configInflight) return configInflight;
  configInflight = loadSiteConfig();
  return configInflight;
}

export async function getSiteConfigRaw(): Promise<any> {
  return await fetchSiteConfigRaw();
}

export async function getSiteSettings(): Promise<SiteSettings> {
  const cfg = await fetchSiteConfigRaw();

  const socials: { name: string; href: string; icon?: string }[] = [];
  const seen = new Set<string>();
  const push = (name: string | undefined, link: string | undefined, icon?: string) => {
    if (!name || !link || seen.has(link)) return;
    seen.add(link);
    socials.push({
      name,
      href: link.startsWith("/")
        ? cfg.SITE_URL || BACKEND_ORIGIN
          ? new URL(link, cfg.SITE_URL || BACKEND_ORIGIN).toString()
          : link
        : link,
      icon: icon || undefined,
    });
  };
  const authorSocial = cfg.sidebar?.author?.social ?? {};
  for (const [name, v] of Object.entries(authorSocial)) push(name, (v as any)?.link, (v as any)?.icon);
  for (const item of [...(cfg.footer?.socialBar?.left ?? []), ...(cfg.footer?.socialBar?.right ?? [])]) {
    push((item as any).title, (item as any).link, (item as any).icon);
  }

  const menu: SiteSettings["menu"] = [];
  try {
    const raw = cfg.header?.menu ?? cfg["header.menu"];
    const items = Array.isArray(raw) ? raw : typeof raw === "string" ? JSON.parse(raw) : [];
    const normHref = (path: string | undefined) => (path || "").replace(/\/+$/, "") || "/";
    if (Array.isArray(items)) {
      for (const item of items) {
        const subs: any[] = Array.isArray(item.items) ? item.items : [];
        const isDropdown = item.type === "dropdown" || subs.length > 0;
        if (isDropdown) {
          const children: MenuEntry[] = subs
            .filter((s) => s && s.title)
            .map((s) => ({
              title: s.title,
              href: normHref(s.path),
              icon: s.icon || undefined,
              external: Boolean(s.isExternal),
              type: s.type === "dropdown" && Array.isArray(s.items) ? "dropdown" : "link",
            }));
          menu.push({
            title: item.title || "",
            href: item.path ? normHref(item.path) : "",
            icon: item.icon || undefined,
            external: Boolean(item.isExternal),
            type: "dropdown",
            items: children,
          });
        } else if (item.title && item.path) {
          menu.push({
            title: item.title,
            href: normHref(item.path),
            icon: item.icon || undefined,
            external: Boolean(item.isExternal),
            type: "link",
          });
        }
      }
    }
  } catch {

  }

  const c = cfg.comment ?? {};
  const comment: CommentConfig = {
    enable: asBool(c.enable ?? cfg["comment.enable"], true),
    loginRequired: asBool(c.login_required ?? cfg["comment.login_required"], false),
    placeholder: typeof c.placeholder === "string" ? c.placeholder : "",
    limitLength: Number(c.limit_length ?? cfg["comment.limit_length"]) || 10000,
    pageSize: Number(c.page_size ?? cfg["comment.page_size"]) || 10,
    masterTag: typeof c.master_tag === "string" ? c.master_tag : "",
    showRegion: asBool(c.show_region ?? cfg["comment.show_region"], false),
    showUa: asBool(c.show_ua ?? cfg["comment.show_ua"], false),
    allowImageUpload: asBool(c.allow_image_upload ?? cfg["comment.allow_image_upload"], false),
    emojiCdn: typeof c.emoji_cdn === "string" ? c.emoji_cdn : "",
    barrageEnable: asBool(c.barrage_enable ?? cfg["comment.barrage_enable"], false),
    randomPraise: asBool(c.random_praise ?? cfg["comment.random_praise"], false),
    anonymousEmail: typeof c.anonymous_email === "string" ? c.anonymous_email : "",
    bloggerEmail: typeof c.blogger_email === "string" ? c.blogger_email : "",
  };

  const conditionsRaw = cfg.FRIEND_LINK_APPLY_CONDITION;
  const friendLink: FriendLinkConfig = {
    defaultCategory: String(cfg.FRIEND_LINK_DEFAULTCATEGORY ?? ""),
    conditions: Array.isArray(conditionsRaw) ? conditionsRaw.map(String) : [],
    placeholders: {
      name: typeof cfg.FRIEND_LINK_PLACEHOLDER_NAME === "string" ? cfg.FRIEND_LINK_PLACEHOLDER_NAME : "",
      url: typeof cfg.FRIEND_LINK_PLACEHOLDER_URL === "string" ? cfg.FRIEND_LINK_PLACEHOLDER_URL : "",
      description: typeof cfg.FRIEND_LINK_PLACEHOLDER_DESCRIPTION === "string" ? cfg.FRIEND_LINK_PLACEHOLDER_DESCRIPTION : "",
      logo: typeof cfg.FRIEND_LINK_PLACEHOLDER_LOGO === "string" ? cfg.FRIEND_LINK_PLACEHOLDER_LOGO : "",
      siteshot: typeof cfg.FRIEND_LINK_PLACEHOLDER_SITESHOT === "string" ? cfg.FRIEND_LINK_PLACEHOLDER_SITESHOT : "",
    },
    customCodeHtml: typeof cfg.FRIEND_LINK_APPLY_CUSTOM_CODE_HTML === "string" ? cfg.FRIEND_LINK_APPLY_CUSTOM_CODE_HTML : "",
  };

  return {
    title: typeof cfg.APP_NAME === "string" ? cfg.APP_NAME : "",
    subtitle: cfg.SUB_TITLE || "",
    description: cfg.SITE_DESCRIPTION || cfg.SUB_TITLE || "",
    siteUrl: typeof cfg.SITE_URL === "string" ? cfg.SITE_URL : "",
    keywords: typeof cfg.SITE_KEYWORDS === "string"
      ? cfg.SITE_KEYWORDS.split(/[,，]/).map((s: string) => s.trim()).filter(Boolean)
      : Array.isArray(cfg.SITE_KEYWORDS) ? cfg.SITE_KEYWORDS.map(String) : [],
    author: String(cfg.frontDesk?.siteOwner?.name || cfg.footer?.owner?.name || ""),
    authorTitle: cfg.SUB_TITLE || "",
    authorDescription: cfg.SITE_DESCRIPTION || cfg.SUB_TITLE || "",
    email: cfg.frontDesk?.siteOwner?.email || "",
    avatar: absUrl(cfg.USER_AVATAR) || "",
    gravatarUrl: typeof cfg.GRAVATAR_URL === "string" ? cfg.GRAVATAR_URL : "",
    gravatarDefault: typeof cfg.DEFAULT_GRAVATAR_TYPE === "string" ? cfg.DEFAULT_GRAVATAR_TYPE : "",
    socials,
    registrationEnabled: asBool(cfg.ENABLE_REGISTRATION, true),

    commentLoginRequired: comment.loginRequired,
    commentEnabled: comment.enable,
    comment,
    friendLink,
    menu,

    iconUrl: absUrl(cfg.ICON_URL) || "",
    logoUrl: absUrl(cfg.LOGO_URL) || "",
    logo192: absUrl(cfg.LOGO_URL_192x192) || "",
    logo512: absUrl(cfg.LOGO_URL_512x512) || "",

    customCss: typeof cfg.CUSTOM_CSS === "string" ? cfg.CUSTOM_CSS : "",
    customJs: typeof cfg.CUSTOM_JS === "string" ? cfg.CUSTOM_JS : "",
    customHeaderHtml: typeof cfg.CUSTOM_HEADER_HTML === "string" ? cfg.CUSTOM_HEADER_HTML : "",
    customFooterHtml: typeof cfg.CUSTOM_FOOTER_HTML === "string" ? cfg.CUSTOM_FOOTER_HTML : "",
    customPostTopHtml: typeof cfg.CUSTOM_POST_TOP_HTML === "string" ? cfg.CUSTOM_POST_TOP_HTML : "",
    customPostBottomHtml: typeof cfg.CUSTOM_POST_BOTTOM_HTML === "string" ? cfg.CUSTOM_POST_BOTTOM_HTML : "",
  };
}

export interface AnheyuPage {
  id: number;
  title: string;
  path: string;
  content: string;
  markdown_content?: string;
  description?: string;
  show_comment: boolean;
  is_published: boolean;
  custom_css?: string;
  custom_js?: string;
}

export async function getPage(path: string): Promise<AnheyuPage | null> {
  return cachedContent(`page:${path}`, async () => {
    try {
      const p = path.startsWith("/") ? path : `/${path}`;
      return await api<AnheyuPage>(
        `/public/pages/${p.split("/").filter(Boolean).map(encodeURIComponent).join("/")}`
      );
    } catch {
      return null;
    }
  });
}

export interface Link {
  id?: string;
  name: string;
  url: string;
  logo?: string;

  siteshot?: string;
  description?: string;
  category?: string;

  rssUrl?: string;
  tag?: { name: string; color: string };
}

export interface LinkCategory {
  id: string;
  name: string;
  style: "card" | "list";
  description?: string;
}

export interface LinkGroup {
  category: LinkCategory;
  links: Link[];
  total: number;
}

function mapLink(l: any): Link {
  return {
    id: l.id != null ? String(l.id) : undefined,
    name: l.name || l.title || "",
    url: l.url || l.link || "",
    logo: absUrl(l.logo || l.avatar || l.image),
    siteshot: absUrl(l.siteshot || l.site_shot || l.screenshot),
    description: l.description || l.desc || "",
    category: l.category?.name || l.category_name,
    rssUrl: l.rss_url || l.rss || undefined,
    tag: l.tag ? { name: l.tag.name || "", color: l.tag.color || "" } : undefined,
  };
}

export async function getLinkGroups(): Promise<LinkGroup[]> {
  return cachedContent("link-groups", async () => {
  let categories: LinkCategory[] = [];
  try {
    const list = await api<any[]>("/public/link-categories");
    categories = (list || []).map((c) => ({
      id: String(c.id),
      name: c.name || c.title || "",

      style: c.style === "card" ? "card" : "list",
      description: c.description || "",
    }));
  } catch {
    categories = [];
  }

  if (categories.length === 0) {
    try {
      const d = await api<any>("/public/links?page=1&pageSize=200");
      const list: any[] = Array.isArray(d) ? d : d?.list || [];
      return [{
        category: { id: "", name: "", style: "card" },
        links: list.map(mapLink),
        total: d?.total || list.length,
      }];
    } catch {
      return [];
    }
  }

  const groups = await Promise.all(
    categories.map(async (category) => {
      try {
        const d = await api<any>(
          `/public/links?page=1&pageSize=200&category_id=${encodeURIComponent(category.id)}`
        );
        const list: any[] = Array.isArray(d) ? d : d?.list || [];
        return { category, links: list.map(mapLink), total: Number(d?.total || list.length) };
      } catch {
        return { category, links: [] as Link[], total: 0 };
      }
    })
  );

  return groups;
  });
}

export interface AlbumItem {
  id: string;
  title?: string;
  url: string;
  thumb?: string;
  description?: string;
}
export async function getAlbums(page = 1, pageSize = 30) {
  return cachedContent(`albums:${page}:${pageSize}`, async () => {
    try {
      const d = await api<{ list: any[]; total: number }>(
        `/public/albums?page=${page}&pageSize=${pageSize}`
      );
      return {
        list: (d.list || []).map((a) => ({
          id: String(a.id),
          title: a.title || a.name || "",
          url: absUrl(a.url || a.src || a.file_url || "") || "",
          thumb: absUrl(a.thumb_url || a.thumbnail || a.url),
          description: a.description || "",
        })) as AlbumItem[],
        total: d.total || 0,
      };
    } catch {
      return { list: [] as AlbumItem[], total: 0 };
    }
  });
}

export interface Song {
  id?: string;
  neteaseId?: string;
  name: string;
  artist: string;
  url: string;
  pic: string;
  lrc: string;
}
export async function getPlaylist(): Promise<{ songs: Song[]; total: number }> {
  return cachedContent("playlist", async () => {
    try {
      const d = await api<any>("/public/music/playlist");
      return { songs: d?.songs || [], total: Number(d?.total || 0) };
    } catch {
      return { songs: [], total: 0 };
    }
  });
}

export interface ArticleStatistics {
  total_posts: number;
  total_words: number;
  avg_words: number;
  total_views: number;
  category_stats: { name: string; count: number }[];
  tag_stats: { name: string; count: number }[];
  top_viewed_posts: { id: string; title: string; views: number; cover_url: string }[];
  publish_trend: { month: string; count: number }[];
}
export async function getArticleStatistics(): Promise<ArticleStatistics | null> {
  return cachedContent("articles-statistics", async () => {
    try {
      return await api<ArticleStatistics>("/public/articles/statistics");
    } catch {
      return null;
    }
  });
}

export async function getBasicStatistics(): Promise<any | null> {
  return cachedContent("statistics-basic", async () => {
    try {
      return await api<any>("/public/statistics/basic");
    } catch {
      return null;
    }
  });
}

export async function getDonations(): Promise<{ list: any[]; total: number }> {
  return cachedContent("donations", async () => {
    try {
      const res = await api<any>("/pro/donations?page=1&pageSize=100");
      const rows = Array.isArray(res) ? res : res?.list || [];
      const count = Number(res?.total ?? rows.length ?? 0);
      return { list: rows, total: count };
    } catch {
      return { list: [], total: 0 };
    }
  });
}

export interface LatestComment {
  id: string;
  nickname: string;
  content: string;
  created_at: string;
  avatar?: string;
  is_admin: boolean;
  reply_to?: string;
  children: any[];
  like_count: number;
  /** 评论所属页面路径，用于跳回原文并定位到 #comment-{id} */
  target_path: string;
  /** 评论所属页面标题，作为来源链接的默认文字 */
  target_title: string;
}

export async function getLatestComments(page = 1, pageSize = 20): Promise<LatestComment[]> {
  return cachedContent(`latest-comments:${page}:${pageSize}`, async () => {
    try {
      const d = await api<any>(`/public/comments/latest?page=${page}&pageSize=${pageSize}`);
      const list = Array.isArray(d) ? d : d?.list || d?.comments || [];
      return list.map((c: any) => ({
        id: String(c.id),
        nickname: c.nickname || c.author || "匿名",
        content: typeof c.content_html === "string" ? c.content_html : (c.content || ""),
        created_at: c.created_at || "",
        avatar: absUrl(c.avatar || c.avatar_url),
        is_admin: Boolean(c.is_admin || c.is_author || c.is_admin_comment),
        reply_to: c.reply_to,
        children: c.children || [],
        like_count: c.like_count || 0,
        target_path: typeof c.target_path === "string" ? c.target_path : "",
        target_title: typeof c.target_title === "string" ? c.target_title : "",
      }));
    } catch {
      return [];
    }
  });
}

export async function getRandomArticle(): Promise<{ id: string; is_doc: boolean } | null> {
  try {
    const d = await api<any>("/public/articles/random");
    return { id: String(d?.id ?? d?.article?.id ?? ""), is_doc: Boolean(d?.is_doc) };
  } catch {
    return null;
  }
}

const API_ORIGIN = API_BASE.replace(/\/api\/?$/, "");

export function articleImage(url: string | undefined): string {
  return absUrl(url) || "";
}

export function apiOrigin(): string {
  return API_ORIGIN;
}

export interface CategoryTerm {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  count: number;
  sort_order?: number;
}

export interface TagTerm {
  id: string;
  name: string;
  slug?: string;
  count: number;
}

export interface ArchiveYear {
  year: number;
  count: number;
}

export interface ArticleListResult {
  list: PostEntry[];
  total: number;
  page: number;
  pageSize: number;
}

const contentCache = new Map<string, { at: number; value: unknown }>();
const CONTENT_TTL = 30_000;

async function cachedContent<T>(key: string, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = contentCache.get(key);
  if (hit && now - hit.at < CONTENT_TTL) return hit.value as T;
  const value = await load();

  const isEmpty =
    (Array.isArray(value) && value.length === 0) ||
    (!!value && typeof value === "object" && "list" in value &&
      Array.isArray((value as any).list) && (value as any).list.length === 0 && !(value as any).total);
  if (value !== undefined && value !== null && !isEmpty) contentCache.set(key, { at: now, value });
  return value;
}

export async function getCategories(): Promise<CategoryTerm[]> {
  return cachedContent("categories", async () => {
    try {
      const data = await api<any[]>("/post-categories");
      return (Array.isArray(data) ? data : []).map((c) => ({
        id: String(c?.id ?? ""),
        name: String(c?.name ?? ""),
        slug: c?.slug ? String(c.slug) : undefined,
        description: c?.description ? String(c.description) : undefined,
        count: Number(c?.count ?? 0),
        sort_order: Number(c?.sort_order ?? 0),
      })).filter((c) => c.name);
    } catch {
      return [];
    }
  });
}

export async function getTags(sort: "count" | "name" = "count"): Promise<TagTerm[]> {
  return cachedContent(`tags:${sort}`, async () => {
    try {
      const data = await api<any[]>(`/post-tags?sort=${sort}`);
      return (Array.isArray(data) ? data : []).map((t) => ({
        id: String(t?.id ?? ""),
        name: String(t?.name ?? ""),
        slug: t?.slug ? String(t.slug) : undefined,
        count: Number(t?.count ?? 0),
      })).filter((t) => t.name);
    } catch {
      return [];
    }
  });
}

let cachedTagSlugMap: Map<string, string> | null = null;

export async function tagHrefMap(): Promise<Map<string, string>> {
  if (cachedTagSlugMap && cachedTagSlugMap.size > 0) return cachedTagSlugMap;
  const tags = await getTags("count");
  const map = new Map<string, string>();
  for (const tag of tags) {
    if (tag.slug) {
      map.set(tag.name, tag.slug);
      map.set(tag.slug, tag.slug);
    }
  }

  if (map.size > 0) cachedTagSlugMap = map;
  return map;
}

export function tagLink(name: string, map?: Map<string, string>): string {
  const slug = map?.get(name) || name;
  return `/tags/${encodeURIComponent(slug)}`;
}

export async function getArchiveYears(): Promise<ArchiveYear[]> {
  const posts = await getAllPosts();
  const counts = new Map<number, number>();
  for (const post of posts) {
    const y = post.data.date.getFullYear();
    if (Number.isFinite(y)) counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => b.year - a.year);
}

export async function getArticleList(params: {
  page?: number;
  pageSize?: number;
  category?: string;
  tag?: string;
  year?: number;
  month?: number;
} = {}): Promise<ArticleListResult> {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.max(1, Number(params.pageSize) || 12);
  const q = new URLSearchParams();
  q.set("page", String(page));
  q.set("pageSize", String(pageSize));
  if (params.category) q.set("category", params.category);
  if (params.tag) q.set("tag", params.tag);
  if (params.year) q.set("year", String(params.year));
  if (params.month) q.set("month", String(params.month));
  return cachedContent(`articles:${q.toString()}`, async () => {
    try {
      const data = await api<{ list: AnheyuArticle[]; total: number }>(`/public/articles?${q.toString()}`);
      const list = Array.isArray(data?.list) ? data.list : [];
      return {
        list: list.map(toEntry),
        total: Number(data?.total ?? 0),
        page,
        pageSize,
      };
    } catch {
      return { list: [], total: 0, page, pageSize };
    }
  });
}
