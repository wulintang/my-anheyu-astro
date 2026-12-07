export {};

/* 「宝藏博主」：后端真实行为是取一条随机友链并新窗口打开，
   见 anheyu-app Header/index.tsx 的 navigateToRandomLink。不是「开往」外链。 */
async function openRandomFriendLink() {
  try {
    const response = await fetch('/api/public/links/random?num=1');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    const links = json?.data;
    if (Array.isArray(links) && links.length > 0 && links[0]?.url) {
      window.open(links[0].url, '_blank', 'noopener,noreferrer');
    }
  } catch (error) {
    console.error('获取随机友链失败:', error);
  }
}

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;

  if (target.closest('[data-history-back]')) {
    const button = target.closest<HTMLElement>('[data-history-back]');
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = button?.dataset.fallback || '/';
    }
  }

  if (target.closest('[data-back-top]')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // 「宝藏博主」：后端是随机友链，不是开往外链。
  const travelLink = target.closest<HTMLAnchorElement>('[data-travelling="1"]');
  if (travelLink) {
    event.preventDefault();
    void openRandomFriendLink();
  }

  if (target.closest('[data-comments-jump]')) {
    const jumpBtn = target.closest<HTMLElement>('[data-comments-jump]')!;
    const comments = document.getElementById('post-comment') || document.getElementById('comments');
    if (comments) {
      // 当前页有评论区 → 跳过去，文案为「评论」
      jumpBtn.setAttribute('aria-label', '评论');
      jumpBtn.setAttribute('title', '评论');
      comments.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start'
      });
    } else {
      // 无评论区 → 跳关于页的评论区域
      jumpBtn.setAttribute('aria-label', '留言');
      jumpBtn.setAttribute('title', '留言');
      window.location.href = '/about#post-comment';
    }
  }

  if (target.closest('[data-layout-width-reset]')) {
    const input = document.querySelector<HTMLInputElement>('[data-layout-width]');
    if (!input) return;
    applyContentWidth(Number(input.dataset.defaultWidth));
    try {
      localStorage.removeItem('content-width');
    } catch {
      // 本地存储不可用时仍保留当前会话内的宽度调整。
    }
  }
});

const contentWidthInput = document.querySelector<HTMLInputElement>('[data-layout-width]');
const contentWidthOutput = document.querySelector<HTMLOutputElement>('[data-layout-width-output]');
const contentWidthReset = document.querySelector<HTMLButtonElement>('[data-layout-width-reset]');

function applyContentWidth(value: number) {
  if (!contentWidthInput || !Number.isFinite(value)) return;
  const minimum = Number(contentWidthInput.min);
  const maximum = Number(contentWidthInput.max);
  const clamped = Math.min(maximum, Math.max(minimum, value));
  const width = `${clamped}rem`;
  const defaultWidth = Number(contentWidthInput.dataset.defaultWidth);

  contentWidthInput.value = String(clamped);
  if (contentWidthOutput) contentWidthOutput.value = width;
  document.documentElement.style.setProperty('--layout-content-width', width);
  if (contentWidthReset) contentWidthReset.disabled = clamped === defaultWidth;
}

if (contentWidthInput) {
  const storedWidth = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--layout-content-width')
  );
  applyContentWidth(storedWidth);
  contentWidthInput.addEventListener('input', () =>
    applyContentWidth(Number(contentWidthInput.value))
  );
  contentWidthInput.addEventListener('change', () => {
    const value = Number(contentWidthInput.value);
    const defaultWidth = Number(contentWidthInput.dataset.defaultWidth);
    try {
      if (value === defaultWidth) localStorage.removeItem('content-width');
      else localStorage.setItem('content-width', `${value}rem`);
    } catch {
      // 本地存储不可用时仍保留当前会话内的宽度调整。
    }
  });
}

/*
 * Dock placement and side-collapse. Keep SIDE_DOCK_QUERY in sync with the
 * media query in src/styles/chrome.css.
 */
const dock = document.querySelector<HTMLElement>('[data-dock]');

if (dock) {
  const sideQuery = window.matchMedia(
    '(min-aspect-ratio: 4/3) and (min-width: 75rem), (horizontal-viewport-segments: 2)'
  );
  let collapsed = false;
  let lastY = window.scrollY;

  const panelOpen = () =>
    Boolean(
      document.querySelector(
        '[data-menu-panel]:not(.hidden), [data-toc-panel]:not(.hidden), [data-display-panel]:not(.hidden)'
      )
    );

  const setCollapsed = (value: boolean) => {
    const next = sideQuery.matches ? value : false;
    if (next === collapsed) return;
    collapsed = next;
    dock.dataset.collapsed = String(next);
  };

  const syncPlacement = () => {
    const placement = sideQuery.matches ? 'side' : 'bottom';
    dock.dataset.placement = placement;
    dock.setAttribute('aria-orientation', placement === 'side' ? 'vertical' : 'horizontal');
    setCollapsed(false);
    // The TOC panel's pin only applies beside the article; it listens for this.
    document.dispatchEvent(new CustomEvent('dock:placement'));
  };

  const onDockScroll = () => {
    const y = window.scrollY;
    if (!sideQuery.matches) {
      lastY = y;
      return;
    }
    const delta = y - lastY;
    if (Math.abs(delta) < 8) return;
    if (delta < 0) {
      setCollapsed(false);
    } else if (
      y > 320 &&
      !panelOpen() &&
      !dock.matches(':hover') &&
      !dock.contains(document.activeElement)
    ) {
      setCollapsed(true);
    }
    lastY = y;
  };

  syncPlacement();
  sideQuery.addEventListener('change', syncPlacement);
  window.addEventListener('scroll', onDockScroll, { passive: true });
  dock.addEventListener('pointerenter', () => setCollapsed(false));
  dock.addEventListener('focusin', () => setCollapsed(false));
}

/* ============================================================
   Dock 功能扩展：显示设置开关 / 音乐播放器 / 快捷键 / 评论弹幕
   开关状态与后端 ui-store 一致，localStorage key 相同（anheyu-ui-store）。
   ============================================================ */
(function () {
  const UI_KEY = 'anheyu-ui-store';
  type FeatureState = { isShortcutsEnabled: boolean; isCommentBarrageVisible: boolean; isMusicPlayerVisible: boolean; sidebarCollapsed: boolean };
  const defaults: FeatureState = { isShortcutsEnabled: true, isCommentBarrageVisible: true, isMusicPlayerVisible: true, sidebarCollapsed: false };
  let state: FeatureState = { ...defaults };
  try {
    const raw = localStorage.getItem(UI_KEY);
    if (raw) state = { ...defaults, ...JSON.parse(raw) };
  } catch {}
  function persist() { try { localStorage.setItem(UI_KEY, JSON.stringify(state)); } catch {} }

  // 显示设置开关 ↔ 状态
  document.querySelectorAll<HTMLInputElement>('[data-feature]').forEach((input) => {
    const key = input.dataset.feature;
    input.addEventListener('change', () => {
      if (key === 'barrage') { state.isCommentBarrageVisible = input.checked; document.dispatchEvent(new CustomEvent('dock:barrage', { detail: input.checked })); }
      if (key === 'shortcuts') state.isShortcutsEnabled = input.checked;
      if (key === 'sidebar') { state.sidebarCollapsed = !input.checked; document.dispatchEvent(new CustomEvent('dock:sidebar', { detail: !input.checked })); }
      if (key === 'music') {
        state.isMusicPlayerVisible = input.checked;
        document.querySelectorAll<HTMLElement>('[data-music-btn]').forEach((b) => { b.hidden = !input.checked; });
        if (!input.checked) document.querySelectorAll<HTMLElement>('[data-player-panel]').forEach((p) => p.classList.add('hidden'));
      }
      persist();
    });
  });
  // 初始应用音乐开关
  document.querySelectorAll<HTMLElement>('[data-music-btn]').forEach((b) => { b.hidden = !state.isMusicPlayerVisible; });

  /* ---------- 音乐播放器：歌单缓存 + 音源解析 + 封面旋转 + 音浪 ---------- */
  const audio = document.querySelector<HTMLAudioElement>('[data-music-audio]');
  const songList = document.querySelector<HTMLElement>('[data-song-list]');
  const songTitle = document.querySelector<HTMLElement>('[data-song-title]');
  const songArtist = document.querySelector<HTMLElement>('[data-song-artist]');
  const playBars = document.querySelectorAll<HTMLElement>('[data-play-bars], [data-disc-bars]');
  const discCovers = document.querySelectorAll<HTMLElement>('[data-disc-cover], [data-player-cover]');
  const toggleIcon = document.querySelector<HTMLElement>('[data-song-toggle]');
  const PLAYLIST_CACHE_KEY = 'anheyu-capsule-playlist-cache';
  const CACHE_DURATION = 7 * 24 * 60 * 60 * 1000;
  interface Song { id?: string; neteaseId?: string; name: string; artist: string; url: string; pic: string; lrc: string; }
  let songs: Song[] = [];
  let songIndex = -1;
  let playing = false;
  const audioUrlCache = new Map<string, string>();

  function setCover(el: HTMLElement, url: string) {
    if (url) el.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`;
  }
  function renderPlaying() {
    playBars.forEach((b) => b.classList.toggle('playing', playing));
    discCovers.forEach((c) => c.classList.toggle('playing', playing));
    if (toggleIcon) toggleIcon.innerHTML = playing
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  }
  function renderList() {
    if (!songList) return;
    songList.innerHTML = songs.map((s, i) =>
      `<li><button type="button" data-song-index="${i}"><span class="num">${i + 1}</span><span class="min-w-0 flex-1 truncate">${String(s.name || '未命名').replace(/</g, '&lt;')}</span></button></li>`
    ).join('');
    songList.querySelectorAll<HTMLElement>('[data-song-index]').forEach((b) => {
      b.addEventListener('click', () => void applySong(Number(b.dataset.songIndex), true));
    });
    markCurrent();
  }
  function markCurrent() {
    songList?.querySelectorAll<HTMLElement>('[data-song-index]').forEach((b, i) => b.classList.toggle('current', i === songIndex));
  }
  // 调后端音源接口换真实 audioUrl（歌单里的 url 常常为空，不能直接播）
  async function resolveAudioUrl(s: Song): Promise<string> {
    if (s.url && /^https?:\/\//i.test(s.url)) return s.url;
    const key = s.neteaseId || s.id || '';
    if (!key) return '';
    if (audioUrlCache.has(key)) return audioUrlCache.get(key)!;
    try {
      const r = await fetch('/api/public/music/song-resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ neteaseId: key }),
      });
      const j = await r.json();
      const url: string = j?.data?.audioUrl || '';
      if (url) audioUrlCache.set(key, url);
      return url;
    } catch { return ''; }
  }
  async function applySong(i: number, autoplay: boolean) {
    if (!songs.length) return;
    songIndex = (i + songs.length) % songs.length;
    const s = songs[songIndex];
    if (!s) return;
    if (songTitle) songTitle.textContent = s.name || '未命名';
    if (songArtist) songArtist.textContent = s.artist || '';
    discCovers.forEach((c) => setCover(c, s.pic || ''));
    markCurrent();
    const url = await resolveAudioUrl(s);
    if (audio && url && audio.getAttribute('src') !== url) audio.src = url;
    playing = autoplay && Boolean(url);
    renderPlaying();
    if (audio && url) {
      if (playing) { try { await audio.play(); } catch {} }
      else audio.pause();
    } else if (!url) {
      playing = false;
      renderPlaying();
    }
  }
  function togglePlay() {
    if (!songs.length) return;
    if (songIndex < 0) { void applySong(Math.floor(Math.random() * songs.length), true); return; }
    playing = !playing;
    renderPlaying();
    if (audio) { if (playing) { try { void audio.play(); } catch {} } else audio.pause(); }
  }
  function readCachedPlaylist(): Song[] | null {
    try {
      const raw = localStorage.getItem(PLAYLIST_CACHE_KEY);
      if (!raw) return null;
      const c = JSON.parse(raw);
      if (Date.now() - c.timestamp > CACHE_DURATION || !Array.isArray(c.data) || c.data.length === 0) return null;
      return c.data;
    } catch { return null; }
  }
  function writeCachedPlaylist(list: Song[]) {
    try { localStorage.setItem(PLAYLIST_CACHE_KEY, JSON.stringify({ data: list, timestamp: Date.now() })); } catch {}
  }
  async function loadPlaylist() {
    const cached = readCachedPlaylist();
    if (cached) { songs = cached; renderList(); return; }
    try {
      const r = await fetch('/api/public/music/playlist');
      const j = await r.json();
      const list: Song[] = j?.data?.songs || j?.data?.list || [];
      if (!list.length) return;
      songs = list.map((s) => ({
        id: s.id || s.neteaseId || '', neteaseId: s.neteaseId || s.id || '',
        name: s.name || '未知歌曲', artist: s.artist || '未知歌手',
        url: s.url || '', pic: s.pic || '', lrc: s.lrc || '',
      }));
      writeCachedPlaylist(songs);
      renderList();
    } catch {}
  }
  void loadPlaylist();
  document.querySelector('[data-song-toggle]')?.addEventListener('click', togglePlay);
  document.querySelector('[data-song-next]')?.addEventListener('click', () => { if (songs.length) void applySong(songIndex + 1, playing); });
  document.querySelector('[data-song-prev]')?.addEventListener('click', () => { if (songs.length) void applySong(songIndex - 1, playing); });
  audio?.addEventListener('ended', () => { if (songs.length) void applySong(songIndex + 1, true); });
  // 顶级封面按钮点击 → 弹出播放列表；是否播放由用户点播放键决定，不自动播放
  document.querySelectorAll<HTMLElement>('[data-music-btn]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const dock = btn.closest<HTMLElement>('[data-dock]');
      const panel = dock?.querySelector<HTMLElement>('[data-player-panel]');
      if (!panel) return;
      dock?.querySelectorAll<HTMLElement>('[data-menu-panel], [data-display-panel], [data-toc-panel]').forEach((p) => p.classList.add('hidden'));
      const willOpen = panel.classList.contains('hidden');
      panel.classList.toggle('hidden', !willOpen);
      btn.setAttribute('aria-expanded', String(willOpen));
    });
  });

  /* ---------- 快捷键：按住 Shift 显示面板，松开关闭，Shift+K 切换总开关 ---------- */
  const kbdGuide = document.querySelector<HTMLElement>('[data-shortcut-guide]');
  let shiftDown = false;
  function setKbd(show: boolean) { kbdGuide?.classList.toggle('show', show); }
  function isInput(el: EventTarget | null): boolean {
    const node = el as HTMLElement | null;
    if (!node || !node.tagName) return false;
    return /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName) || node.isContentEditable || !!node.closest('input,textarea,select,[contenteditable=true]');
  }
  const SHORTCUT_KEYS = ['K', 'A', 'D', 'S', 'R', 'H', 'L', 'P', 'I'];
  window.addEventListener('keydown', (e) => {
    if (isInput(e.target)) return;
    if (e.key === 'Shift') {
      shiftDown = true;
      if (state.isShortcutsEnabled && !window.matchMedia('(max-width: 768px)').matches) setKbd(true);
      return;
    }
    if (!shiftDown || !e.key) return;
    const k = e.key.toUpperCase();
    if (k === 'K') {
      e.preventDefault();
      state.isShortcutsEnabled = !state.isShortcutsEnabled;
      persist();
      document.querySelectorAll<HTMLInputElement>('[data-feature="shortcuts"]').forEach((i) => { i.checked = state.isShortcutsEnabled; });
      setKbd(false); shiftDown = false;
      return;
    }
    if (!state.isShortcutsEnabled || !SHORTCUT_KEYS.includes(k)) return;
    e.preventDefault();
    setKbd(false);
    if (k === 'A') window.dispatchEvent(new CustomEvent('toggle-console'));
    if (k === 'D') {
      const dark = document.documentElement.classList.toggle('dark');
      try { localStorage.setItem('color-mode', dark ? 'dark' : 'light'); } catch {}
    }
    if (k === 'S') window.dispatchEvent(new CustomEvent('frontend-open-search'));
    if (k === 'R') window.location.href = '/random-post';
    if (k === 'H') window.location.href = '/';
    if (k === 'L') window.location.href = '/link';
    if (k === 'P') window.location.href = '/about';
    if (k === 'I') {
      // 原版/本站右键菜单切换：后端由 useCustomContextMenu 控制，前端用 data 属性标记
      const useCustom = document.documentElement.getAttribute('data-custom-context') !== '0';
      document.documentElement.setAttribute('data-custom-context', useCustom ? '0' : '1');
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') { shiftDown = false; window.setTimeout(() => { if (!shiftDown) setKbd(false); }, 300); }
  });
  window.addEventListener('blur', () => { shiftDown = false; setKbd(false); });
  document.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement)?.closest('[data-shortcut-guide]')) { shiftDown = false; setKbd(false); }
  });

  /* ---------- 评论弹幕：异步拉当前页评论，右下角单条气泡，5 秒换条，滚到评论区滑出 ---------- */
  const barrage = document.querySelector<HTMLElement>('[data-barrage]');
  const commentAnchor = document.getElementById('post-comment') || document.getElementById('comments');
  if (barrage && commentAnchor) {
    barrage.hidden = false;
    let comments: any[] = [];
    let ci = 0;
    const targetPath = commentAnchor.getAttribute('data-target-path') || location.pathname.replace(/\/$/, '');
    fetch(`/api/public/comments?target_path=${encodeURIComponent(targetPath)}&page=1&pageSize=20`)
      .then((r) => r.json())
      .then((j) => { comments = j?.data?.list || []; })
      .catch(() => {});
    function fly() {
      if (!state.isCommentBarrageVisible || !comments.length) return;
      const c = comments[ci++ % comments.length];
      const nick = c.is_anonymous ? '匿名' : (c.nickname || '匿名');
      barrage!.innerHTML =
        '<div class="barrage-item">' +
        '<button type="button" class="barrage-close" aria-label="关闭热评"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
        '<div class="barrage-user"><span class="barrage-avatar"></span><span class="barrage-nick">' + String(nick).replace(/</g, '&lt;') + '</span>' + (c.is_admin ? '<span class="barrage-master">博主</span>' : '') + '</div>' +
        '<div class="barrage-body">' + String(c.content || '').replace(/<[^>]+>/g, '').slice(0, 80).replace(/</g, '&lt;') + '</div>' +
        '<div class="barrage-op"><button type="button" data-barrage-jump>查看评论 →</button></div>' +
        '</div>';
      barrage!.querySelector('.barrage-close')?.addEventListener('click', () => {
        state.isCommentBarrageVisible = false; persist(); barrage!.hidden = true;
        document.querySelectorAll<HTMLInputElement>('[data-feature="barrage"]').forEach((i) => { i.checked = false; });
      });
      barrage!.querySelector('[data-barrage-jump]')?.addEventListener('click', () => {
        commentAnchor!.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    window.setTimeout(fly, 1500);
    window.setInterval(() => { if (state.isCommentBarrageVisible && comments.length) fly(); }, 5000);
    window.addEventListener('scroll', () => {
      const rect = commentAnchor!.getBoundingClientRect();
      barrage!.setAttribute('data-hidden', rect.top < window.innerHeight && rect.bottom > 0 ? 'true' : 'false');
    }, { passive: true });
    document.addEventListener('dock:barrage', (e: any) => { barrage!.hidden = !e.detail; });
  }
})();
