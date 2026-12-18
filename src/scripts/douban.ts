import { navigate } from 'astro:transitions/client';

const API_URL = 'https://cdn.wulintang.net/douban';
const MIN_CARD_W = 150;
const GRID_GAP = 14;
const SKELETON_MS = 800;
const SUB_SK_MS = 400;

const TYPES = ['movie', 'tv', 'music', 'book'];
const TYPE_LABELS: Record<string, string> = { movie: '电影', tv: '电视剧', music: '音乐', book: '书籍' };
const STATUSES = ['wishlist', 'complete'];

let ALL: any = null;
const state = { type: 'movie', status: 'wishlist', page: 1 };
let alive = true;

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function absUrl(u: string): string {
  if (!u) return '';
  try {
    return new URL(u, API_URL).href;
  } catch {
    return u;
  }
}

function statusLabel(type: string, status: string): string {
  if (status === 'wishlist') return type === 'music' ? '想听' : type === 'book' ? '想读' : '想看';
  if (status === 'complete') return type === 'music' ? '听过' : type === 'book' ? '读过' : '看过';
  return status;
}

function currentList(): any[] {
  const t = ALL && ALL[state.type];
  return (t && t[state.status]) || [];
}

function cardHtml(it: any): string {
  const cover = absUrl(it.cover_image_url || '');
  const year = it._year || '';
  const rating = typeof it.rating === 'number' && it.rating > 0 ? it.rating.toFixed(1) : '';
  return `<div class="db-card" role="link" tabindex="0" data-url="${esc(it.url || '#')}">`
    + `<div class="db-cover-wrap"><img class="db-cover" src="${esc(cover)}" loading="lazy" alt="${esc(it.title || '')}" onerror="this.remove()"></div>`
    + `<div class="db-meta"><div class="db-title">${esc(it.title || '')}</div>`
    + `<div class="db-sub"><span>${esc(String(year))}</span>`
    + (rating ? `<span class="db-rating">★ ${esc(rating)}</span>` : '')
    + '</div></div></div>';
}

function buildCats(): string {
  let h = '<div class="db-cats">';
  TYPES.forEach((t) => {
    h += `<div class="db-cat${t === state.type ? ' active' : ''}" data-type="${t}">${TYPE_LABELS[t]}</div>`;
  });
  return `${h}</div>`;
}

function buildStatuses(): string {
  let h = '<div class="db-status">';
  STATUSES.forEach((s) => {
    h += `<div class="db-status-item${s === state.status ? ' active' : ''}" data-status="${s}">${statusLabel(state.type, s)}</div>`;
  });
  return `${h}</div>`;
}

function pagerHtml(totalPages: number): string {
  if (totalPages <= 1) return '';
  const p = state.page;
  let h = `<div class="db-pager"><span class="db-pg-btn${p <= 1 ? ' disabled' : ''}" data-page="${p - 1}">上一页</span>`;
  for (let i = 1; i <= totalPages; i++) {
    h += `<span class="db-pg-btn${i === p ? ' current' : ''}" data-page="${i}">${i}</span>`;
  }
  return `${h}<span class="db-pg-btn${p >= totalPages ? ' disabled' : ''}" data-page="${p + 1}">下一页</span></div>`;
}

function calcPageSize(wrapper: HTMLElement): number {
  const w = wrapper.clientWidth || 800;
  const cols = Math.max(2, Math.floor((w + GRID_GAP) / (MIN_CARD_W + GRID_GAP)));
  return cols * 2;
}

function buildRealInner(wrapper: HTMLElement): string {
  if (!ALL) return '<div class="db-loading">加载中…</div>';
  let h = buildCats() + buildStatuses();
  const list = currentList();
  const pageSize = calcPageSize(wrapper);
  const total = Math.max(1, Math.ceil(list.length / pageSize));
  if (state.page > total) state.page = total;
  const start = (state.page - 1) * pageSize;
  const slice = list.slice(start, start + pageSize);
  if (!slice.length) {
    h += `<div class="db-empty">「${TYPE_LABELS[state.type]}·${statusLabel(state.type, state.status)}」暂无数据</div>`;
  } else {
    h += `<div data-douban-grid>${slice.map(cardHtml).join('')}</div>`;
    h += pagerHtml(total);
  }
  return h;
}

function skCard(): string {
  return '<div class="db-sk-card"><span class="db-sk db-sk-cover"></span><span class="db-sk db-sk-title"></span><span class="db-sk db-sk-line"></span></div>';
}

function skeletonBody(): string {
  let cards = '';
  for (let i = 0; i < 8; i++) cards += skCard();
  const cats = '<div class="db-sk-cats"><span class="db-sk db-sk-tab"></span><span class="db-sk db-sk-tab"></span><span class="db-sk db-sk-tab"></span><span class="db-sk db-sk-tab"></span></div>';
  const statuses = '<div class="db-sk-status"><span class="db-sk db-sk-stab"></span><span class="db-sk db-sk-stab"></span></div>';
  return `${cats}${statuses}<div class="db-sk-grid">${cards}</div>`;
}

function switchView(wrapper: HTMLElement): void {
  const real = wrapper.querySelector<HTMLElement>('[data-douban-real]');
  if (!real) return;
  real.innerHTML = skeletonBody();
  setTimeout(() => {
    if (alive) real.innerHTML = buildRealInner(wrapper);
  }, SUB_SK_MS);
}

function openCard(card: HTMLElement): void {
  const u = card.getAttribute('data-url');
  if (!u || u === '#') return;
  const warning = document.documentElement.dataset.enableExternalWarning === '1';
  const isExternal = /^https?:\/\//.test(u) && new URL(u).host !== location.host;
  if (isExternal && warning) {
    void navigate(`/external-link-warning?url=${encodeURIComponent(u)}`, { history: 'auto' });
  } else {
    window.open(u, '_blank', 'noopener,noreferrer');
  }
}

function bindEvents(wrapper: HTMLElement): void {
  wrapper.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (!t || !t.closest) return;
    const card = t.closest<HTMLElement>('.db-card');
    if (card) {
      openCard(card);
      return;
    }
    const cat = t.closest<HTMLElement>('.db-cat');
    if (cat) {
      state.type = cat.getAttribute('data-type') || 'movie';
      state.status = 'wishlist';
      state.page = 1;
      switchView(wrapper);
      return;
    }
    const st = t.closest<HTMLElement>('.db-status-item');
    if (st) {
      state.status = st.getAttribute('data-status') || 'wishlist';
      state.page = 1;
      switchView(wrapper);
      return;
    }
    const pg = t.closest<HTMLElement>('.db-pg-btn');
    if (pg && !pg.classList.contains('disabled')) {
      const p = parseInt(pg.getAttribute('data-page') || '', 10);
      if (!isNaN(p)) {
        state.page = p;
        switchView(wrapper);
      }
    }
  });
  wrapper.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target as HTMLElement;
    const card = target.closest ? target.closest<HTMLElement>('.db-card') : null;
    if (card) {
      e.preventDefault();
      openCard(card);
    }
  });
}

function render(wrapper: HTMLElement): void {
  const start = Date.now();
  fetch(API_URL, { cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      if (!alive) return;
      ALL = d;
      const real = wrapper.querySelector<HTMLElement>('[data-douban-real]');
      if (real) real.innerHTML = buildRealInner(wrapper);
      const wait = Math.max(0, SKELETON_MS - (Date.now() - start));
      setTimeout(() => {
        if (alive) wrapper.classList.add('loaded');
      }, wait);
    })
    .catch(() => {
      if (!alive) return;
      const real = wrapper.querySelector<HTMLElement>('[data-douban-real]');
      if (real) real.innerHTML = '<div class="db-error">豆瓣数据加载失败，请稍后刷新页面</div>';
      wrapper.classList.add('loaded');
    });
}

let lastCols = 0;
function onResize(): void {
  const wrapper = document.querySelector<HTMLElement>('[data-douban-mount]');
  if (!wrapper || !ALL) return;
  const cols = Math.max(2, Math.floor((wrapper.clientWidth + GRID_GAP) / (MIN_CARD_W + GRID_GAP)));
  if (cols !== lastCols) {
    lastCols = cols;
    const real = wrapper.querySelector<HTMLElement>('[data-douban-real]');
    if (real) real.innerHTML = buildRealInner(wrapper);
  }
}

function mount(): void {
  const wrapper = document.querySelector<HTMLElement>('[data-douban-mount]');
  if (!wrapper || wrapper.dataset.ready === '1') return;
  wrapper.dataset.ready = '1';
  alive = true;
  wrapper.innerHTML = `<div data-douban-skeleton>${skeletonBody()}</div><div data-douban-real></div>`;
  bindEvents(wrapper);
  lastCols = Math.max(2, Math.floor((wrapper.clientWidth + GRID_GAP) / (MIN_CARD_W + GRID_GAP)));
  render(wrapper);
  window.addEventListener('resize', onResize);
}

function destroy(): void {
  alive = false;
  window.removeEventListener('resize', onResize);
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', destroy);
