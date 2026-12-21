interface FeedItem {
  id: number | null;
  post_title: string;
  post_summary: string;
  post_url: string;
  published_at: string;
  fetched_at: string;
  created_at: string;
}

interface FeedGroup {
  link_id: number;
  link_name: string;
  link_url: string;
  link_logo: string;
  description: string;
  category: { name?: string; color?: string } | null;
  tag: { name?: string; color?: string } | null;
  items: FeedItem[];
}

document.addEventListener('astro:page-load', () => {
  const app = document.getElementById('moments-app') as HTMLElement | null;
  if (!app) return;
  const grid = app.querySelector<HTMLElement>('[data-moments-grid]');
  const statusEl = app.querySelector<HTMLElement>('[data-moments-status]');
  const statusText = app.querySelector<HTMLElement>('[data-moments-status-text]');
  const pagination = app.querySelector<HTMLElement>('[data-moments-pagination]');
  if (!grid) return;

  const PAGE_SIZE = 10;
  let allGroups: FeedGroup[] = [];
  let currentPage = 1;

  const FEED_JSON = 'https://dao.js.cn/api/moments.json';
  const CACHE_KEY = 'anheyu-moments-json';
  const TTL = 10 * 60 * 1000;

  let loadGeneration = 0;
  document.addEventListener('astro:before-swap', () => {
    loadGeneration++;
  });

  function esc(value: string): string {
    return String(value ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string)
    );
  }

  function fmt(value: string): string {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-CN');
  }

  function setStatus(text: string, active: boolean) {
    if (statusText) statusText.textContent = text;
    statusEl?.classList.toggle('border-accent', active);
    statusEl?.classList.toggle('text-accent-text', active);
  }

  function readCache(): FeedGroup[] | null {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const cached = JSON.parse(raw) as { timestamp: number; data: FeedGroup[] };
      if (!Array.isArray(cached.data) || Date.now() - cached.timestamp > TTL) return null;
      return cached.data;
    } catch {
      return null;
    }
  }

  function writeCache(data: FeedGroup[]) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), data }));
    } catch {}
  }

  function renderPage(page: number) {
    const totalPages = Math.max(1, Math.ceil(allGroups.length / PAGE_SIZE));
    currentPage = Math.min(Math.max(1, page), totalPages);
    const slice = allGroups.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    grid!.innerHTML = slice.map((group) => {
      const name = String(group.link_name || group.link_url || '');
      const avatar = group.link_logo
        ? `<span class="moments-logo-plate"><img src="${esc(group.link_logo)}" alt="" /></span>`
        : `<span class="moments-logo-placeholder">${esc(name.slice(0, 1))}</span>`;
      const items = (Array.isArray(group.items) ? group.items : []).map((item) => {
        const date = item.published_at || item.created_at || item.fetched_at;
        return `<li class="flex items-center gap-[var(--space-xs)] py-[var(--space-xs)]"><a href="${esc(item.post_url || group.link_url)}" target="_blank" rel="external nofollow" class="min-w-0 flex-1 truncate text-step-0 text-fg" data-tip-desc="${esc(item.post_title)}">${esc(item.post_title)}</a><time datetime="${esc(date)}" class="shrink-0 text-step--1 text-fg-muted">${fmt(date)}</time></li>`;
      }).join('');
      return `<article class="overflow-hidden card">
        <div class="flex items-center gap-[var(--space-xs)] border-b border-border px-[var(--space-s)] py-[var(--space-xs)]">${avatar}<span class="min-w-0 block truncate font-semibold text-fg">${esc(name)}</span><span class="ml-auto shrink-0 text-step--1 text-fg-muted">最新 ${(group.items || []).length} 篇</span></div>
        <ul class="divide-y divide-border px-[var(--space-s)]">${items}</ul>
      </article>`;
    }).join('');

    if (!pagination) return;
    if (totalPages <= 1) {
      pagination.innerHTML = '';
      return;
    }
    const button = (target: number, label: string, active = false, disabled = false) =>
      disabled
        ? `<span class="cursor-not-allowed rounded-base border border-border px-[var(--space-xs)] py-[var(--space-2xs)] text-step--1 text-fg-muted opacity-50">${label}</span>`
        : `<button type="button" data-page="${target}" class="rounded-base border px-[var(--space-xs)] py-[var(--space-2xs)] text-step--1 transition-colors ${active ? 'border-accent bg-accent text-accent-contrast' : 'border-border bg-canvas text-fg'}"${active ? ' aria-current="page"' : ''}>${label}</button>`;
    const pages: string[] = [button(currentPage - 1, '上一页', false, currentPage <= 1)];
    for (let i = 1; i <= totalPages; i++) pages.push(button(i, String(i), i === currentPage));
    pages.push(button(currentPage + 1, '下一页', false, currentPage >= totalPages));
    pagination.innerHTML = pages.join('');
    pagination.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((item) => {
      item.onclick = () => {
        renderPage(Number(item.dataset.page));
        grid!.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
  }

  function renderAll(groups: FeedGroup[]) {
    allGroups = groups;
    renderPage(1);
  }

  async function load() {
    const generation = ++loadGeneration;
    const cached = readCache();
    if (cached) {
      renderAll(cached);
      setStatus(`共 ${cached.length} 位友链 · 最新在前`, false);
      return;
    }
    setStatus('正在加载动态…', true);
    try {
      const response = await fetch(FEED_JSON);
      if (!response.ok) throw new Error('http ' + response.status);
      const data = await response.json();
      if (generation !== loadGeneration) return;
      const groups: FeedGroup[] = Array.isArray(data) ? data : [];
      if (!groups.length) {
        grid!.innerHTML = '<section class="card text-center text-fg-muted">暂无好友动态。</section>';
        setStatus('暂无好友动态', false);
        return;
      }
      renderAll(groups);
      writeCache(groups);
      setStatus(`共 ${groups.length} 位友链 · 最新在前`, false);
    } catch {
      if (generation !== loadGeneration) return;
      grid!.innerHTML = '<section class="card text-center text-fg-muted">动态加载失败，请稍后重试。</section>';
      setStatus('动态加载失败，请稍后重试', false);
    }
  }

  void load();
});
