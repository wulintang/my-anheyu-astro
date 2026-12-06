import { getLinks, type Link } from './anheyu';

export interface MomentItem {
  title: string;
  url: string;
  date: string;
  summary: string;
  source: string;
  sourceUrl: string;
  logo?: string;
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

function parseFeed(xml: string, link: Link): MomentItem[] {
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
  return blocks
    .map((block) => {
      const rawTitle = readTag(block, ['title']);
      const rawSummary = readTag(block, ['description', 'summary', 'content:encoded', 'content']);
      const dateText = readTag(block, ['pubDate', 'published', 'updated', 'dc:date']);
      const url = readLink(block);
      if (!url) return null;
      const parsedDate = dateText ? new Date(dateText) : null;
      const date = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : '';
      return {
        title: stripTags(rawTitle) || '未命名文章',
        url,
        date,
        summary: stripTags(rawSummary).slice(0, 180),
        source: link.name,
        sourceUrl: link.url,
        logo: link.logo,
      } satisfies MomentItem;
    })
    .filter((item): item is MomentItem => item !== null);
}

/** 朋友圈：按后台 moments 配置聚合友链 RSS，不硬编码任何域名。 */
export async function getMoments(limit = 24): Promise<MomentItem[]> {
  const links = (await getLinks()).filter((link): link is Link & { rssUrl: string } => Boolean(link.rssUrl));
  const groups = await Promise.all(
    links.map(async (link) => {
      try {
        const response = await fetch(link.rssUrl, {
          signal: AbortSignal.timeout(6000),
          headers: { 'User-Agent': 'anheyu-astro/1.0' },
        });
        if (!response.ok) return [] as MomentItem[];
        const xml = await response.text();
        return parseFeed(xml, link).slice(0, limit);
      } catch {
        return [] as MomentItem[];
      }
    })
  );
  return groups
    .flat()
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .slice(0, limit);
}
