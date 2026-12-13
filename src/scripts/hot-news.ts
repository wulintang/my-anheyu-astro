const sourceMap: Record<string, string> = {
  weibo: 'https://api.wulintang.net/weibo',
  bilibili: 'https://api.wulintang.net/bilibili',
  douyin: 'https://api.wulintang.net/douyin',
  zhihu: 'https://api.wulintang.net/zhihu',
  kr: 'https://api.wulintang.net/36kr',
  baidu: 'https://api.wulintang.net/baidu',
  sspai: 'https://api.wulintang.net/sspai',
  ithome: 'https://api.wulintang.net/ithome',
  thepaper: 'https://api.wulintang.net/thepaper',
  toutiao: 'https://api.wulintang.net/toutiao',
  tieba: 'https://api.wulintang.net/tieba',
  juejin: 'https://api.wulintang.net/juejin',
  newsqq: 'https://api.wulintang.net/qq-news',
  lol: 'https://api.wulintang.net/lol',
  netease: 'https://api.wulintang.net/netease-news',
  hellogithub: 'https://api.wulintang.net/hellogithub'
};

const hotUrlMap: Record<string, string> = {
  weibo: 'https://hot.dao.js.cn/#/list?type=weibo',
  bilibili: 'https://hot.dao.js.cn/#/list?type=bilibili',
  douyin: 'https://hot.dao.js.cn/#/list?type=douyin',
  zhihu: 'https://hot.dao.js.cn/#/list?type=zhihu',
  kr: 'https://hot.dao.js.cn/#/list?type=36kr',
  baidu: 'https://hot.dao.js.cn/#/list?type=baidu',
  sspai: 'https://hot.dao.js.cn/#/list?type=sspai',
  ithome: 'https://hot.dao.js.cn/#/list?type=ithome',
  thepaper: 'https://hot.dao.js.cn/#/list?type=thepaper',
  toutiao: 'https://hot.dao.js.cn/#/list?type=toutiao',
  tieba: 'https://hot.dao.js.cn/#/list?type=tieba',
  juejin: 'https://hot.dao.js.cn/#/list?type=juejin',
  newsqq: 'https://hot.dao.js.cn/#/list?type=qq-news',
  lol: 'https://hot.dao.js.cn/#/list?type=lol',
  netease: 'https://hot.dao.js.cn/#/list?type=netease-news',
  hellogithub: 'https://hot.dao.js.cn/#/list?type=hellogithub'
};

const nameMap: Record<string, string> = {
  weibo: '微博热搜', bilibili: '哔哩哔哩', douyin: '抖音热搜',
  zhihu: '知乎热榜', kr: '36氪', baidu: '百度热搜',
  sspai: '少数派', ithome: 'IT之家', thepaper: '澎湃新闻',
  toutiao: '今日头条', tieba: '百度贴吧', juejin: '掘金社区',
  newsqq: '腾讯新闻', lol: '英雄联盟', netease: '网易新闻',
  hellogithub: 'HelloGitHub'
};

const CACHE_PREFIX = 'hot_news_';
const CACHE_DURATION = 5 * 60 * 1000;
const DISPLAY_COUNT = 10;

interface HotItem { title: string; url: string; }

function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c] || c));
}

function getCache(sid: string): HotItem[] | null {
  try {
    const str = localStorage.getItem(CACHE_PREFIX + sid);
    if (!str) return null;
    const data = JSON.parse(str);
    if (Date.now() - data.timestamp > CACHE_DURATION) {
      localStorage.removeItem(CACHE_PREFIX + sid);
      return null;
    }
    return data.list;
  } catch {
    localStorage.removeItem(CACHE_PREFIX + sid);
    return null;
  }
}

function setCache(sid: string, list: HotItem[]): void {
  try {
    localStorage.setItem(CACHE_PREFIX + sid, JSON.stringify({ timestamp: Date.now(), list }));
  } catch { }
}

function buildCardHtml(sid: string, list: HotItem[]): string {
  const name = nameMap[sid] || sid;
  const hotUrl = hotUrlMap[sid] || '#';
  let html = `<div class="hot-news-card" data-hot-card="${esc(sid)}">
    <div class="hot-news-card-header">
      <div class="hot-news-card-title">${esc(name)}</div>
      <span class="hot-news-card-badge" role="link" tabindex="0" data-url="${esc(hotUrl)}">${list.length} 条</span>
    </div>
    <div class="hot-news-list">`;
  list.slice(0, DISPLAY_COUNT).forEach((item, idx) => {
    const rankClass = idx === 0 ? 'top-1' : idx === 1 ? 'top-2' : idx === 2 ? 'top-3' : 'normal';
    html += `<div class="hot-news-item">
      <span class="hot-news-rank ${rankClass}">${idx + 1}</span>
      <span class="hot-news-link" role="link" tabindex="0" data-url="${esc(item.url || '')}">${esc(item.title || '')}</span>
    </div>`;
  });
  html += '</div></div>';
  return html;
}

function onNavigate(e: Event): void {
  const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-url]');
  if (!el) return;
  window.open(el.dataset.url || '', '_blank', 'noopener,noreferrer');
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-url]');
  if (!el) return;
  e.preventDefault();
  window.open(el.dataset.url || '', '_blank', 'noopener,noreferrer');
}

let mounted = false;
let currentAbort: AbortController | null = null;

function mount(): void {
  if (mounted) return;
  const root = document.querySelector<HTMLElement>('[data-hot-root]');
  if (!root) return;
  mounted = true;
  root.innerHTML = '';

  const ac = new AbortController();
  currentAbort = ac;
  root.addEventListener('click', onNavigate, { signal: ac.signal });
  root.addEventListener('keydown', onKeydown as EventListener, { signal: ac.signal });

  const entries = Object.entries(sourceMap);
  const dataMap: Record<string, HotItem[]> = {};

  const tasks = entries.map(async ([sid, url]) => {
    const cached = getCache(sid);
    if (cached) {
      dataMap[sid] = cached;
      return;
    }
    try {
      const res = await fetch(url, { signal: ac.signal });
      if (!res.ok) return;
      const json = await res.json();
      const list: HotItem[] = Array.isArray(json.data) ? json.data : [];
      if (list.length) {
        setCache(sid, list);
        dataMap[sid] = list;
      }
    } catch { }
  });

  void Promise.all(tasks).then(() => {
    if (ac.signal.aborted) return;
    const cards = entries
      .filter(([sid]) => dataMap[sid]?.length)
      .map(([sid]) => buildCardHtml(sid, dataMap[sid]))
      .join('');
    root.innerHTML = cards
      ? `<div class="hot-news-grid">${cards}</div>`
      : '<p class="hot-news-error">热榜数据暂时无法加载</p>';
  });
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  currentAbort?.abort();
  currentAbort = null;
  mounted = false;
});
