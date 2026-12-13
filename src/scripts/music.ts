interface Song {
  id: string;
  neteaseId?: string;
  name: string;
  artist: string;
  pic: string;
  url: string;
  lrc?: string;
  lyric?: string;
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
  getState(): BusState;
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

function mount() {
  const page = document.querySelector<HTMLElement>('[data-music-page]');
  if (!page) return () => {};

  const bus = (window as any).anheyuMusic as MusicBus | undefined;
  if (!bus) return () => {};

  const base = String(page.dataset.musicBase || '').replace(/\/+$/, '');
  let songs: Song[] = [];
  try { songs = JSON.parse(page.dataset.songs || '[]') || []; } catch { songs = []; }

  const vinylStage = page.querySelector<HTMLElement>('[data-vinyl-stage]');
  const disc = page.querySelector<HTMLElement>('[data-vinyl-disc]');
  const label = page.querySelector<HTMLElement>('[data-vinyl-label]');
  const nowTitle = page.querySelector<HTMLElement>('[data-now-title]');
  const nowArtist = page.querySelector<HTMLElement>('[data-now-artist]');
  const nowLyric = page.querySelector<HTMLElement>('[data-now-lyric]');
  const cur = page.querySelector<HTMLElement>('[data-cur]');
  const dur = page.querySelector<HTMLElement>('[data-dur]');
  const progress = page.querySelector<HTMLInputElement>('[data-progress]');
  const toggle = page.querySelector<HTMLElement>('[data-toggle]');
  const toggleIcon = page.querySelector<HTMLElement>('[data-toggle-icon]');
  const prevBtn = page.querySelector<HTMLElement>('[data-prev]');
  const nextBtn = page.querySelector<HTMLElement>('[data-next]');
  const rows = Array.from(page.querySelectorAll<HTMLElement>('[data-song]'));

  const songCache = new Map<string, Song>();
  let seeking = false;
  let disposed = false;

  function toHttps(url: string): string {
    return String(url || '').replace(/^http:\/\//, 'https://');
  }

  function fetchSong(id: string): Promise<Song> {
    const cached = songCache.get(id);
    if (cached) return Promise.resolve(cached);
    const q = new URLSearchParams({ url: id, level: 'exhigh', type: 'json' });
    return fetch(`${base}/Song_V1?${q.toString()}`)
      .then((r) => { if (!r.ok) throw new Error('song http'); return r.json(); })
      .then((j) => {
        const d = j?.data ?? {};
        if (j?.status !== 200 || !d.url) throw new Error('no source');
        const s: Song = {
          id: String(d.id ?? id),
          neteaseId: String(d.id ?? id),
          name: String(d.name || '未知歌曲'),
          artist: String(d.ar_name || '未知艺术家'),
          pic: toHttps(d.pic || ''),
          url: toHttps(d.url || ''),
          lrc: String(d.lyric || ''),
          lyric: String(d.lyric || ''),
        };
        songCache.set(id, s);
        songCache.set(s.id, s);
        return s;
      });
  }

  function render(s: BusState) {
    if (disposed) return;
    const active = Boolean(s.song && s.song.id);
    const activeId = active ? s.song!.id : '';
    const playing = active && s.playing;

    vinylStage?.classList.toggle('is-playing', playing);

    const cover = active ? toHttps(s.song!.pic || '') : '';
    if (label) {
      if (cover) {
        if (label.style.backgroundImage !== `url("${cover}")`) label.style.backgroundImage = `url("${cover}")`;
      } else {
        label.style.backgroundImage = '';
      }
    }
    if (disc) disc.style.visibility = 'visible';

    if (nowTitle) nowTitle.textContent = active ? s.song!.name || '未命名' : '未播放';
    if (nowArtist) nowArtist.textContent = active ? s.song!.artist || '' : '点击列表播放';
    if (nowLyric) nowLyric.textContent = active ? lyricAt(s.song!.lrc || s.song!.lyric || '', s.currentTime) : '';

    if (cur) cur.textContent = formatTime(active ? s.currentTime : 0);
    if (dur) dur.textContent = formatTime(active ? s.duration : 0);
    if (progress && !seeking) {
      progress.value = String(active && s.duration ? Math.round((s.currentTime / s.duration) * 100) : 0);
    }
    if (toggleIcon) toggleIcon.setAttribute('icon', playing ? 'lucide:pause' : 'lucide:play');
    if (toggle) toggle.setAttribute('aria-label', playing ? '暂停' : '播放');

    rows.forEach((row) => {
      const isActive = Boolean(activeId) && row.dataset.id === activeId;
      row.classList.toggle('is-active', isActive);
      const state = row.querySelector<HTMLElement>('[data-row-state] iconify-icon');
      if (state) state.setAttribute('icon', isActive && playing ? 'lucide:volume-2' : 'lucide:play');
    });
  }

  function tryPlay(id: string) {
    fetchSong(id)
      .then((s) => {
        if (disposed) return;
        bus.command({ type: 'play', song: s, songId: s.id });
      })
      .catch(() => {
        if (disposed) return;
        if (nowTitle) nowTitle.textContent = '该歌曲暂无可用音源';
        if (nowArtist) nowArtist.textContent = '';
      });
  }

  function playById(id: string) {
    const st = bus.getState();
    if (st.song?.id === id && st.playing) bus.command({ type: 'pause', songId: id });
    else tryPlay(id);
  }

  function playRelative(step: number) {
    if (!songs.length) return;
    const st = bus.getState();
    const idx = songs.findIndex((x) => x.id === st.song?.id);
    const next = ((idx + step) % songs.length + songs.length) % songs.length;
    tryPlay(songs[next].id);
  }

  const handleRow = (e: Event) => {
    const row = (e.currentTarget as HTMLElement);
    const id = row.dataset.id || '';
    if (id) playById(id);
  };
  rows.forEach((row) => row.addEventListener('click', handleRow));

  const handleToggle = () => {
    const st = bus.getState();
    if (!st.song) {
      if (songs.length) tryPlay(songs[0].id);
      return;
    }
    if (st.playing) bus.command({ type: 'pause', songId: st.song.id });
    else bus.command({ type: 'play', song: st.song, songId: st.song.id });
  };
  toggle?.addEventListener('click', handleToggle);

  const handlePrev = () => playRelative(-1);
  const handleNext = () => playRelative(1);
  prevBtn?.addEventListener('click', handlePrev);
  nextBtn?.addEventListener('click', handleNext);

  const handleSeekStart = () => { seeking = true; };
  const handleSeekEnd = () => { seeking = false; };
  const handleSeek = (e: Event) => {
    seeking = true;
    const st = bus.getState();
    if (st.song) bus.command({ type: 'seek', song: st.song, songId: st.song.id, value: Number((e.target as HTMLInputElement).value) / 100 });
  };
  progress?.addEventListener('pointerdown', handleSeekStart);
  progress?.addEventListener('pointerup', handleSeekEnd);
  progress?.addEventListener('change', handleSeekEnd);
  progress?.addEventListener('input', handleSeek);

  const unsub = bus.subscribe(render);

  return () => {
    disposed = true;
    unsub();
    rows.forEach((row) => row.removeEventListener('click', handleRow));
    toggle?.removeEventListener('click', handleToggle);
    prevBtn?.removeEventListener('click', handlePrev);
    nextBtn?.removeEventListener('click', handleNext);
    progress?.removeEventListener('pointerdown', handleSeekStart);
    progress?.removeEventListener('pointerup', handleSeekEnd);
    progress?.removeEventListener('change', handleSeekEnd);
    progress?.removeEventListener('input', handleSeek);
  };
}

let dispose: (() => void) | null = null;

document.addEventListener('astro:page-load', () => {
  dispose?.();
  dispose = mount();
});

document.addEventListener('astro:before-swap', () => {
  dispose?.();
  dispose = null;
});
