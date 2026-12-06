import { getLinks, type Link } from './anheyu';

/** 单个友链的 feed 卡片：来源友链 + 该友链最新若干条（仅标题+日期） */
export interface MomentSource {
  source: string;
  sourceUrl: string;
  logo?: string;
  /** 该友链最新一条的时间戳（毫秒），用于卡片间排序 */
  latest: number;
  items: { title: string; url: string; date: string }[];
}

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
}

function stripTags(html: string): string {
  return decodeEntities(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readTag(block: string, names: string[]): string {
  for (const name of names) {
    const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i');
    const match = block.match(re);
    if (match && match[1]) return match[1].trim();
  }
  return '';
}

function readLink(block: string): string {
  const textLink = readTag(block, ['link', 'guid']);
  if (textLink && /^https?:\/\//i.test(textLink)) return decodeEntities(textLink);
  const attr = block.match(/<link[^>]+href=["']([^"']+)["']/i);
  return attr ? decodeEntities(attr[1]) : '';
}

function parseFeed(xml: string): { title: string; url: string; timestamp: number }[] {
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
  return blocks
    .map((block) => {
      const title = stripTags(readTag(block, ['title'])) || '未命名文章';
      const url = readLink(block);
      if (!url) return null;
      const dateText = readTag(block, ['pubDate', 'published', 'updated', 'dc:date']);
      const parsed = dateText ? new Date(dateText) : null;
      const timestamp = parsed && !Number.isNaN(parsed.getTime()) ? parsed.getTime() : 0;
      return { title, url, timestamp };
    })
    .filter((item): item is { title: string; url: string; timestamp: number } => item !== null)
    .sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * 朋友圈：每个提供 feed 的友链一张卡片，卡内最新 perSource 条（仅标题+日期）。
 * 卡片之间按该友链最新一条的时间降序：最近更新的友链排最前。
 * 不硬编码任何域名，feed 地址全部来自后台友链数据。
 */
export async function getMomentSources(perSource = 10): Promise<MomentSource[]> {
  const links = (await getLinks()).filter((link): link is Link & { rssUrl: string } => Boolean(link.rssUrl));
  const sources = await Promise.all(
    links.map(async (link) => {
      try {
        const response = await fetch(link.rssUrl, {
          signal: AbortSignal.timeout(6000),
          headers: { 'User-Agent': 'anheyu-astro/1.0' },
        });
        if (!response.ok) return null;
        const xml = await response.text();
        const parsed = parseFeed(xml).slice(0, perSource);
        if (parsed.length === 0) return null;
        const latest = parsed[0].timestamp;
        return {
          source: link.name,
          sourceUrl: link.url,
          logo: link.logo,
          latest,
          items: parsed.map((p) => ({
            title: p.title,
            url: p.url,
            date: p.timestamp ? new Date(p.timestamp).toISOString() : '',
          })),
        } satisfies MomentSource;
      } catch {
        return null;
      }
    })
  );
  return sources
    .filter((s): s is MomentSource => s !== null)
    .sort((a, b) => b.latest - a.latest);
}
