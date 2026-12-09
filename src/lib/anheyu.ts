// anheyu 公开 API 数据层。服务端 SSR fetch，浏览器不直接接触后端域名，无 CORS。

// 后端源站地址必须由部署环境变量提供。绝不能默认指向本站域名：
// 本站 /api/* 是反代端点，SSR 再 fetch 自己会形成循环（502 fetch failed）。
const BACKEND_ORIGIN = String(
  import.meta.env.PUBLIC_ANHEYU_ORIGIN || import.meta.env.PUBLIC_ANHEYU_API_BASE || ""
).replace(/\/api\/?$/, "").replace(/\/$/, "");
const API_BASE = BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/api` : "";

type Envelope<T> = { code: number; message: string; data: T };

// R2：大响应接口（如 136KB 的 site-config）会间歇性超时，取数加超时 + 有限重试。
const API_TIMEOUT_MS = 8000;
const API_RETRIES = 2;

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
  // R3：失败显性化，记录到服务端日志，不再静默吞掉。
  console.error(`[anheyu] API ${path} 取数失败（已重试 ${API_RETRIES} 次）：${msg}`);
  throw new Error(`API ${path} 取数失败：${msg}`);
}

// 会 302 到图床的后端媒体路径，必须由浏览器走本站同源 /api 反代：
// 浏览器跨站直连后端域名（如 api.blog.dao.js.cn）会被 EO 反爬 JS 挑战拦截，
// 返回 text/html 而不是图片，导致封面/头像整片裂图；同源相对路径实测返回 200 webp。
// 只覆盖本站 /api/* 反代端点能代理的路径，避免把 /static/ 等无反代的路径压成相对后 404。
const SAME_ORIGIN_MEDIA = /^\/api\/(?:f|pro\/f|pro\/images)\//;

function absUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) {
    // 后端域名下的媒体绝对地址压回同源相对，避免跨站反爬裂图；外部 CDN 原样保留
    try {
      const parsed = new URL(url);
      const backendHost = BACKEND_ORIGIN ? new URL(BACKEND_ORIGIN).host : "";
      if (backendHost && parsed.host === backendHost && SAME_ORIGIN_MEDIA.test(parsed.pathname)) {
        return parsed.pathname + parsed.search;
      }
    } catch {
      // 无法解析则原样返回
    }
    return url;
  }
  if (url.startsWith("/")) {
    // 媒体路径保持同源相对；其它相对路径仍拼后端绝对地址
    if (SAME_ORIGIN_MEDIA.test(url)) return url;
    return BACKEND_ORIGIN ? new URL(url, BACKEND_ORIGIN).toString() : url;
  }
  return url;
}

/** 主题组件消费的文章形状（对齐 PostEntry 的 data 字段） */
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
  viewCount: number;
  readingTime: number;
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
    viewCount: a.view_count || 0,
    readingTime: a.reading_time || 0,
  };
}

async function getArticles(page = 1, pageSize = 100) {
  return api<{ list: AnheyuArticle[]; total: number; page: number; pageSize: number }>(
    `/public/articles?page=${page}&pageSize=${pageSize}`
  );
}

let cachedPosts: PostEntry[] | null = null;

export async function getAllPosts(): Promise<PostEntry[]> {
  // 空数组也是 truthy：旧代码 catch 里 cachedPosts=[] 会让一次抖动永久固化成空列表，
  // 首页文章整片消失且再也不重试。只有非空结果才算缓存命中。
  if (cachedPosts && cachedPosts.length > 0) return cachedPosts;
  try {
    const first = await getArticles(1, 100);
    const all = [...first.list];
    const totalPages = Math.ceil(first.total / first.pageSize);
    for (let p = 2; p <= totalPages; p++) {
      const r = await getArticles(p, 100);
      all.push(...r.list);
    }
    const entries = all.map(toEntry);
    if (entries.length > 0) cachedPosts = entries; // 空结果不缓存，下次请求重试
    return entries;
  } catch {
    // 失败回退上次成功值；没有历史值才返回空，且不固化，等待下次重试
    return cachedPosts ?? [];
  }
}

export async function getPost(slug: string): Promise<PostEntry | null> {
  try {
    const a = await api<AnheyuArticle>(`/public/articles/${encodeURIComponent(slug)}`);
    const post = toEntry(a);
    post.prev = a.prev_article ? toEntry(a.prev_article) : null;
    post.next = a.next_article ? toEntry(a.next_article) : null;
    return post;
  } catch {
    // 详情接口失败时从已缓存列表按 abbrlink / id 兜底，避免整篇 404
    const posts = await getAllPosts();
    return posts.find((p) => p.id === slug) || null;
  }
}

// ---------- 站点配置 ----------
/** 后台单个菜单项：link 是单链接跳转，dropdown 是带子菜单的下拉 */
export interface MenuEntry {
  title: string;
  href: string;
  icon?: string;
  external: boolean;
  type: 'link' | 'dropdown';
  items?: MenuEntry[];
}

/** 后台评论配置（comment.*，对齐后端 CommentSection / CommentForm） */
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

/** 后台友链申请配置（FRIEND_LINK_*，对齐后端 ApplyLink） */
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
  /** 站点 URL（SEO canonical / og:url），来自后台 SITE_URL */
  siteUrl: string;
  /** 站点关键词（SEO keywords），来自后台 SITE_KEYWORDS */
  keywords: string[];
  author: string;
  authorTitle: string;
  authorDescription: string;
  email: string;
  avatar: string;
  /** Gravatar 服务地址与默认头像类型（评论头像用，禁止前端硬编码） */
  gravatarUrl: string;
  gravatarDefault: string;
  socials: { name: string; href: string; icon?: string }[];
  registrationEnabled: boolean;
  commentLoginRequired: boolean;
  commentEnabled: boolean;
  comment: CommentConfig;
  friendLink: FriendLinkConfig;
  /** 后台菜单：dropdown 顶级带子项，link 为单链接跳转 */
  menu: MenuEntry[];
  // 站点图标/Logo，全部来自后台配置，前端零硬编码
  iconUrl: string;
  logoUrl: string;
  logo192: string;
  logo512: string;
  // 后台自定义代码注入（对应后端 app/layout.tsx 的 6 项）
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

// 站点配置取数：后台可配置项必须实时生效，所以不做永久缓存——每个新请求都会重新请求后端。
// 但 getSiteSettings / getSiteConfigRaw 底层是同一个接口，同一次 SSR 内会被成对调用多次，
// 用 in-flight 合并成一次 HTTP；后端偶发抖动时不能整页 500，失败回退上次成功值。
let configInflight: Promise<any> | null = null;
let lastGoodConfig: any = null;

function fetchSiteConfigRaw(): Promise<any> {
  if (configInflight) return configInflight;
  configInflight = (async () => {
    try {
      const cfg = await api<any>("/public/site-config");
      if (cfg && typeof cfg === "object") lastGoodConfig = cfg;
      return cfg;
    } catch {
      // 实时取数失败时不再抛错，回退上一次成功值（无则空对象），避免整页 500。
      return lastGoodConfig ?? {};
    } finally {
      configInflight = null;
    }
  })();
  return configInflight;
}

/** 后端原始站点配置（供内置页读取 about.page / equipment.list 等结构化配置） */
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

  // 后台顶部菜单：保留后端的顶级/二级结构。
  // dropdown（type="dropdown" 或带 items）= 顶级标题 + 子菜单；其余为单链接跳转。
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
    // 菜单配置损坏时忽略
  }

  // 后台评论配置：comment 是嵌套对象，兼容扁平旧 key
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
    // 后端 site-config 的 comment 是嵌套对象（不是扁平 key），优先读嵌套、兼容扁平旧值。
    commentLoginRequired: comment.loginRequired,
    commentEnabled: comment.enable,
    comment,
    friendLink,
    menu,
    // 站点图标/Logo：全部来自后台，前端不写死任何路径
    iconUrl: absUrl(cfg.ICON_URL) || "",
    logoUrl: absUrl(cfg.LOGO_URL) || "",
    logo192: absUrl(cfg.LOGO_URL_192x192) || "",
    logo512: absUrl(cfg.LOGO_URL_512x512) || "",
    // 后台自定义代码注入
    customCss: typeof cfg.CUSTOM_CSS === "string" ? cfg.CUSTOM_CSS : "",
    customJs: typeof cfg.CUSTOM_JS === "string" ? cfg.CUSTOM_JS : "",
    customHeaderHtml: typeof cfg.CUSTOM_HEADER_HTML === "string" ? cfg.CUSTOM_HEADER_HTML : "",
    customFooterHtml: typeof cfg.CUSTOM_FOOTER_HTML === "string" ? cfg.CUSTOM_FOOTER_HTML : "",
    customPostTopHtml: typeof cfg.CUSTOM_POST_TOP_HTML === "string" ? cfg.CUSTOM_POST_TOP_HTML : "",
    customPostBottomHtml: typeof cfg.CUSTOM_POST_BOTTOM_HTML === "string" ? cfg.CUSTOM_POST_BOTTOM_HTML : "",
  };
}

// ---------- 单页（后台自定义页面） ----------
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
  try {
    const p = path.startsWith("/") ? path : `/${path}`;
    return await api<AnheyuPage>(
      `/public/pages/${p.split("/").filter(Boolean).map(encodeURIComponent).join("/")}`
    );
  } catch {
    return null;
  }
}

// ---------- 友链 ----------
// 后端 FriendLinkPageClient / LinkListSection 的渲染规则：
// 1) 先取「有已通过友链」的分类列表（/public/link-categories）
// 2) 每个分类单独取友链，pageSize=200（官方前端固定值），按 category_id 过滤
// 3) style=card 是有截图的卡片，style=list 是卡片列表（后端 flink-list-item）；总数取接口返回的 total
// 只请求一次 /public/links 且不带 pageSize 会走后端默认分页，导致展示不全。
export interface Link {
  id?: string;
  name: string;
  url: string;
  logo?: string;
  /** 网站截图，card 样式用它做卡片主图（后端 SiteCardGroup） */
  siteshot?: string;
  description?: string;
  category?: string;
  /** 友链 RSS 地址：朋友圈 /fcircle 用它聚合好友最新文章 */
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

/** 按分类完整拉取友链（与后端官方 pageSize=200 的行为一致） */
export async function getLinkGroups(): Promise<LinkGroup[]> {
  let categories: LinkCategory[] = [];
  try {
    const list = await api<any[]>("/public/link-categories");
    categories = (list || []).map((c) => ({
      id: String(c.id),
      name: c.name || c.title || "",
      // 与后端 LinkListSection / flink.scss 一致：card 与 list 都是卡片，只是布局不同
      style: c.style === "card" ? "card" : "list",
      description: c.description || "",
    }));
  } catch {
    categories = [];
  }

  // 无分类时，退化为一次性拉全量（仍然带 pageSize=200，避免默认分页截断）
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
  // 与后端一致：即使某分类暂无友链也保留分组标题
  return groups;
}

/** 兼容旧调用：返回全部友链（按分类聚合，带 pageSize=200） */
export async function getLinks(): Promise<Link[]> {
  const groups = await getLinkGroups();
  return groups.flatMap((g) => g.links);
}

export async function getLinkCategories(): Promise<LinkCategory[]> {
  try {
    const list = await api<any[]>("/public/link-categories");
    return (list || []).map((c) => ({
      id: String(c.id),
      name: c.name || c.title || "",
      // 与后端 LinkListSection / flink.scss 一致：card 与 list 都是卡片，只是布局不同
      style: c.style === "card" ? "card" : "list",
      description: c.description || "",
    }));
  } catch {
    return [];
  }
}

// ---------- 相册 ----------
export interface AlbumItem {
  id: string;
  title?: string;
  url: string;
  thumb?: string;
  description?: string;
}
export async function getAlbums(page = 1, pageSize = 30) {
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
}

// ---------- 验证码配置 ----------
export interface CaptchaConfig {
  provider: "none" | "turnstile" | "geetest" | "image";
  turnstile_site_key?: string;
  geetest_captcha_id?: string;
  image_captcha_length?: number;
}
export async function getCaptchaConfig(): Promise<CaptchaConfig> {
  try {
    return await api<CaptchaConfig>("/public/captcha/config");
  } catch {
    return { provider: "none" };
  }
}

// ---------- 评论 ----------
export interface Comment {
  id: string;
  nickname: string;
  content: string;
  contentHtml?: string;
  created_at: string;
  avatar?: string;
  emailMd5?: string;
  is_admin?: boolean;
  isAnonymous?: boolean;
  region?: string;
  ua?: string;
  replyToNick?: string;
  reply_to?: string;
  children?: Comment[];
  totalChildren?: number;
  like_count?: number;
}
export interface CommentPage {
  list: Comment[];
  total: number;
  totalWithChildren: number;
  hasMore: boolean;
}

function mapComment(c: any): Comment {
  const children = Array.isArray(c.children) ? c.children.map(mapComment) : [];
  return {
    id: String(c.id ?? ""),
    nickname: c.nickname || c.author || "匿名",
    content: c.content || "",
    contentHtml: typeof c.content_html === "string" ? c.content_html : undefined,
    created_at: c.created_at || "",
    avatar: absUrl(c.avatar || c.avatar_url),
    emailMd5: typeof c.email_md5 === "string" ? c.email_md5 : undefined,
    is_admin: Boolean(c.is_admin || c.is_author || c.is_admin_comment),
    isAnonymous: Boolean(c.is_anonymous),
    region: typeof c.ip_location === "string" ? c.ip_location : undefined,
    ua: typeof c.user_agent === "string" ? c.user_agent : undefined,
    replyToNick: typeof c.reply_to_nick === "string" ? c.reply_to_nick : undefined,
    reply_to: c.reply_to,
    children,
    totalChildren: Number(c.total_children || 0),
    like_count: c.like_count || 0,
  };
}

/** 评论分页（供 SSR / 客户端无限加载），page 从 1 开始 */
export async function getCommentsPage(targetPath: string, page = 1, pageSize = 10): Promise<CommentPage> {
  try {
    const d = await api<any>(
      `/public/comments?target_path=${encodeURIComponent(targetPath)}&page=${page}&pageSize=${pageSize}`
    );
    const list: any[] = Array.isArray(d) ? d : d?.list || d?.comments || [];
    const total = Number(d?.total || list.length);
    const totalWithChildren = Number(d?.total_with_children || total);
    return {
      list: list.map(mapComment),
      total,
      totalWithChildren,
      hasMore: page * pageSize < total,
    };
  } catch {
    return { list: [], total: 0, totalWithChildren: 0, hasMore: false };
  }
}

export async function getComments(targetPath: string): Promise<Comment[]> {
  return (await getCommentsPage(targetPath, 1, 100)).list;
}

// ---------- 后端内置页面数据 ----------

/** 音乐馆播放列表：GET /public/music/playlist -> { songs, total } */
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
  try {
    const d = await api<any>("/public/music/playlist");
    return { songs: d?.songs || [], total: Number(d?.total || 0) };
  } catch {
    return { songs: [], total: 0 };
  }
}

/** 文章统计：GET /public/articles/statistics */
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
  try {
    return await api<ArticleStatistics>("/public/articles/statistics");
  } catch {
    return null;
  }
}

/** 全站最新评论：GET /public/comments/latest */
export async function getLatestComments(page = 1, pageSize = 20): Promise<Comment[]> {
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
    }));
  } catch {
    return [];
  }
}

/** 随机文章：GET /public/articles/random -> { id, is_doc } */
export async function getRandomArticle(): Promise<{ id: string; is_doc: boolean } | null> {
  try {
    const d = await api<any>("/public/articles/random");
    return { id: String(d?.id ?? d?.article?.id ?? ""), is_doc: Boolean(d?.is_doc) };
  } catch {
    return null;
  }
}

const API_ORIGIN = API_BASE.replace(/\/api\/?$/, "");

/** 后端图片绝对地址（供组件调用） */
export function articleImage(url: string | undefined): string {
  return absUrl(url) || "";
}

/** 后端 API 源（供前端脚本拼接） */
export function apiOrigin(): string {
  return API_ORIGIN;
}

export function postUrl(slug: string): string {
  return `/posts/${encodeURIComponent(slug)}/`;
}

/* ------------------------------------------------------------------ *
 * 分类 / 标签 / 归档：对齐后端三个独立页面各自的接口
 * 分类云 GET /api/post-categories
 * 标签云 GET /api/post-tags?sort=count
 * 归档年月清单 GET /api/public/articles/archives -> { list: [{year,month,count}] }
 * 文章列表 GET /api/public/articles?page&pageSize&category&tag&year&month
 * ------------------------------------------------------------------ */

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

export interface ArchiveMonth {
  year: number;
  month: number;
  count: number;
}

export interface ArticleListResult {
  list: PostEntry[];
  total: number;
  page: number;
  pageSize: number;
}

// 内容类数据（分类/标签/归档年月/文章列表）不是后台可配置项、变化低频，
// 加短时缓存避免每次 SSR 都实时打后端；配置类仍走上面的实时取数。
const contentCache = new Map<string, { at: number; value: unknown }>();
const CONTENT_TTL = 30_000;

async function cachedContent<T>(key: string, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = contentCache.get(key);
  if (hit && now - hit.at < CONTENT_TTL) return hit.value as T;
  const value = await load();
  // 失败兜底的空结果绝不缓存：后端偶发抖动时若把空列表固化 30s，
  // 就会出现「明明有文章却显示没有」、SPA 切页时列表时有时无。空结果下次请求重试。
  const isEmpty =
    (Array.isArray(value) && value.length === 0) ||
    (!!value && typeof value === "object" && "list" in value &&
      Array.isArray((value as any).list) && (value as any).list.length === 0 && !(value as any).total);
  if (value !== undefined && value !== null && !isEmpty) contentCache.set(key, { at: now, value });
  return value;
}

/** 分类云（后端 CategoryPageContent 用 useCategories） */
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

/** 标签云（后端 TagPageContent 用 useTags("count")） */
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

/**
 * 标签名 → slug 反查，供文章卡片/内页的标签链接使用。
 * 文章接口 post_tags 只给 name（slug 常为空），稳定 URL 必须用标签云里的 slug；
 * getTags 自带缓存，重复调用不会重复请求。查不到时回退 name，保证链接始终可点。
 */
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
  // 取数失败/空标签云不固化，下次请求重试；返回空 Map 让调用方回退 name
  if (map.size > 0) cachedTagSlugMap = map;
  return map;
}

/** 单个标签的站内链接：无尾斜杠 /tags/<slug>，slug 缺失回退 name。 */
export function tagLink(name: string, map?: Map<string, string>): string {
  const slug = map?.get(name) || name;
  return `/tags/${encodeURIComponent(slug)}`;
}

/** 归档年月清单（后端 /public/articles/archives 的原始年月分组数据） */
export async function getArchiveMonths(): Promise<ArchiveMonth[]> {
  return cachedContent("archive-months", async () => {
    try {
      const data = await api<{ list: ArchiveMonth[] }>("/public/articles/archives");
      const list = Array.isArray(data?.list) ? data.list : [];
      return list
        .map((m) => ({ year: Number(m.year), month: Number(m.month), count: Number(m.count ?? 0) }))
        .filter((m) => Number.isFinite(m.year) && Number.isFinite(m.month) && m.month >= 1 && m.month <= 12);
    } catch {
      return [];
    }
  });
}

/** 按分类 / 标签 / 年月分页拉文章列表，复用同一后端接口（对齐 FilteredArticleList + ArchiveList）。 */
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
