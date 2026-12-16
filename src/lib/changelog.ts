export interface ChangelogItem {
  id: number;
  tagName: string;
  name: string;
  body: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
  isLatest: boolean;
}

const CHANGELOG_API = 'https://anheyuofficialwebsiteapi.anheyu.com/api/v1/changelog';

export async function getChangelog(page = 1, limit = 20): Promise<{ list: ChangelogItem[]; total: number }> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    detail: 'true',
    prerelease: 'false',
    draft: 'false',
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${CHANGELOG_API}?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.code !== 200 || !json.data) throw new Error(json.message || '接口返回失败');
    const list = (json.data.list || []).map((it: any) => ({
      id: it.id,
      tagName: it.tagName || '',
      name: it.name || it.tagName || '',
      body: it.body || '',
      publishedAt: it.publishedAt || it.createdAt || '',
      htmlUrl: it.htmlUrl || '',
      prerelease: Boolean(it.prerelease),
      isLatest: Boolean(it.isLatest),
    }));
    return { list, total: Number(json.data.total) || list.length };
  } finally {
    clearTimeout(timer);
  }
}
