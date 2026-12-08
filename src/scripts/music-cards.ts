/*
 * 统一音乐卡片：即刻（essay）与文章正文（markdown-music-player）共用同一套控件。
 * 卡片不持有 audio，只发命令给 Dock 的单一音频；状态由音乐总线广播回来。
 */

interface Song {
  id: string;
  neteaseId?: string;
  name: string;
  artist: string;
  pic: string;
  url: string;
  lyric: string;
  // 音乐总线按 lrc 读取歌词（与歌单字段一致），这里同时带上。
  lrc: string;
}

interface BusState {
  song: Song | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  mode: string;
}

interface MusicBus {
  command(cmd: {
    type: 'toggle' | 'play' | 'pause' | 'seek' | 'volume' | 'mode';
    song?: Song;
    songId?: string;
    value?: number;
    mode?: string;
  }): void;
  subscribe(fn: (state: BusState) => void): () => void;
  registerWave(canvas: HTMLCanvasElement, kind?: 'ring' | 'wave', songId?: string): () => void;
  getState(): BusState;
}

const playIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const pauseIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
const discIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></svg>';

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

function lyricAt(lrc: string, time: number): string {
  if (!lrc) return '';
  const lines = lrc.split('\n').map((line) => {
    const m = line.match(/^\[(\d{1,2}):(\d{2}(?:\.\d+)?)\](.*)$/);
    return m ? { t: Number(m[1]) * 60 + Number(m[2]), text: m[3].trim() } : null;
  }).filter((x): x is { t: number; text: string } => Boolean(x) && Boolean(x!.text));
  if (!lines.length) return '';
  let active = lines[0];
  for (const line of lines) { if (line.t <= time) active = line; else break; }
  return active.text;
}

/** 即刻卡片尚未取数时的占位骨架 */
export function musicCardPlaceholder(id: string): string {
  return `<div class="essay-music-player mt-[var(--space-s)] rounded-base border border-border bg-hover/40 p-[var(--space-xs)] text-step--1" data-essay-music="${esc(id)}">
    <span data-music-loading class="inline-flex items-center gap-[var(--space-xs)] text-fg-muted">加载音乐中…</span>
  </div>`;
}

export interface MusicCardsHandle {
  fillAll(): void;
  destroy(): void;
}

/**
 * 在 root 内挂载统一音乐卡片：
 * - 把文章正文的 .markdown-music-player 转成同一套 .essay-music-player 控件（移除自带 audio）；
 * - 填充 [data-essay-music] 的取数、控件、波形、状态订阅。
 */
export function mountMusicCards(options: { root: HTMLElement; musicBase: string }): MusicCardsHandle {
  const { root } = options;
  const base = String(options.musicBase || 'https://api.dao.js.cn').replace(/\/+$/, '');
  const bus = (window as any).anheyuMusic as MusicBus | undefined;
  if (!bus) return { fillAll() {}, destroy() {} };

  const songCache = new Map<string, Song>();
  const waveUnsubs: Array<() => void> = [];
  let stateUnsub: (() => void) | undefined;

  function fetchSong(id: string): Promise<Song> {
    const cached = songCache.get(id);
    if (cached) return Promise.resolve(cached);
    const q = new URLSearchParams({ url: id, level: 'exhigh', type: 'json' });
    return fetch(`${base}/Song_V1?${q.toString()}`)
      .then((r) => { if (!r.ok) throw new Error('song http'); return r.json(); })
      .then((j) => {
        const d = j?.data ?? {};
        if (j?.status !== 200 || !d.url) throw new Error('no source');
        const lrc = String(d.lyric || '');
        const s: Song = {
          id: String(d.id ?? id),
          neteaseId: String(d.id ?? id),
          name: String(d.name || '未知歌曲'),
          artist: String(d.ar_name || '未知艺术家'),
          // 音源常返回 http://m10.music.126.net/…，HTTPS 页面会被 Mixed Content 拦截，统一升级。
          pic: String(d.pic || '').replace(/^http:\/\//, 'https://'),
          url: String(d.url || '').replace(/^http:\/\//, 'https://'),
          lyric: lrc,
          lrc,
        };
        songCache.set(id, s);
        songCache.set(s.id, s);
        return s;
      });
  }

  // 文章正文由后端渲染为 .markdown-music-player，内含独立 <audio>；统一换成共用卡片。
  function normalizeArticlePlayers() {
    root.querySelectorAll<HTMLElement>('.markdown-music-player').forEach((node) => {
      if (node.dataset.musicConverted === '1') return;
      const id = node.dataset.musicId || '';
      if (!id) return;
      node.dataset.musicConverted = '1';
      const holder = document.createElement('div');
      holder.innerHTML = musicCardPlaceholder(id);
      const card = holder.firstElementChild as HTMLElement;
      node.replaceWith(card);
    });
  }

  function fillMusicBlock(el: HTMLElement) {
    const id = el.dataset.essayMusic || '';
    if (!id || el.dataset.musicFilled === '1') return;
    el.dataset.musicFilled = '1';
    fetchSong(id).then((s) => {
      if (!el.isConnected) return;
      el.innerHTML = `<div class="flex items-center gap-[var(--space-xs)]">
        ${s.pic ? `<img src="${esc(s.pic)}" alt="" loading="lazy" class="h-10 w-10 shrink-0 rounded-base object-cover" />` : `<span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-contrast">${discIcon}</span>`}
        <span class="min-w-0 flex-1">
          <span class="block truncate font-medium">${esc(s.name)} <span class="text-fg-muted">- ${esc(s.artist)}</span></span>
          <span class="essay-music-lyric block truncate text-step--1 text-fg-muted" data-essay-lyric></span>
        </span>
        <button type="button" data-essay-music-toggle class="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border text-fg-muted transition-colors hover:bg-hover hover:text-fg" aria-label="播放/暂停">${playIcon}</button>
      </div>
      <canvas class="essay-wave" data-essay-wave aria-hidden="true"></canvas>
      <div class="mt-[var(--space-2xs)] flex items-center gap-[var(--space-xs)] text-step--1 text-fg-muted">
        <span data-essay-cur class="shrink-0 tabular-nums">0:00</span>
        <input type="range" min="0" max="100" value="0" data-essay-progress class="music-range min-w-0 flex-1" aria-label="播放进度" />
        <span data-essay-dur class="shrink-0 tabular-nums">0:00</span>
        <input type="range" min="0" max="100" value="70" data-essay-volume class="music-range w-12" aria-label="音量" />
      </div>`;
      const toggle = el.querySelector<HTMLButtonElement>('[data-essay-music-toggle]')!;
      const progress = el.querySelector<HTMLInputElement>('[data-essay-progress]')!;
      const volume = el.querySelector<HTMLInputElement>('[data-essay-volume]')!;
      const canvas = el.querySelector<HTMLCanvasElement>('[data-essay-wave]')!;
      // 波形绑定 songId：只有当前正在播放这首时才绘制，避免未播放卡片出现假音浪。
      waveUnsubs.push(bus.registerWave(canvas, 'wave', id));
      toggle.addEventListener('click', () => {
        // 一次点击即播放这首；只有这首正在播放时才暂停。
        const st = bus.getState();
        if (st.song?.id === id && st.playing) bus.command({ type: 'pause', songId: id });
        else bus.command({ type: 'play', song: s, songId: id });
      });
      progress.addEventListener('pointerdown', () => { el.dataset.seeking = '1'; });
      progress.addEventListener('pointerup', () => { delete el.dataset.seeking; });
      progress.addEventListener('change', () => { delete el.dataset.seeking; });
      progress.addEventListener('input', (e) => {
        el.dataset.seeking = '1';
        bus.command({ type: 'seek', song: s, songId: id, value: Number((e.target as HTMLInputElement).value) / 100 });
      });
      volume.addEventListener('input', (e) => bus.command({ type: 'volume', value: Number((e.target as HTMLInputElement).value) / 100 }));
      renderMusicState(bus.getState());
    }).catch(() => {
      if (!el.isConnected) return;
      el.textContent = '该歌曲暂无可用音源';
    });
  }

  function renderMusicState(s: BusState) {
    root.querySelectorAll<HTMLElement>('[data-essay-music]').forEach((el) => {
      const id = el.dataset.essayMusic || '';
      const active = Boolean(s.song && s.song.id === id);
      el.dataset.active = String(active);
      const toggle = el.querySelector<HTMLElement>('[data-essay-music-toggle]');
      if (toggle) toggle.innerHTML = active && s.playing ? pauseIcon : playIcon;
      const cur = el.querySelector<HTMLElement>('[data-essay-cur]');
      if (cur) cur.textContent = formatTime(active ? s.currentTime : 0);
      const dur = el.querySelector<HTMLElement>('[data-essay-dur]');
      if (dur) dur.textContent = formatTime(active ? s.duration : 0);
      const progress = el.querySelector<HTMLInputElement>('[data-essay-progress]');
      if (progress && el.dataset.seeking !== '1') {
        progress.value = String(active && s.duration ? Math.round((s.currentTime / s.duration) * 100) : 0);
      }
      const volume = el.querySelector<HTMLInputElement>('[data-essay-volume]');
      if (volume) volume.value = String(Math.round(s.volume * 100));
      const lyric = el.querySelector<HTMLElement>('[data-essay-lyric]');
      // 总线里的曲目字段是 lrc（歌单结构），不是本地 Song 的 lyric。
      if (lyric) lyric.textContent = active && s.song ? lyricAt(s.song.lrc || s.song.lyric || '', s.currentTime) : '';
    });
  }

  function fillAll() {
    normalizeArticlePlayers();
    root.querySelectorAll<HTMLElement>('[data-essay-music]').forEach(fillMusicBlock);
    renderMusicState(bus!.getState());
  }

  stateUnsub = bus.subscribe(renderMusicState);
  fillAll();

  return {
    fillAll,
    destroy() {
      stateUnsub?.();
      stateUnsub = undefined;
      waveUnsubs.forEach((fn) => fn());
      waveUnsubs.length = 0;
    },
  };
}
