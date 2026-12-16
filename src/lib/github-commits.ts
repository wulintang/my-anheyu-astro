export interface GithubCommit {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  publishedAt: string;
  htmlUrl: string;
}

const COMMITS_API = 'https://api.github.com/repos/wulintang/my-anheyu-astro/commits';

export async function getGithubCommits(page = 1, perPage = 20): Promise<{ list: GithubCommit[]; hasMore: boolean }> {
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${COMMITS_API}?${params.toString()}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'astro-narrow',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr: any[] = await res.json();
    if (!Array.isArray(arr)) throw new Error('接口返回格式错误');
    const list = arr.map((c: any) => {
      const sha: string = c?.sha || '';
      const message: string = c?.commit?.message || '';
      return {
        sha,
        shortSha: sha.slice(0, 7),
        message: message.split('\n')[0] || '',
        author: c?.commit?.author?.name || c?.author?.login || '',
        publishedAt: c?.commit?.author?.date || '',
        htmlUrl: c?.html_url || '',
      };
    });
    return { list, hasMore: arr.length === perPage };
  } finally {
    clearTimeout(timer);
  }
}
