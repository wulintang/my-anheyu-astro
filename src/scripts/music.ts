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
  subscribe(fn: (state: BusState) => void): () => void;
  registerWave(canvas: HTMLCanvasElement, kind?: 'ring' | 'wave', songId?: string): () => void;
  getState(): BusState;
}

interface Palette {
  solid: string;
  glowStrong: string;
  glowSoft: string;
  tintPrimary: string;
  tintSecondary: string;
  border: string;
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

function toRgb(color: string): { r: number; g: number; b: number } {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!match) return { r: 102, g: 126, b: 234 };
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) };
}

function buildPalette(color: string): Palette {
  const { r, g, b } = toRgb(color);
  return {
    solid: `rgb(${r}, ${g}, ${b})`,
    glowStrong: `rgba(${r}, ${g}, ${b}, 0.72)`,
    glowSoft: `rgba(${r}, ${g}, ${b}, 0.48)`,
    tintPrimary: `rgba(${r}, ${g}, ${b}, 0.44)`,
    tintSecondary: `rgba(${r}, ${g}, ${b}, 0.28)`,
    border: `rgba(${r}, ${g}, ${b}, 0.7)`,
  };
}

function extractColor(imageUrl: string): Promise<string> {
  const fallback = 'rgb(102, 126, 234)';
  if (!imageUrl) return Promise.resolve(fallback);
  return fetch(imageUrl)
    .then((r) => { if (!r.ok) throw new Error('img http'); return r.blob(); })
    .then((blob) => new Promise<string>((resolve) => {
      const objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      let settled = false;
      const done = (color: string) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(objectUrl);
        resolve(color);
      };
      const timer = window.setTimeout(() => done(fallback), 5000);
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          if (!img.width || !img.height) { done(fallback); return; }
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) { done(fallback); return; }
          const scale = Math.min(300 / img.width, 300 / img.height);
          canvas.width = Math.floor(img.width * scale);
          canvas.height = Math.floor(img.height * scale);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          const counts: Record<string, number> = {};
          let valid = 0;
          const step = Math.max(1, Math.floor(data.length / 4000));
          for (let i = 0; i < data.length; i += step * 4) {
            const r = data[i]; const g = data[i + 1]; const b = data[i + 2]; const a = data[i + 3];
            if (a < 125) continue;
            valid++;
            const key = `${Math.round(r / 32) * 32},${Math.round(g / 32) * 32},${Math.round(b / 32) * 32}`;
            counts[key] = (counts[key] || 0) + 1;
          }
          if (valid < 10) { done(fallback); return; }
          const top = Object.entries(counts)
            .filter(([key]) => {
              const [r, g, b] = key.split(',').map(Number);
              return !(r > 200 && g > 200 && b > 200);
            })
            .sort((a, b) => b[1] - a[1])[0];
          if (!top) { done(fallback); return; }
          const [r, g, b] = top[0].split(',').map(Number);
          const lum = [r, g, b].map((c) => {
            const v = c / 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
          });
          const brightness = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
          const factor = brightness > 0.5 ? 0.3 : brightness > 0.3 ? 0.6 : 1;
          done(`rgba(${Math.floor(r * factor)}, ${Math.floor(g * factor)}, ${Math.floor(b * factor)}, 1)`);
        } catch {
          done(fallback);
        }
      };
      img.onerror = () => { window.clearTimeout(timer); done(fallback); };
      img.src = objectUrl;
    }))
    .catch(() => fallback);
}

function toHttps(url: string): string {
  return String(url || '').replace(/^http:\/\//i, 'https://');
}

function dockClick(selector: string) {
  document.querySelector<HTMLElement>(selector)?.click();
}

function dockInput(selector: string, value: number) {
  const el = document.querySelector<HTMLInputElement>(selector);
  if (!el) return;
  el.value = String(Math.round(value));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function mount() {
  const page = document.querySelector<HTMLElement>('[data-music-page]');
  if (!page) return () => {};

  const bus = (window as any).anheyuMusic as MusicBus | undefined;
  if (!bus) return () => {};

  const bg = page.querySelector<HTMLElement>('[data-music-bg]');
  const aura = page.querySelector<HTMLElement>('[data-music-aura]');
  const overlay = page.querySelector<HTMLElement>('[data-music-overlay]');
  const stage = page.querySelector<HTMLElement>('[data-vinyl-toggle]');
  const rotate = page.querySelector<HTMLElement>('[data-vinyl-rotate]');
  const needle = page.querySelector<HTMLElement>('[data-vinyl-needle]');
  const cover = page.querySelector<HTMLImageElement>('[data-cover]');
  const coverBlur = page.querySelector<HTMLImageElement>('[data-cover-blur]');
  const waveCanvas = page.querySelector<HTMLCanvasElement>('[data-music-wave]');
  const nowTitle = page.querySelector<HTMLElement>('[data-now-title]');
  const nowArtist = page.querySelector<HTMLElement>('[data-now-artist]');
  const nowLyric = page.querySelector<HTMLElement>('[data-now-lyric]');
  const cur = page.querySelector<HTMLElement>('[data-cur]');
  const dur = page.querySelector<HTMLElement>('[data-dur]');
  const progress = page.querySelector<HTMLInputElement>('[data-progress]');
  const volume = page.querySelector<HTMLInputElement>('[data-music-volume]');
  const toggle = page.querySelector<HTMLElement>('[data-toggle]');
  const toggleIcon = page.querySelector<HTMLElement>('[data-toggle-icon]');
  const prevBtn = page.querySelector<HTMLElement>('[data-prev]');
  const nextBtn = page.querySelector<HTMLElement>('[data-next]');
  const openListBtn = page.querySelector<HTMLElement>('[data-open-list]');
  const modeBtns = Array.from(page.querySelectorAll<HTMLElement>('[data-mode]'));

  let seeking = false;
  let seekingVolume = false;
  let disposed = false;
  let palette = buildPalette('rgb(102, 126, 234)');
  let lastPic = '';

  function applyPalette(p: Palette) {
    palette = p;
    if (bg) {
      bg.style.backgroundColor = p.solid;
      const pic = toHttps(lastPic);
      bg.style.backgroundImage = pic ? `url("${pic}")` : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    }
    if (aura) {
      aura.style.backgroundImage =
        `radial-gradient(circle at 20% 18%, ${p.glowStrong} 0%, rgba(0,0,0,0) 50%), ` +
        `radial-gradient(circle at 82% 80%, ${p.glowSoft} 0%, rgba(0,0,0,0) 56%), ` +
        `linear-gradient(145deg, ${p.tintPrimary} 0%, rgba(0,0,0,0) 62%), ` +
        `linear-gradient(325deg, ${p.tintSecondary} 6%, rgba(0,0,0,0) 65%)`;
    }
    if (overlay) {
      overlay.style.setProperty('--music-overlay-soft', p.glowSoft);
      overlay.style.setProperty('--music-overlay-accent', p.glowStrong);
    }
    if (cover) cover.style.borderColor = p.border;
  }

  function updateCover(pic: string) {
    const src = toHttps(pic);
    if (src === lastPic) return;
    lastPic = src;
    if (cover && cover.getAttribute('src') !== src) cover.setAttribute('src', src);
    if (coverBlur && coverBlur.getAttribute('src') !== src) coverBlur.setAttribute('src', src);
    if (bg) bg.style.backgroundImage = src ? `url("${src}")` : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    if (src) {
      extractColor(src).then((color) => {
        if (!disposed) applyPalette(buildPalette(color));
      });
    } else {
      applyPalette(buildPalette('rgb(102, 126, 234)'));
    }
  }

  function render(s: BusState) {
    if (disposed) return;
    const active = Boolean(s.song && s.song.id);
    const playing = active && s.playing;

    page.classList.toggle('is-no-song', !active);
    stage?.classList.toggle('playing', playing);
    rotate?.classList.toggle('playing', playing);
    needle?.classList.toggle('needle-playing', playing);

    updateCover(active ? s.song!.pic || '' : '');

    if (nowTitle) nowTitle.textContent = active ? s.song!.name || '未命名' : '未播放';
    if (nowArtist) nowArtist.textContent = active ? s.song!.artist || '' : '点击下方播放';
    if (nowLyric) nowLyric.textContent = active ? lyricAt(s.song!.lrc || s.song!.lyric || '', s.currentTime) : '';

    if (cur) cur.textContent = formatTime(active ? s.currentTime : 0);
    if (dur) dur.textContent = formatTime(active ? s.duration : 0);
    if (progress && !seeking) {
      progress.value = String(active && s.duration ? Math.round((s.currentTime / s.duration) * 100) : 0);
    }
    if (volume && !seekingVolume) volume.value = String(Math.round(s.volume * 100));
    modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === s.mode)));

    if (toggleIcon) toggleIcon.setAttribute('icon', playing ? 'lucide:pause' : 'lucide:play');
    if (toggle) toggle.setAttribute('aria-label', playing ? '暂停' : '播放');
    if (stage) stage.setAttribute('aria-label', playing ? '暂停' : '播放');
  }

  const handleToggle = () => dockClick('[data-player-panel] [data-song-toggle]');
  const handleStage = () => dockClick('[data-player-panel] [data-song-toggle]');
  const openPlayerPanel = () => document.dispatchEvent(new CustomEvent('dock:open-player'));
  const handlePrev = (e: Event) => { e.stopPropagation(); dockClick('[data-player-panel] [data-song-prev]'); openPlayerPanel(); };
  const handleNext = (e: Event) => { e.stopPropagation(); dockClick('[data-player-panel] [data-song-next]'); openPlayerPanel(); };
  const handleOpenList = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    document.dispatchEvent(new CustomEvent('dock:open-player'));
  };
  const handleMode = (e: Event) => {
    const mode = (e.currentTarget as HTMLElement).dataset.mode || 'order';
    dockClick(`[data-player-panel] [data-mode="${mode}"]`);
  };

  const handleSeekStart = () => { seeking = true; };
  const handleSeekEnd = () => { seeking = false; };
  const handleSeek = (e: Event) => {
    seeking = true;
    dockInput('[data-player-panel] [data-player-progress]', Number((e.target as HTMLInputElement).value));
  };
  const handleVolumeStart = () => { seekingVolume = true; };
  const handleVolumeEnd = () => { seekingVolume = false; };
  const handleVolume = (e: Event) => {
    seekingVolume = true;
    dockInput('[data-player-panel] [data-player-volume]', Number((e.target as HTMLInputElement).value));
  };

  toggle?.addEventListener('click', handleToggle);
  stage?.addEventListener('click', handleStage);
  prevBtn?.addEventListener('click', handlePrev);
  nextBtn?.addEventListener('click', handleNext);
  openListBtn?.addEventListener('click', handleOpenList);
  modeBtns.forEach((b) => b.addEventListener('click', handleMode));
  progress?.addEventListener('pointerdown', handleSeekStart);
  progress?.addEventListener('pointerup', handleSeekEnd);
  progress?.addEventListener('change', handleSeekEnd);
  progress?.addEventListener('input', handleSeek);
  volume?.addEventListener('pointerdown', handleVolumeStart);
  volume?.addEventListener('pointerup', handleVolumeEnd);
  volume?.addEventListener('change', handleVolumeEnd);
  volume?.addEventListener('input', handleVolume);

  applyPalette(palette);
  const unsub = bus.subscribe(render);
  const unregisterWave = waveCanvas ? bus.registerWave(waveCanvas, 'wave') : () => {};

  return () => {
    disposed = true;
    unsub();
    unregisterWave();
    toggle?.removeEventListener('click', handleToggle);
    stage?.removeEventListener('click', handleStage);
    prevBtn?.removeEventListener('click', handlePrev);
    nextBtn?.removeEventListener('click', handleNext);
    openListBtn?.removeEventListener('click', handleOpenList);
    modeBtns.forEach((b) => b.removeEventListener('click', handleMode));
    progress?.removeEventListener('pointerdown', handleSeekStart);
    progress?.removeEventListener('pointerup', handleSeekEnd);
    progress?.removeEventListener('change', handleSeekEnd);
    progress?.removeEventListener('input', handleSeek);
    volume?.removeEventListener('pointerdown', handleVolumeStart);
    volume?.removeEventListener('pointerup', handleVolumeEnd);
    volume?.removeEventListener('change', handleVolumeEnd);
    volume?.removeEventListener('input', handleVolume);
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
