import { navigate } from 'astro:transitions/client';
import { apiUrl } from '../lib/auth';

/* 「宝藏博主」：后端真实行为是取一条随机友链并新窗口打开，
   见 anheyu-app Header/index.tsx 的 navigateToRandomLink。不是「开往」外链。 */
async function openRandomFriendLink() {
  try {
    const response = await fetch(apiUrl('/public/links/random?num=1'));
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
      // 无评论区 → SPA 导航跳关于页评论区域，保持 dock/audio persist 不中断续播
      jumpBtn.setAttribute('aria-label', '留言');
      jumpBtn.setAttribute('title', '留言');
      void navigate('/about#post-comment');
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
// SPA 切页后 Dock 节点会被替换（transition:persist 在某些页面不生效），
// 必须每次 page-load 重新取当前节点，否则折叠状态与事件都作用在已被移除的旧节点上。
let dock = document.querySelector<HTMLElement>('[data-dock]');

if (dock) {
  const sideQuery = window.matchMedia(
    '(min-aspect-ratio: 4/3) and (min-width: 75rem), (horizontal-viewport-segments: 2)'
  );
  let collapsed = false;
  let lastY = window.scrollY;

  const panelOpen = () =>
    Boolean(
      document.querySelector(
        '[data-menu-panel]:not(.hidden), [data-toc-panel]:not(.hidden), [data-display-panel]:not(.hidden), [data-player-panel]:not(.hidden)'
      )
    );

  const setCollapsed = (value: boolean) => {
    if (!dock) return;
    const next = sideQuery.matches ? value : false;
    // 同时比对节点上的实际值：切页后节点换了、内部 collapsed 未变时也要写回新节点。
    if (next === collapsed && dock.dataset.collapsed === String(next)) return;
    collapsed = next;
    dock.dataset.collapsed = String(next);
  };

  const syncPlacement = () => {
    if (!dock) return;
    const placement = sideQuery.matches ? 'side' : 'bottom';
    dock.dataset.placement = placement;
    dock.setAttribute('aria-orientation', placement === 'side' ? 'vertical' : 'horizontal');
    setCollapsed(false);
    // The TOC panel's pin only applies beside the article; it listens for this.
    document.dispatchEvent(new CustomEvent('dock:placement'));
  };

  const onDockScroll = () => {
    if (!dock) return;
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
  // 委托到 document：切页后 dock 节点被替换，绑在旧节点上的监听会失效。
  document.addEventListener('pointerover', (event) => {
    if ((event.target as HTMLElement)?.closest?.('[data-dock]')) setCollapsed(false);
  });
  document.addEventListener('focusin', (event) => {
    if ((event.target as HTMLElement)?.closest?.('[data-dock]')) setCollapsed(false);
  });
  document.addEventListener('astro:page-load', () => {
    dock = document.querySelector<HTMLElement>('[data-dock]');
    if (dock) syncPlacement();
  });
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
  const discWaves = document.querySelectorAll<HTMLCanvasElement>('[data-disc-wave]');
  const playWave = document.querySelector<HTMLCanvasElement>('[data-play-wave]');
  const discCovers = document.querySelectorAll<HTMLElement>('[data-disc-cover], [data-player-cover]');
  const toggleIcon = document.querySelector<HTMLButtonElement>('[data-song-toggle]');
  const playerLyric = document.querySelector<HTMLElement>('[data-player-lyric]');
  const playerCur = document.querySelector<HTMLElement>('[data-player-cur]');
  const playerDur = document.querySelector<HTMLElement>('[data-player-dur]');
  const playerProgress = document.querySelector<HTMLInputElement>('[data-player-progress]');
  const playerVolume = document.querySelector<HTMLInputElement>('[data-player-volume]');
  const modeButtons = document.querySelectorAll<HTMLElement>('[data-player-panel] [data-mode]');
  const PLAYLIST_CACHE_KEY = 'anheyu-capsule-playlist-cache';
  const CACHE_DURATION = 7 * 24 * 60 * 60 * 1000;
  type MusicMode = 'once' | 'order' | 'shuffle' | 'single';
  interface Song { id: string; neteaseId?: string; name: string; artist: string; url: string; pic: string; lrc: string; temp?: boolean; }
  interface MusicState { song: Song | null; playing: boolean; currentTime: number; duration: number; volume: number; mode: MusicMode; }
  interface MusicCommand { type: 'toggle' | 'play' | 'pause' | 'seek' | 'volume' | 'mode'; song?: Song; songId?: string; value?: number; mode?: MusicMode; }
  let songs: Song[] = [];
  let songIndex = -1;
  let playing = false;
  let mode: MusicMode = 'order';
  // 卡片点歌只播这一首：一次性标志，与用户可选的播放模式解耦，
  // 避免卡片逻辑把整个 Dock 列表锁成播完停止。
  let oneShot = false;
  let seekingPanel = false;
  const listeners = new Set<(state: MusicState) => void>();
  // songId 限定：只有当前正在播放这首时才绘制对应 canvas，未播放的卡片保持静止。
  const waveCanvases = new Set<{ canvas: HTMLCanvasElement; kind: 'ring' | 'wave'; songId?: string }>();
  const audioUrlCache = new Map<string, string>();

  // https 页面不能加载 http 资源（Mixed Content）：网易 CDN 均支持 https，统一升级协议
  function toHttps(url: string): string {
    return /^http:\/\//i.test(url) ? 'https://' + url.slice(7) : url;
  }
  function setCover(el: HTMLElement, url: string) {
    const u = toHttps(url);
    if (u) el.style.backgroundImage = `url("${u.replace(/"/g, '%22')}")`;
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
  function stateSnapshot(): MusicState {
    const current = songs[songIndex] || null;
    const duration = audio && Number.isFinite(audio.duration) ? audio.duration : 0;
    return {
      song: current,
      playing,
      currentTime: audio ? audio.currentTime : 0,
      duration,
      volume: audio ? audio.volume : 1,
      mode,
    };
  }
  function emitState() {
    const snapshot = stateSnapshot();
    renderPanel(snapshot);
    listeners.forEach((fn) => fn(snapshot));
  }

  /* ---- 真实频谱音浪：AudioContext + AnalyserNode 驱动两处 canvas ---- */
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let freqData: Uint8Array | null = null;
  let waveRaf = 0;
  function ensureAnalyser(): AnalyserNode | null {
    if (!audio) return null;
    if (analyser) return analyser;
    try {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
      const source = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      freqData = new Uint8Array(analyser.frequencyBinCount);
    } catch { analyser = null; }
    return analyser;
  }
  function cssColor(name: string, fallback: string): string {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }
  function sizeCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  // 环形频谱：围绕封面外圈一圈放射状短线，长度取实时频段能量
  function drawRing(canvas: HTMLCanvasElement, data: Uint8Array | null, accent: string) {
    const s = sizeCanvas(canvas);
    if (!s) return;
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const radius = Math.min(w, h) / 2 - 3;
    const bars = 36;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < bars; i++) {
      const v = data ? data[Math.floor((i / bars) * data.length)] / 255 : 0;
      const len = 1 + v * Math.min(w, h) * 0.16;
      const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      ctx.globalAlpha = 0.35 + v * 0.65;
      ctx.beginPath();
      ctx.moveTo(cx + cos * radius, cy + sin * radius);
      ctx.lineTo(cx + cos * (radius + len), cy + sin * (radius + len));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // SiriWave ios9 风格（示例第二个音浪）：getDefinition 的 4 色曲线
  //   白 255,255,255（supportLine）/ 深蓝 15,82,169 / 红 173,57,76 / 绿 48,220,155
  // 振幅严格由 AnalyserNode 实时频段能量驱动：没有真实频谱就清空，绝不画假波形。
  let wavePhase = 0;
  function drawWave(canvas: HTMLCanvasElement, data: Uint8Array | null, _accent: string) {
    const s = sizeCanvas(canvas);
    if (!s) return;
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    // 无频谱数据（未播放 / CORS 无法建立 analyser）：画布保持空白，不造数据。
    if (!data || !data.some((v) => v > 0)) return;
    wavePhase = (wavePhase + 0.12) % (Math.PI * 2);
    const mid = h / 2;
    const layers = [
      { color: '255,255,255', alpha: 0.5,  width: 1.4, freq: 1.3, scale: 1.15 }, // supportLine 白
      { color: '15,82,169',   alpha: 0.9,  width: 1.6, freq: 1.9, scale: 0.85 }, // 深蓝
      { color: '173,57,76',   alpha: 0.85, width: 1.3, freq: 2.5, scale: 0.65 }, // 红
      { color: '48,220,155',  alpha: 0.85, width: 1.2, freq: 3.1, scale: 0.5  }, // 绿
    ];
    for (const layer of layers) {
      ctx.beginPath();
      ctx.globalAlpha = layer.alpha;
      ctx.strokeStyle = `rgb(${layer.color})`;
      ctx.lineWidth = layer.width;
      for (let x = 0; x <= w; x += 2) {
        const t = x / w;
        const env = Math.sin(Math.PI * t); // 两端收窄、中间最大
        const bin = data[Math.floor(Math.min(t, 0.999) * data.length)] / 255;
        const amp = Math.min(h * 0.46, env * bin * h * 0.5 * layer.scale);
        const y = mid + Math.sin(t * Math.PI * 2 * layer.freq + wavePhase) * amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function stopWaves() {
    if (waveRaf) { cancelAnimationFrame(waveRaf); waveRaf = 0; }
  }
  function renderWaves() {
    stopWaves();
    if (!playing) {
      discWaves.forEach((c) => sizeCanvas(c)?.ctx.clearRect(0, 0, c.width, c.height));
      if (playWave) sizeCanvas(playWave)?.ctx.clearRect(0, 0, playWave.width, playWave.height);
      waveCanvases.forEach(({ canvas }) => sizeCanvas(canvas)?.ctx.clearRect(0, 0, canvas.width, canvas.height));
      return;
    }
    if (audioCtx?.state === 'suspended') void audioCtx.resume();
    const accent = cssColor('--accent-text', getComputedStyle(document.body).color);
    const loop = () => {
      if (!playing) { stopWaves(); return; }
      // 只使用真实频谱；拿不到就传 null，绘制函数会清空画布，绝不用正弦假数据冒充。
      let data: Uint8Array | null = null;
      if (analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        data = freqData;
      }
      const currentId = songs[songIndex]?.id || '';
      discWaves.forEach((c) => drawRing(c, data, accent));
      if (playWave) drawWave(playWave, data, accent);
      waveCanvases.forEach(({ canvas, kind, songId }) => {
        // 卡片画布绑定了 songId：只有当前正在播放这首歌才画，其余保持静止。
        if (songId && songId !== currentId) {
          const sz = sizeCanvas(canvas);
          sz?.ctx.clearRect(0, 0, sz.w, sz.h);
          return;
        }
        if (kind === 'ring') drawRing(canvas, data, accent);
        else drawWave(canvas, data, accent);
      });
      waveRaf = requestAnimationFrame(loop);
    };
    waveRaf = requestAnimationFrame(loop);
  }

  function renderPlaying() {
    discCovers.forEach((c) => c.classList.toggle('playing', playing));
    renderWaves();
    if (toggleIcon) toggleIcon.innerHTML = playing
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    emitState();
  }
  function renderPanel(s: MusicState) {
    if (songTitle) songTitle.textContent = s.song?.name || '未播放';
    if (songArtist) songArtist.textContent = s.song ? s.song.artist : '点击列表播放';
    if (playerLyric) playerLyric.textContent = s.song ? lyricAt(s.song.lrc, s.currentTime) : '';
    if (playerCur) playerCur.textContent = formatTime(s.currentTime);
    if (playerDur) playerDur.textContent = formatTime(s.duration);
    if (playerProgress && !seekingPanel) {
      playerProgress.value = String(s.duration ? Math.round((s.currentTime / s.duration) * 100) : 0);
    }
    if (playerVolume) playerVolume.value = String(Math.round(s.volume * 100));
    modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === s.mode)));
  }
  function renderList(highlightIndex = -1) {
    if (!songList) return;
    songList.innerHTML = songs.map((s, i) =>
      `<li><button type="button" data-song-index="${i}" class="${i === highlightIndex ? 'is-new' : ''}"><span class="num">${i + 1}</span><span class="min-w-0 flex-1 truncate">${String(s.name || '未命名').replace(/</g, '&lt;')}</span></button></li>`
    ).join('');
    songList.querySelectorAll<HTMLElement>('[data-song-index]').forEach((b) => {
      // 从播放列表主动点歌：清除卡片遗留的一次性标志，恢复按模式连续播。
      b.addEventListener('click', () => { oneShot = false; void applySong(Number(b.dataset.songIndex), true); });
    });
    markCurrent();
  }
  function markCurrent() {
    if (!songList) return;
    const buttons = songList.querySelectorAll<HTMLElement>('[data-song-index]');
    buttons.forEach((b, i) => b.classList.toggle('current', i === songIndex));
    // 让正在播放的那一行滚到列表顶部并高亮；列表顺序、编号、下一首逻辑都不动。
    const current = buttons[songIndex];
    if (current) {
      const listTop = songList.getBoundingClientRect().top;
      const rowTop = current.getBoundingClientRect().top;
      songList.scrollTop += rowTop - listTop;
    }
  }
  // 调后端音源接口换真实 audioUrl（歌单里的 url 常常为空，不能直接播）
  async function resolveAudioUrl(s: Song): Promise<string> {
    if (s.url && /^https?:\/\//i.test(s.url)) return toHttps(s.url);
    const key = s.neteaseId || s.id || '';
    if (!key) return '';
    if (audioUrlCache.has(key)) return audioUrlCache.get(key)!;
    try {
      const r = await fetch(apiUrl('/public/music/song-resources'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ neteaseId: key }),
      });
      const j = await r.json();
      const url: string = j?.data?.audioUrl || '';
      if (url) audioUrlCache.set(key, url);
      return toHttps(url);
    } catch { return ''; }
  }
  async function applySong(i: number, autoplay: boolean, isAuto = false) {
    if (!songs.length) return;
    const total = songs.length;
    const start = ((i % total) + total) % total;

    // VIP/无版权歌曲没有音源，按播放模式往后找；整张表最多试一圈。
    // once/single 模式也照常跳过，因为这首先没有成功播成。
    const candidates: number[] = [start];
    if (mode === 'shuffle') {
      const rest = Array.from({ length: total - 1 }, (_, k) => (start + k + 1) % total);
      for (let k = rest.length - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1));
        [rest[k], rest[j]] = [rest[j], rest[k]];
      }
      candidates.push(...rest);
    } else {
      for (let k = 1; k < total; k++) candidates.push((start + k) % total);
    }

    let target = start;
    let s: Song | undefined;
    let url = '';
    for (const index of candidates) {
      const candidate = songs[index];
      if (!candidate) continue;
      const candidateUrl = await resolveAudioUrl(candidate);
      if (candidateUrl) {
        target = index;
        s = candidate;
        url = candidateUrl;
        break;
      }
    }
    // 整张列表都没有音源：停住，不无限循环，也不误触发播放手势解锁。
    if (!s || !url) {
      playing = false;
      renderPlaying();
      return;
    }

    songIndex = target;
    if (songTitle) songTitle.textContent = s.name || '未命名';
    if (songArtist) songArtist.textContent = s.artist || '';
    discCovers.forEach((c) => setCover(c, s.pic || ''));
    markCurrent();
    if (audio && audio.getAttribute('src') !== url) audio.src = url;
    playing = autoplay;
    renderPlaying();
    if (playing && audio) {
      try {
        await audio.play();
        document.dispatchEvent(new CustomEvent('music-player-play'));
        // 带 CORS 播放成功：此刻建立 analyser 才不会让音频被静音，音浪拿到真实频谱
        if (!analyser && audio.crossOrigin !== null) ensureAnalyser();
      } catch {
        // CORS 资源被拒或浏览器阻止自动播放：去掉 crossorigin 走原生播放（保证出声），
        // 此时不建立 analyser，音浪降级为播放进度驱动的确定性波形。
        try {
          if (audio.crossOrigin !== null) {
            audio.crossOrigin = null;
            audio.load();
            await audio.play();
          }
        } catch {
          playing = false;
          renderPlaying();
          if (isAuto) armUnlock();
        }
      }
    } else if (audio) audio.pause();
  }
  // 自动播放入口：有歌就从第一首（或已选曲目）开始播
  function playCurrent() {
    const i = songIndex >= 0 ? songIndex : 0;
    return applySong(i, true, true);
  }
  function togglePlay() {
    if (!songs.length) return;
    if (songIndex < 0) { wantPlaying = true; saveWantPlaying(); void applySong(0, true); return; }
    if (playing) {
      playing = false;
      wantPlaying = false;
      saveWantPlaying();
      renderPlaying();
      if (audio) audio.pause();
    } else {
      playing = true;
      wantPlaying = true;
      saveWantPlaying();
      renderPlaying();
      if (audio) {
        if (audioCtx?.state === 'suspended') void audioCtx.resume();
        try { void audio.play(); document.dispatchEvent(new CustomEvent('music-player-play')); } catch { armUnlock(); }
      }
    }
  }
  function nextIndex(): number {
    if (!songs.length) return -1;
    if (mode === 'shuffle') {
      if (songs.length === 1) return songIndex;
      let next = songIndex;
      while (next === songIndex) next = Math.floor(Math.random() * songs.length);
      return next;
    }
    if (mode === 'order') return (songIndex + 1) % songs.length;
    return songIndex;
  }
  function registerTemporary(song: Song, idOverride = song.id): number {
    const id = idOverride || song.id || '';
    const existing = songs.findIndex((s) => s.id && s.id === id);
    // 命中已存在曲目也要把播放指针切过去，否则点击卡片后 applySong 播的还是旧的当前曲目。
    if (existing >= 0) { songIndex = existing; return existing; }
    const normalized: Song = {
      id,
      neteaseId: song.neteaseId || song.id || '',
      name: song.name || '未命名',
      artist: song.artist || '',
      url: toHttps(song.url || ''),
      pic: toHttps(song.pic || ''),
      lrc: song.lrc || '',
      temp: true,
    };
    if (!normalized.id) return -1;
    const insertAt = songIndex >= 0 ? songIndex + 1 : songs.length;
    songs.splice(insertAt, 0, normalized);
    songIndex = insertAt;
    renderList(insertAt);
    return insertAt;
  }
  function seekAudio(ratio: number) {
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    audio.currentTime = Math.max(0, Math.min(0.999, Number(ratio) || 0)) * audio.duration;
    emitState();
  }
  function command(cmd: MusicCommand) {
    if (!audio) return;
    if (cmd.type === 'volume') {
      audio.volume = Math.max(0, Math.min(1, Number(cmd.value ?? 0)));
      emitState();
      return;
    }
    if (cmd.type === 'mode') {
      mode = cmd.mode || 'order';
      // 用户主动选模式，说明是列表播放意图，不再是卡片的一次性播放。
      oneShot = false;
      emitState();
      return;
    }
    const song = cmd.song;
    const id = cmd.songId || song?.id || '';
    const current = songs[songIndex];
    const matches = Boolean(current && current.id === id);
    // 带歌曲信息的播放命令来自卡片：一律标记为一次性，播完即停。
    // 列表自身的播放（列表点击、上一首/下一首、切模式）会清掉这个标志。
    if ((cmd.type === 'play' || cmd.type === 'toggle' || cmd.type === 'seek') && id) oneShot = true;
    // 顺序：先把歌曲加入歌单 → 展开播放器 → 再开始播放。面板展开后列表里立刻能看到这首。
    if ((cmd.type === 'play' || cmd.type === 'toggle' || cmd.type === 'seek') && !matches && song) {
      registerTemporary(song, id);
      document.dispatchEvent(new CustomEvent('dock:open-player'));
      if (cmd.type === 'seek') void applySong(songIndex, true).then(() => seekAudio(Number(cmd.value ?? 0)));
      else void applySong(songIndex, true);
      wantPlaying = true;
      saveWantPlaying();
      return;
    }
    if (cmd.type === 'seek') { seekAudio(Number(cmd.value ?? 0)); return; }
    if (cmd.type === 'play') {
      document.dispatchEvent(new CustomEvent('dock:open-player'));
      void applySong(songIndex, true);
      wantPlaying = true;
      saveWantPlaying();
      return;
    }
    if (cmd.type === 'pause') {
      if (matches) { playing = false; audio.pause(); wantPlaying = false; saveWantPlaying(); renderPlaying(); }
      return;
    }
    if (cmd.type === 'toggle') {
      if (matches) { togglePlay(); return; }
      // 没有携带歌曲信息时（面板主按钮复用），直接切换当前曲目。
      togglePlay();
    }
  }
  function handleEnded() {
    if (!songs.length || songIndex < 0) return;
    // 卡片一次性播放：播完即停，与用户所选列表模式无关；清掉标志后
    // 后续从列表主动播放就恢复按模式连续播。
    if (oneShot) {
      oneShot = false;
      playing = false;
      wantPlaying = false;
      saveWantPlaying();
      renderPlaying();
      return;
    }
    const next = nextIndex();
    if (next === songIndex && mode === 'once') {
      playing = false;
      wantPlaying = false;
      saveWantPlaying();
      renderPlaying();
      return;
    }
    wantPlaying = true;
    saveWantPlaying();
    void applySong(next, true, true);
  }
  function subscribe(fn: (state: MusicState) => void) {
    listeners.add(fn);
    fn(stateSnapshot());
    return () => { listeners.delete(fn); };
  }
  function registerWave(canvas: HTMLCanvasElement, kind: 'ring' | 'wave' = 'wave', songId?: string) {
    const entry = { canvas, kind, songId };
    waveCanvases.add(entry);
    if (playing) renderWaves();
    return () => { waveCanvases.delete(entry); };
  }
  (window as any).anheyuMusic = {
    command,
    subscribe,
    registerWave,
    getState: stateSnapshot,
  };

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
    const persistent = list.filter((s) => !s.temp);
    try { localStorage.setItem(PLAYLIST_CACHE_KEY, JSON.stringify({ data: persistent, timestamp: Date.now() })); } catch {}
  }
  // 自动播放意愿：默认 true（对齐 honglonglong 的 wantPlaying），用户手动暂停后置 false
  let wantPlaying = true;
  try { if (localStorage.getItem('anheyu-music-wantplaying') === '0') wantPlaying = false; } catch {}
  function saveWantPlaying() { try { localStorage.setItem('anheyu-music-wantplaying', wantPlaying ? '1' : '0'); } catch {} }
  // 首次用户交互解锁：自动播放被浏览器拦截时挂一次，交互后重试播放
  let unlockBound = false;
  function armUnlock() {
    if (unlockBound) return;
    unlockBound = true;
    const once = () => {
      document.removeEventListener('pointerdown', once, true);
      document.removeEventListener('keydown', once, true);
      unlockBound = false;
      if (wantPlaying && !playing && songs.length) {
        if (audioCtx?.state === 'suspended') void audioCtx.resume();
        void playCurrent();
      }
    };
    document.addEventListener('pointerdown', once, true);
    document.addEventListener('keydown', once, true);
  }
  // 展示第一顺位封面/曲目（不自动播放），供首次交互解锁前显示
  function showFirstSong() {
    if (!songs.length || songIndex >= 0) return;
    const s = songs[0];
    songIndex = 0;
    if (songTitle) songTitle.textContent = s.name || '未命名';
    if (songArtist) songArtist.textContent = s.artist || '';
    discCovers.forEach((c) => setCover(c, s.pic || ''));
    markCurrent();
  }
  async function loadPlaylist() {
    const cached = readCachedPlaylist();
    if (cached) songs = cached;
    else {
      try {
        const r = await fetch(apiUrl('/public/music/playlist'));
        const j = await r.json();
        const list: Song[] = j?.data?.songs || j?.data?.list || [];
        if (!list.length) return;
        songs = list.map((s) => ({
          id: s.id || s.neteaseId || '', neteaseId: s.neteaseId || s.id || '',
          name: s.name || '未知歌曲', artist: s.artist || '未知歌手',
          url: s.url || '', pic: s.pic || '', lrc: s.lrc || '',
        }));
        writeCachedPlaylist(songs);
      } catch { return; }
    }
    if (!songs.length) return;
    renderList();
    // 加载后展示第一首封面；有自动播放意愿则直接播放，被拦截则首次交互解锁
    if (wantPlaying) void playCurrent();
    else showFirstSong();
  }
  void loadPlaylist();
  toggleIcon?.addEventListener('click', togglePlay);
  document.querySelector('[data-song-next]')?.addEventListener('click', () => { if (songs.length) { oneShot = false; const next = nextIndex(); wantPlaying = true; saveWantPlaying(); void applySong(next >= 0 ? next : songIndex + 1, true); } });
  document.querySelector('[data-song-prev]')?.addEventListener('click', () => { if (songs.length) { oneShot = false; wantPlaying = true; saveWantPlaying(); void applySong(songIndex - 1, true); } });
  audio?.addEventListener('ended', handleEnded);
  audio?.addEventListener('timeupdate', () => emitState());
  audio?.addEventListener('loadedmetadata', () => emitState());
  audio?.addEventListener('volumechange', () => emitState());
  playerProgress?.addEventListener('pointerdown', () => { seekingPanel = true; });
  window.addEventListener('pointerup', () => { if (seekingPanel) { seekingPanel = false; emitState(); } });
  playerProgress?.addEventListener('input', (e) => {
    const ratio = Number((e.target as HTMLInputElement).value) / 100;
    seekAudio(ratio);
  });
  playerVolume?.addEventListener('input', (e) => command({ type: 'volume', value: Number((e.target as HTMLInputElement).value) / 100 }));
  modeButtons.forEach((b) => b.addEventListener('click', () => command({ type: 'mode', mode: b.dataset.mode as MusicMode })));
  window.addEventListener('essay-music-play', () => {
    if (!playing) return;
    playing = false;
    wantPlaying = false;
    saveWantPlaying();
    audio?.pause();
    renderPlaying();
  });

  /* ---------- 快捷键：按住 Shift 显示面板，松开关闭，Shift+K 切换总开关 ---------- */
  // 快捷键层不是 persist 元素：切页后 DOM 会被替换，必须每次 page-load 重新取节点，
  // 否则 setKbd 操作的是已被移除的旧节点，面板永远不显示。
  let kbdGuide = document.querySelector<HTMLElement>('[data-shortcut-guide]');
  let shiftDown = false;
  function setKbd(show: boolean) { kbdGuide?.classList.toggle('show', show); }
  document.addEventListener('astro:page-load', () => {
    kbdGuide = document.querySelector<HTMLElement>('[data-shortcut-guide]');
  });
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
    if (k === 'A') {
      // 控制台就是 dock-shell：展开它。dock 为 persist 节点，动态取当前引用。
      const el = document.querySelector<HTMLElement>('[data-dock]');
      if (el) el.dataset.collapsed = 'false';
    }
    if (k === 'D') {
      const dark = document.documentElement.classList.toggle('dark');
      try { localStorage.setItem('color-mode', dark ? 'dark' : 'light'); } catch {}
    }
    if (k === 'S') window.dispatchEvent(new CustomEvent('frontend-open-search'));
    // 站内导航统一走 SPA，避免硬跳转中断音乐播放。
    if (k === 'R') void navigate('/random-post');
    if (k === 'H') void navigate('/');
    if (k === 'L') void navigate('/link');
    if (k === 'P') void navigate('/about');
    if (k === 'I') {
      // 原版/本站右键菜单切换：状态存 localStorage，SPA 切页/刷新后仍保持；
      // 同时写回当前 <html> data 属性，供只认属性的消费方即时读取。
      const useCustom = localStorage.getItem('custom-context') !== '0';
      const next = useCustom ? '0' : '1';
      try { localStorage.setItem('custom-context', next); } catch {}
      document.documentElement.setAttribute('data-custom-context', next);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') { shiftDown = false; window.setTimeout(() => { if (!shiftDown) setKbd(false); }, 300); }
  });
  window.addEventListener('blur', () => { shiftDown = false; setKbd(false); });
  document.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement)?.closest('[data-shortcut-guide]')) { shiftDown = false; setKbd(false); }
  });

  /* ---------- 评论弹幕：只在真实存在评论容器的页面初始化 ----------
     后端 CommentBarrage 用 usePathname() 作为 target_path；没有评论锚点的页面（如用户中心）
     一律隐藏弹幕，不用 location.pathname 兜底，避免把别页评论带到当前页。
     弹幕层不是 persist 元素：每次切页 DOM 都会重建，必须在 page-load 重新取节点。 */
  let barrage = document.querySelector<HTMLElement>('[data-barrage]');
  if (barrage) {
    let comments: any[] = [];
    let ci = 0;
    let currentAnchor: HTMLElement | null = null;
    const barrageConfig = { gravatarUrl: '', gravatarDefault: '' };

    fetch(apiUrl('/public/site-config'))
      .then((r) => r.json())
      .then((j) => {
        const raw = j?.data || {};
        if (typeof raw.GRAVATAR_URL === 'string') barrageConfig.gravatarUrl = raw.GRAVATAR_URL;
        if (typeof raw.DEFAULT_GRAVATAR_TYPE === 'string') barrageConfig.gravatarDefault = raw.DEFAULT_GRAVATAR_TYPE;
      })
      .catch(() => {});

    function refreshBarrage() {
      // 弹幕层随页面重建，重新取新节点；下方 fly/scroll/dock:barrage 闭包共享这个 let 变量。
      barrage = document.querySelector<HTMLElement>('[data-barrage]');
      if (!barrage) return;
      currentAnchor = document.getElementById('post-comment') || document.getElementById('comments');
      ci = 0;
      comments = [];
      const targetEl =
        currentAnchor?.querySelector<HTMLElement>('[data-target-path]') ||
        (currentAnchor?.getAttribute('data-target-path') ? currentAnchor : null);
      if (!currentAnchor || !targetEl) {
        barrage!.hidden = true;
        barrage!.innerHTML = '';
        return;
      }
      const targetPath = targetEl.getAttribute('data-target-path') || '';
      if (!targetPath) {
        barrage!.hidden = true;
        barrage!.innerHTML = '';
        return;
      }
      barrage!.hidden = !state.isCommentBarrageVisible;
      fetch(apiUrl(`/public/comments?target_path=${encodeURIComponent(targetPath)}&page=1&pageSize=20`))
        .then((r) => r.json())
        .then((j) => { comments = j?.data?.list || []; })
        .catch(() => {});
    }

    /* 弹幕正文：对齐后端 CommentBarrage.processCommentHtml + sanitizeCommentHtml。
       代码块→【代码】，普通图片→【图片】，表情图（tk-owo-emotion）保留本体。
       不装 DOMPurify：DOMParser 解析后只重建白名单节点，属性全部重新构造，天然不执行脚本/on*。 */
    const BARRAGE_SAFE_INLINE = new Set(['BR', 'STRONG', 'B', 'EM', 'I', 'SPAN', 'CODE', 'P', 'DIV', 'U', 'S', 'MARK', 'SMALL']);
    const BARRAGE_DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'SVG', 'FORM', 'INPUT', 'BUTTON', 'AUDIO', 'VIDEO']);
    function barrageBody(raw: string): string {
      if (!raw) return '';
      const doc = new DOMParser().parseFromString(String(raw), 'text/html');
      const frag = document.createDocumentFragment();
      const MAX = 80;
      let count = 0;
      let stopped = false;
      const appendText = (text: string, target: Node) => {
        if (stopped || !text) return;
        const room = MAX - count;
        if (text.length <= room) {
          target.appendChild(document.createTextNode(text));
          count += text.length;
        } else {
          target.appendChild(document.createTextNode(text.slice(0, Math.max(0, room)) + '…'));
          count = MAX;
          stopped = true;
        }
      };
      const walk = (node: Node, target: Node) => {
        if (stopped) return;
        if (node.nodeType === Node.TEXT_NODE) {
          appendText(node.textContent || '', target);
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const el = node as Element;
        const tag = el.tagName;
        if (BARRAGE_DROP.has(tag)) return;
        if (tag === 'PRE') { appendText('【代码】', target); return; }
        if (tag === 'IMG') {
          const cls = el.getAttribute('class') || '';
          if (!/\btk-owo-emotion\b/.test(cls)) { appendText('【图片】', target); return; }
          if (count >= MAX) { stopped = true; return; }
          const src = el.getAttribute('src') || '';
          if (!/^(https?:)?\/\//i.test(src) && !/^\//.test(src)) { appendText('【图片】', target); return; }
          const img = document.createElement('img');
          img.className = 'tk-owo-emotion';
          img.setAttribute('src', src); // 只放行 src/class/alt，on* 等属性不复制
          const alt = el.getAttribute('alt') || '';
          if (alt) img.setAttribute('alt', alt);
          target.appendChild(img);
          count += 1;
          return;
        }
        if (BARRAGE_SAFE_INLINE.has(tag)) {
          const clone = document.createElement(tag.toLowerCase()); // 不复制任何属性
          el.childNodes.forEach((child) => walk(child, clone));
          target.appendChild(clone);
          return;
        }
        el.childNodes.forEach((child) => walk(child, target)); // 未知标签剥壳、保留内容
      };
      doc.body.childNodes.forEach((child) => walk(child, frag));
      const holder = document.createElement('div');
      holder.appendChild(frag);
      return holder.innerHTML;
    }

    function fly() {
      if (!state.isCommentBarrageVisible || !comments.length) return;
      const c = comments[ci++ % comments.length];
      const nick = c.is_anonymous ? '匿名' : (c.nickname || '匿名');
      const avatar = c.avatar_url || (c.email_md5 && barrageConfig.gravatarUrl
        ? `${barrageConfig.gravatarUrl.replace(/\/$/, '')}/avatar/${c.email_md5}?s=40&d=${encodeURIComponent(barrageConfig.gravatarDefault || '')}`
        : '');
      // 正文：后端公开接口的字段是 content_html；兜底 content/text/body，避免个别返回命名差异导致空正文
      const rawBody = c.content_html || c.content || c.text || c.body || '';
      const bodyHtml = barrageBody(rawBody);
      barrage!.innerHTML =
        '<div class="barrage-item">' +
        '<button type="button" class="barrage-close" aria-label="关闭热评"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
        '<div class="barrage-user"><span class="barrage-avatar">' + (avatar ? `<img src="${avatar.replace(/"/g, '')}" alt="" />` : '') + '</span><span class="barrage-nick">' + String(nick).replace(/</g, '&lt;') + '</span>' + (c.is_admin_comment ? '<span class="barrage-master">博主</span>' : '') + '</div>' +
        '<div class="barrage-body">' + bodyHtml + '</div>' +
        '<div class="barrage-op"><button type="button" data-barrage-jump>查看评论 →</button></div>' +
        '</div>';
      barrage!.querySelector('.barrage-close')?.addEventListener('click', () => {
        state.isCommentBarrageVisible = false; persist(); barrage!.hidden = true;
        document.querySelectorAll<HTMLInputElement>('[data-feature="barrage"]').forEach((i) => { i.checked = false; });
      });
      // 跳到这条评论本身 #comment-{id}（AnheyuComments 已渲染该 id），没有则回退评论区顶部
      barrage!.querySelector('[data-barrage-jump]')?.addEventListener('click', () => {
        const id = c?.id ? `comment-${c.id}` : '';
        const target = (id ? document.getElementById(id) : null) ||
          currentAnchor || document.getElementById('post-comment');
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    window.setTimeout(fly, 1500);
    window.setInterval(() => { if (state.isCommentBarrageVisible && comments.length) fly(); }, 5000);
    window.addEventListener('scroll', () => {
      if (!currentAnchor) return;
      const rect = currentAnchor.getBoundingClientRect();
      barrage!.setAttribute('data-hidden', rect.top < window.innerHeight && rect.bottom > 0 ? 'true' : 'false');
    }, { passive: true });
    document.addEventListener('dock:barrage', (e: any) => { barrage!.hidden = !e.detail; });
    // 本模块只执行一次；弹幕层随页面重建，必须每次 page-load 重新取节点、重新定位评论锚点，
    // 并按新页 target_path 拉评论，否则操作的是旧节点、弹幕串页或残留。
    document.addEventListener('astro:page-load', refreshBarrage);
    refreshBarrage();
  }
})();
