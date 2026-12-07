import { getLinks, type Link } from './anheyu';

/** 单个友链的 feed 元信息（SSR 阶段只出骨架，RSS 内容由客户端异步加载） */
export interface MomentSourceMeta {
  source: string;
  sourceUrl: string;
  logo?: string;
  description?: string;
  rssUrl: string;
}

/** 客户端异步解析后的 feed 条目 */
export interface MomentFeedItem {
  title: string;
  url: string;
  date: string;
  timestamp: number;
}

/**
 * 只返回有 RSS 的友链元信息，不做任何网络请求，SSR 秒开。
 * 标题/描述来自后台友链配置；RSS 地址全部来自后台，零硬编码。
 */
export async function getMomentSourcesMeta(): Promise<MomentSourceMeta[]> {
  const links: Link[] = await getLinks();
  return links
    .filter((link) => Boolean(link.rssUrl))
    .map((link) => ({
      source: link.name,
      sourceUrl: link.url,
      logo: link.logo,
      description: link.description,
      rssUrl: link.rssUrl!,
    }));
}
