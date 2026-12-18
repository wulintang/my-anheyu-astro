const DATA_URL = 'https://img.blog.dao.js.cn/mi.json';
const SKELETON_MS = 800;
const CONFIRM_KEY = 'mi-legal-confirmed-v1';

const SHORT_MAP: Record<string, string> = {
  'abcdefghijklmnopqrstuvwxyzzyxwvutsrqponmlkjihgfedcba.cn': 'a~zz~a.cn'
};

function toArr<T>(list: ArrayLike<T> | null | undefined): T[] {
  return Array.prototype.slice.call(list || []) as T[];
}

function esc(s: unknown): string {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function introHtml(txt: string): string {
  return esc(txt).replace(/『[^』]*』/g, (m) => '<code>' + m + '</code>');
}

function readConfirmed(): boolean {
  try { return localStorage.getItem(CONFIRM_KEY) === '1'; } catch { return false; }
}

function writeConfirmed(): void {
  try { localStorage.setItem(CONFIRM_KEY, '1'); } catch { }
}

function isMobileView(): boolean {
  return !!(window.matchMedia && window.matchMedia('(max-width:980px)').matches);
}

function skeletonCardsHtml(): string {
  const n = 16;
  const mob = isMobileView();
  let s = '';
  for (let i = 0; i < n; i++) {
    let cls = 'mi-card';
    let style = '';
    if (mob && i <= 4) {
      cls += ' is-visible';
      if (i === 2) cls += ' is-center';
      style = ' style="top:' + (i * 120) + 'px"';
    }
    s += '<div class="' + cls + '"' + style + '><div class="mi-collapsed"><div class="mi-icon"></div><div class="mi-name"><div class="mi-name-t"></div></div></div></div>';
  }
  return s;
}

function iconHtml(icon: string): string {
  return icon
    ? '<img class="mi-icon" src="' + esc(icon) + '" alt="" onerror="this.remove()">'
    : '<div class="mi-icon"></div>';
}

function buildGrid(arr: any[]): string {
  if (!arr || !arr.length) return '<div class="mi-empty">暂无域名数据</div>';
  return arr.map((it, idx) => {
    const full = String(it.site_name || '').trim();
    const link = String(it.link || '#');
    const desc = String(it.description || '');
    const icon = String(it.icon || '');
    const show = SHORT_MAP[full] || full;
    const nameT = '<div class="mi-name"><div class="mi-name-t" data-text="' + esc(show) + '">' + esc(show) + '</div></div>';
    return '<div class="mi-card' + (idx === 0 ? ' edge-left' : '') + '" data-index="' + idx + '" data-link="' + esc(link) + '" title="' + esc(full) + '">' +
      '<div class="mi-collapsed">' + iconHtml(icon) + nameT + '</div>' +
      '<div class="mi-expanded"><div class="mi-intro">' +
      '<div class="mi-linkbar" role="button" tabindex="0"><div class="mi-linkbar-t"></div><div class="mi-linkbar-arrow">→</div></div>' +
      '<div class="mi-intro-t">' + introHtml(desc) + '</div>' +
      '</div><div class="mi-domcard">' + iconHtml(icon) + nameT + '</div></div>' +
      '</div>';
  }).join('');
}

function mountGrid(wrap: HTMLElement, realGrid: HTMLElement): any {
  const grid = realGrid;
  const cards = toArr<HTMLElement>(grid.querySelectorAll('.mi-card'));
  const timers: number[] = [];
  let activeCard: HTMLElement | null = null;
  let wavePlaying = false;
  const NOTE = { suona: 0.28, bell: 0.28, key: 0.04, scale: 0.20, duang: 0.20, wave: 0.18 };
  const VISUAL_MIN = 120;
  const CHAR_GAP = 90;
  const SLOT_H = 120;
  let actx: AudioContext | null = null;
  let centerIndex = 2;
  let carouselShift = 0;
  let suppressClickUntil = 0;
  let mobileBound = false;
  let lastMobile = isMobile();
  let wheelTimer = 0;
  let unbindGesture: (() => void) | null = null;

  function later(fn: () => void, ms: number): number {
    const t = window.setTimeout(() => {
      const i = timers.indexOf(t);
      if (i >= 0) timers.splice(i, 1);
      fn();
    }, ms);
    timers.push(t);
    return t;
  }

  function clearTimers(): void {
    for (let i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers.length = 0;
  }

  function audioNow(): number { return actx ? actx.currentTime : 0; }
  function audioDurMs(sec: number): number { return Math.max((sec || 0) * 1000, VISUAL_MIN); }
  function charStep(sec: number): number { return audioDurMs(sec) + CHAR_GAP; }
  function scheduleAfter(endTime: number, fn: () => void): number {
    let d = (endTime - audioNow()) * 1000;
    if (d < 0) d = 0;
    return later(fn, d);
  }
  function ensureAudio(): AudioContext | null {
    if (!actx) {
      try { actx = new (window.AudioContext || (window as any).webkitAudioContext)(); }
      catch { actx = null; return null; }
    }
    return actx;
  }
  function audioOK(): boolean { return !!actx && actx.state === 'running'; }

  const FREQS: number[] = [];
  (() => {
    const n = cards.length;
    const lo = 330;
    const hi = 1100;
    for (let i = 0; i < n; i++) FREQS.push(lo * Math.pow(hi / lo, n > 1 ? i / (n - 1) : 0));
  })();
  function freqOf(i: number): number { return FREQS[i]; }

  function playSuona(freq: number, when: number, dur: number): number {
    if (!actx) return audioNow() + dur;
    const t0 = when;
    const osc = actx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.02, t0 + 0.04);
    osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.12);
    const lfo = actx.createOscillator();
    lfo.frequency.value = 6;
    const lfoGain = actx.createGain();
    lfoGain.gain.value = freq * 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const bp = actx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq * 3;
    bp.Q.value = 4;
    const hp = actx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 400;
    const g = actx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(1.0, t0 + 0.03);
    g.gain.setValueAtTime(1.0, t0 + dur - 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(bp);
    bp.connect(hp);
    hp.connect(g);
    g.connect(actx.destination);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(t0 + dur + 0.05);
    lfo.stop(t0 + dur + 0.05);
    return t0 + dur;
  }

  function playBellRand(): number {
    if (!audioOK() || !actx) return audioNow() + NOTE.bell;
    const t0 = actx.currentTime + 0.01;
    const base = 520 + Math.random() * 900;
    const o1 = actx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(base, t0);
    o1.frequency.exponentialRampToValueAtTime(base * 0.98, t0 + 0.18);
    const o2 = actx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(base * 2.01, t0);
    const g = actx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.4, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
    const g2 = actx.createGain();
    g2.gain.setValueAtTime(0, t0);
    g2.gain.linearRampToValueAtTime(0.12, t0 + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
    o1.connect(g);
    o2.connect(g2);
    g.connect(actx.destination);
    g2.connect(actx.destination);
    o1.start(t0);
    o2.start(t0);
    o1.stop(t0 + 0.32);
    o2.stop(t0 + 0.24);
    return t0 + 0.28;
  }

  function playKey(): number {
    if (!audioOK() || !actx) return audioNow() + NOTE.key;
    const t0 = actx.currentTime + 0.005;
    const o = actx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(2100 + Math.random() * 400, t0);
    const bp = actx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 1.2;
    const g = actx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.3, t0 + 0.001);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.03);
    o.connect(bp);
    bp.connect(g);
    g.connect(actx.destination);
    o.start(t0);
    o.stop(t0 + 0.04);
    return t0 + 0.04;
  }

  function playScale(i: number): number {
    if (!audioOK() || !actx) return audioNow() + NOTE.scale;
    const t0 = actx.currentTime + 0.005;
    const scale = [0, 2, 4, 5, 7, 9, 11];
    const deg = i % 14;
    const oct = Math.floor(deg / 7);
    const s = deg % 7;
    const freq = 261.63 * Math.pow(2, oct + scale[s] / 12);
    const o = actx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    const o2 = actx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g = actx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.32, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
    const g2 = actx.createGain();
    g2.gain.setValueAtTime(0, t0);
    g2.gain.linearRampToValueAtTime(0.12, t0 + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
    o.connect(g);
    o2.connect(g2);
    g.connect(actx.destination);
    g2.connect(actx.destination);
    o.start(t0);
    o2.start(t0);
    o.stop(t0 + 0.2);
    o2.stop(t0 + 0.2);
    return t0 + 0.2;
  }

  function playDuang(dur: number): number {
    const d = dur || NOTE.duang;
    if (!audioOK() || !actx) return audioNow() + d;
    const t0 = actx.currentTime + 0.01;
    const o = actx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(320, t0);
    o.frequency.exponentialRampToValueAtTime(170, t0 + d * 0.8);
    const o2 = actx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(470, t0);
    o2.frequency.exponentialRampToValueAtTime(240, t0 + d * 0.8);
    const g = actx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.7, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
    o.connect(g);
    o2.connect(g);
    g.connect(actx.destination);
    o.start(t0);
    o2.start(t0);
    o.stop(t0 + d + 0.05);
    o2.stop(t0 + d + 0.05);
    return t0 + d;
  }

  function pulse(c: HTMLElement): void {
    c.classList.remove('wave-pulse');
    void c.offsetWidth;
    c.classList.add('wave-pulse');
  }

  function playWaveWithAudio(): void {
    if (!cards.length) return;
    wavePlaying = true;
    const step = 90;
    const dur = NOTE.wave * 1000;
    const gap = NOTE.wave * 1000;
    const a = ensureAudio();
    if (a && a.state === 'suspended') void a.resume();
    const base = a ? a.currentTime + 0.05 : 0;
    const canAudio = !!a;
    cards.forEach((c, i) => {
      later(() => { pulse(c); }, i * step);
      if (canAudio) playSuona(freqOf(i), base + i * step / 1000, 0.18);
    });
    const wave1End = (cards.length - 1) * step + dur;
    for (let k = 0; k < cards.length; k++) {
      const idx = cards.length - 1 - k;
      const delay = wave1End + gap + idx * step;
      later(() => { pulse(cards[idx]); }, delay);
      if (canAudio) playSuona(freqOf(idx), base + delay / 1000, 0.18);
    }
    const totalMs = wave1End + gap + dur + 200;
    later(() => { wavePlaying = false; }, totalMs);
  }

  function isMobile(): boolean { return window.matchMedia('(max-width:980px)').matches; }

  function clearCard(c: HTMLElement): void {
    c.classList.remove('is-open', 'is-visible', 'is-center');
    c.style.top = '';
    c.style.transform = '';
    c.style.transition = '';
    const nt = c.querySelector<HTMLElement>('.mi-collapsed .mi-name-t');
    if (nt) {
      const o = nt.getAttribute('data-text');
      if (o !== null) nt.textContent = o;
      nt.classList.remove('jitter');
      nt.style.animation = '';
    }
    const w = c.closest<HTMLElement>('.mi-grid-wrap');
    if (w) {
      const f = w.querySelector('.mi-fly');
      if (f) f.remove();
    }
    const lt = c.querySelector<HTMLElement>('.mi-linkbar-t');
    if (lt) lt.innerHTML = '';
    const lb = c.querySelector<HTMLElement>('.mi-linkbar');
    if (lb) lb.classList.remove('flashing');
  }

  function resetAll(): void {
    grid.classList.remove('has-open');
    cards.forEach(clearCard);
    grid.style.gridTemplateColumns = isMobile() ? '' : 'repeat(' + cards.length + ',1fr)';
    activeCard = null;
    if (isMobile()) renderCarousel();
  }

  function openMobile(card: HTMLElement): void {
    resetAll();
    activeCard = card;
    grid.classList.add('has-open');
    card.classList.add('is-open');
    card.style.top = '';
    card.style.transform = '';
    card.style.transition = '';
    const linkbarT = card.querySelector<HTMLElement>('.mi-linkbar-t');
    if (linkbarT) {
      linkbarT.style.justifyContent = '';
      linkbarT.innerHTML = '';
      const s = document.createElement('span');
      s.className = 'ch';
      s.textContent = card.getAttribute('title') || '';
      linkbarT.appendChild(s);
      linkbarT.style.justifyContent = 'flex-end';
    }
    if (isMobile()) renderCarousel();
  }

  function relOf(idx: number): number {
    const n = cards.length;
    let d = idx - centerIndex;
    d = ((d % n) + n) % n;
    if (d > n / 2) d -= n;
    return d;
  }

  function renderCarousel(): void {
    if (activeCard) {
      cards.forEach((c) => {
        if (c !== activeCard) {
          c.classList.remove('is-visible', 'is-center');
          c.style.top = '';
          c.style.transform = '';
        }
      });
      return;
    }
    cards.forEach((c) => {
      const rel = relOf(+c.getAttribute('data-index'));
      if (rel >= -3 && rel <= 3) {
        c.classList.add('is-visible');
        c.style.top = (240 + rel * SLOT_H) + 'px';
        c.style.transform = 'translateY(' + (-carouselShift) + 'px)';
        c.classList.toggle('is-center', rel === 0);
      } else {
        c.classList.remove('is-visible', 'is-center');
        c.style.top = '';
        c.style.transform = '';
      }
    });
  }

  function setInstant(on: boolean): void {
    cards.forEach((c) => { c.style.transition = on ? 'none' : ''; });
  }

  function reanchor(): void {
    const n = cards.length;
    while (carouselShift >= SLOT_H) {
      carouselShift -= SLOT_H;
      centerIndex = (((centerIndex + 1) % n) + n) % n;
    }
    while (carouselShift <= 0 - SLOT_H) {
      carouselShift += SLOT_H;
      centerIndex = (((centerIndex - 1) % n) + n) % n;
    }
  }

  function snapCarousel(vel: number): void {
    const n = cards.length;
    let k = Math.round((carouselShift + (vel || 0) * 100) / SLOT_H);
    if (k > 2) k = 2;
    if (k < -2) k = -2;
    centerIndex = (((centerIndex + k) % n) + n) % n;
    carouselShift -= k * SLOT_H;
    setInstant(true);
    renderCarousel();
    void grid.offsetWidth;
    setInstant(false);
    carouselShift = 0;
    renderCarousel();
  }

  function bindCarouselGestures(): () => void {
    let dragging = false;
    let startY = 0;
    let startShift = 0;
    let lastY = 0;
    let lastT = 0;
    let velShift = 0;
    let movedPx = 0;
    let pid: number | null = null;

    function begin(y: number): boolean {
      if (activeCard) return false;
      dragging = true;
      startY = y;
      lastY = y;
      lastT = Date.now();
      velShift = 0;
      movedPx = 0;
      startShift = carouselShift;
      setInstant(true);
      return true;
    }
    function moveTo(y: number): void {
      if (!dragging) return;
      const now = Date.now();
      const dt = now - lastT;
      if (dt > 0) {
        velShift = 0 - ((y - lastY) / dt);
        if (velShift > 1.5) velShift = 1.5;
        if (velShift < -1.5) velShift = -1.5;
      }
      lastY = y;
      lastT = now;
      movedPx = Math.abs(y - startY);
      carouselShift = startShift + (startY - y);
      reanchor();
      renderCarousel();
    }
    function end(): void {
      if (!dragging) return;
      dragging = false;
      if (movedPx > 10) suppressClickUntil = Date.now() + 350;
      snapCarousel(velShift);
    }
    function onDown(e: PointerEvent): void {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!begin(e.clientY)) return;
      pid = e.pointerId;
      try { grid.setPointerCapture(e.pointerId); } catch { }
    }
    function onMove(e: PointerEvent): void {
      if (pid !== null && e.pointerId !== pid) return;
      moveTo(e.clientY);
    }
    function onUp(): void { pid = null; end(); }
    function onCancel(): void { pid = null; end(); }
    function onTouchStart(e: TouchEvent): void {
      if (!e.touches.length) return;
      begin(e.touches[0].clientY);
    }
    function onTouchMove(e: TouchEvent): void {
      if (!e.touches.length) return;
      moveTo(e.touches[0].clientY);
      if (e.cancelable) e.preventDefault();
    }
    function onTouchEnd(): void { end(); }
    function onWheel(e: WheelEvent): void {
      if (activeCard) return;
      const ovl = wrap.querySelector<HTMLElement>('[data-mi-overlay]');
      if (ovl && ovl.style.display !== 'none') return;
      let d = e.deltaY || 0;
      if (!d) return;
      if (e.cancelable) e.preventDefault();
      if (e.deltaMode === 1) d *= 16;
      else if (e.deltaMode === 2) d *= window.innerHeight;
      carouselShift += d;
      reanchor();
      setInstant(true);
      renderCarousel();
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => { snapCarousel(0); }, 120);
    }
    if (window.PointerEvent) {
      grid.addEventListener('pointerdown', onDown);
      grid.addEventListener('pointermove', onMove);
      grid.addEventListener('pointerup', onUp);
      grid.addEventListener('pointercancel', onCancel);
    } else {
      grid.addEventListener('touchstart', onTouchStart, { passive: true });
      grid.addEventListener('touchmove', onTouchMove, { passive: false });
      grid.addEventListener('touchend', onTouchEnd, { passive: true });
      grid.addEventListener('touchcancel', onTouchEnd, { passive: true });
    }
    wrap.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      if (window.PointerEvent) {
        grid.removeEventListener('pointerdown', onDown);
        grid.removeEventListener('pointermove', onMove);
        grid.removeEventListener('pointerup', onUp);
        grid.removeEventListener('pointercancel', onCancel);
      } else {
        grid.removeEventListener('touchstart', onTouchStart);
        grid.removeEventListener('touchmove', onTouchMove);
        grid.removeEventListener('touchend', onTouchEnd);
        grid.removeEventListener('touchcancel', onTouchEnd);
      }
      wrap.removeEventListener('wheel', onWheel);
    };
  }

  function openAfterMove(card: HTMLElement): void {
    let done = false;
    function fire(): void {
      if (done) return;
      done = true;
      card.removeEventListener('transitionend', onEnd);
      later(() => { openMobile(card); }, 200);
    }
    function onEnd(e: TransitionEvent): void {
      if (e.propertyName !== 'top') return;
      fire();
    }
    card.addEventListener('transitionend', onEnd);
    later(fire, 700);
  }

  function enterMobile(): void {
    resetAll();
    const overlay = wrap.querySelector<HTMLElement>('[data-mi-overlay]');
    if (overlay) overlay.style.display = 'none';
    centerIndex = 2;
    carouselShift = 0;
    cards.forEach((c) => { c.style.transition = 'none'; });
    renderCarousel();
    void grid.offsetWidth;
    cards.forEach((c) => { c.style.transition = ''; });
    if (mobileBound) return;
    mobileBound = true;
    unbindGesture = bindCarouselGestures();
  }

  function exitMobile(): void {
    if (unbindGesture) { unbindGesture(); unbindGesture = null; }
    mobileBound = false;
    grid.classList.remove('has-open');
    cards.forEach(clearCard);
    carouselShift = 0;
    grid.style.gridTemplateColumns = 'repeat(' + cards.length + ',1fr)';
    activeCard = null;
    ensureAudio();
    if (actx && actx.state === 'suspended') void actx.resume();
    if (!wavePlaying) playWaveWithAudio();
  }

  function runAnimation(card: HTMLElement): void {
    ensureAudio();
    if (actx && actx.state === 'suspended') void actx.resume();
    const nameT = card.querySelector<HTMLElement>('.mi-collapsed .mi-name-t');
    if (!nameT) return;
    const idx = +card.getAttribute('data-index');
    const suonaEnd = audioOK() && actx
      ? playSuona(freqOf(idx), actx.currentTime + 0.02, NOTE.suona)
      : audioNow() + NOTE.suona;
    void suonaEnd;
    const full = card.getAttribute('title') || '';
    const text = SHORT_MAP[full] || nameT.getAttribute('data-text') || full;
    const chars = text.split('');
    const n = chars.length;
    nameT.innerHTML = '';
    chars.forEach((c) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.textContent = c;
      nameT.appendChild(s);
    });
    const clickDur = 0.8;
    nameT.style.animation = 'jitter ' + clickDur + 's ease-in-out';
    nameT.classList.add('jitter');
    const bellN = Math.min(n, 12);
    for (let i = 0; i < bellN; i++) {
      later(() => { if (card !== activeCard) return; playBellRand(); }, i * (clickDur * 1000 / bellN) + 20);
    }
    scheduleAfter(audioNow() + clickDur, () => {
      if (card !== activeCard) return;
      nameT.classList.remove('jitter');
      nameT.style.animation = '';
      step2(card);
    });
  }

  function step2(card: HTMLElement): void {
    const nameT = card.querySelector<HTMLElement>('.mi-collapsed .mi-name-t');
    if (!nameT) return;
    const w = card.closest<HTMLElement>('.mi-grid-wrap');
    if (!w) return;
    const full = card.getAttribute('title') || '';
    const chars = full.split('');
    const n = chars.length;
    if (!n) return;
    const fly = document.createElement('div');
    fly.className = 'mi-fly';
    w.appendChild(fly);
    const wr = w.getBoundingClientRect();
    const cx = wr.left + wr.width / 2;
    const cy = wr.top + wr.height / 2;
    const charW = 22;
    const totalW = n * charW;
    const startX = cx - totalW / 2;
    const spans: HTMLElement[] = [];
    chars.forEach((c) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.textContent = c;
      fly.appendChild(s);
      spans.push(s);
    });
    nameT.innerHTML = '';
    const tdur = audioDurMs(NOTE.key);
    spans.forEach((span, i) => {
      const ox = cx - (totalW / 2) + i * charW;
      const oy = cy - 11;
      span.style.writingMode = 'horizontal-tb';
      span.style.position = 'absolute';
      span.style.left = '0';
      span.style.top = '0';
      const tx = startX + i * charW;
      const ty = cy - 11;
      const dx0 = ox - wr.left;
      const dy0 = oy - wr.top;
      const dx1 = tx - wr.left;
      const dy1 = ty - wr.top;
      const rot = (Math.random() - 0.5) * 30;
      const scl = 0.7 + Math.random() * 0.5;
      span.style.transition = 'none';
      span.style.transform = 'translate(' + dx0 + 'px,' + dy0 + 'px)';
      void span.offsetWidth;
      if (audioOK()) playKey();
      span.style.transition = 'transform ' + tdur + 'ms cubic-bezier(.4,.0,.2,1)';
      span.style.transform = 'translate(' + dx1 + 'px, ' + dy1 + 'px) rotate(' + rot + 'deg) scale(' + scl + ')';
    });
    later(() => { if (card !== activeCard) return; step3(card); }, tdur + 40);
  }

  function step3(card: HTMLElement): void {
    const w = card.closest<HTMLElement>('.mi-grid-wrap');
    const fly = w ? w.querySelector<HTMLElement>('.mi-fly') : null;
    if (!fly) return;
    const spans = toArr<HTMLElement>(fly.querySelectorAll('.ch'));
    const n = spans.length;
    const sdur = audioDurMs(NOTE.scale);
    const per = 60;
    spans.forEach((span, i) => {
      later(() => {
        if (card !== activeCard) return;
        if (audioOK()) playScale(i);
        const m = span.style.transform.match(/translate\(([^,]+),\s*([^)]+)\)/);
        if (m) {
          span.style.transition = 'transform ' + sdur + 'ms cubic-bezier(.4,.0,.2,1)';
          span.style.transform = 'translate(' + m[1] + ',' + m[2] + ') rotate(0deg) scale(1)';
        }
      }, i * per);
    });
    later(() => { if (card !== activeCard) return; step4(card); }, n * per + 220);
  }

  function step4(card: HTMLElement): void {
    card.classList.add('is-open');
    const idx = +card.getAttribute('data-index');
    const cols: string[] = [];
    for (let i = 0; i < cards.length; i++) cols.push(i === idx ? 'auto' : '1fr');
    grid.style.gridTemplateColumns = cols.join(' ');
    later(() => { if (card !== activeCard) return; step5(card); }, 220);
  }

  function step5(card: HTMLElement): void {
    const w = card.closest<HTMLElement>('.mi-grid-wrap');
    const fly = w ? w.querySelector<HTMLElement>('.mi-fly') : null;
    const linkbarT = card.querySelector<HTMLElement>('.mi-linkbar-t');
    if (!fly || !linkbarT) return step6(card);
    typeIntoLinkbar(card);
    const wr = w.getBoundingClientRect();
    const lbRect = linkbarT.getBoundingClientRect();
    const spans = toArr<HTMLElement>(fly.querySelectorAll('.ch'));
    const n = spans.length;
    if (!n) return;
    const lbX = lbRect.left - wr.left;
    const lbY = lbRect.top - wr.top;
    const charW = 9;
    fly.style.transition = 'background 400ms ease, border-color 400ms ease, opacity 300ms ease';
    later(() => { fly.style.background = 'transparent'; fly.style.borderColor = 'transparent'; }, 120);
    const isLong = !!SHORT_MAP[card.getAttribute('title') || ''];
    const flyStagger = isLong ? 10 : charStep(NOTE.key);
    const flyDurMs = isLong ? 70 : charStep(NOTE.key);
    spans.forEach((span, i) => {
      if (card !== activeCard) return;
      const rect = span.getBoundingClientRect();
      const curX = rect.left - wr.left;
      const curY = rect.top - wr.top;
      const dx = (lbX + i * charW) - curX;
      const dy = lbY - curY;
      later(() => {
        if (card !== activeCard) return;
        span.style.transition = 'transform ' + flyDurMs + 'ms cubic-bezier(.4,.0,.2,1), opacity ' + flyDurMs + 'ms ease';
        span.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
        span.style.opacity = '0';
        later(() => { if (card !== activeCard) return; span.remove(); }, flyDurMs);
        if (i === n - 1) later(() => {
          if (card !== activeCard) return;
          fly.style.opacity = '0';
          later(() => { if (card !== activeCard) return; fly.remove(); }, 300);
        }, flyDurMs + 60);
      }, i * flyStagger);
    });
  }

  function typeIntoLinkbar(card: HTMLElement): void {
    const linkbarT = card.querySelector<HTMLElement>('.mi-linkbar-t');
    if (!linkbarT) return step6(card);
    const lbParent = linkbarT.parentElement as HTMLElement | null;
    const lbArrow = lbParent ? lbParent.querySelector<HTMLElement>('.mi-linkbar-arrow') : null;
    const boundW = lbParent
      ? (lbParent.clientWidth - (lbArrow ? lbArrow.offsetWidth : 0) - 8)
      : linkbarT.clientWidth;
    const full = card.getAttribute('title') || '';
    const chars = full.split('');
    const n = chars.length;
    if (!n) { step6(card); return; }
    let lp = 0;
    const isLong = !!SHORT_MAP[full];
    const typeStagger = isLong ? 40 : charStep(NOTE.key);
    chars.forEach((c, i) => {
      later(() => {
        if (card !== activeCard) return;
        const s = document.createElement('span');
        s.className = 'ch';
        s.textContent = c;
        linkbarT.appendChild(s);
        s.style.opacity = '0';
        void s.offsetWidth;
        s.style.transition = 'opacity 250ms ease';
        s.style.opacity = '1';
        if (audioOK()) playKey();
        linkbarT.style.justifyContent = 'flex-end';
        let guard = 0;
        while (linkbarT.scrollWidth > boundW + 1 && lp < linkbarT.children.length) {
          if (++guard > 5000) break;
          (linkbarT.children[lp] as HTMLElement).style.display = 'none';
          lp++;
        }
        if (i === n - 1) later(() => { if (card !== activeCard) return; step6(card); }, 300);
      }, i * typeStagger);
    });
  }

  function step6(card: HTMLElement): void {
    const w = card.closest<HTMLElement>('.mi-grid-wrap');
    const fly = w ? w.querySelector<HTMLElement>('.mi-fly') : null;
    if (fly) {
      fly.style.transition = 'background 400ms ease, border-color 400ms ease, opacity 300ms ease';
      fly.style.background = 'transparent';
      fly.style.borderColor = 'transparent';
      fly.style.opacity = '0';
      later(() => { if (fly.parentNode) fly.remove(); }, 300);
    }
    const linkbar = card.querySelector<HTMLElement>('.mi-linkbar');
    if (linkbar) {
      linkbar.classList.add('flashing');
      const nameT2 = card.querySelector<HTMLElement>('.mi-collapsed .mi-name-t');
      const full2 = card.getAttribute('title') || '';
      const short2 = SHORT_MAP[full2];
      const linkbarT2 = card.querySelector<HTMLElement>('.mi-linkbar-t');
      if (nameT2 && linkbarT2 && short2) {
        linkbarT2.style.justifyContent = '';
        linkbarT2.innerHTML = '';
        const sShort = document.createElement('span');
        sShort.textContent = short2;
        sShort.style.transition = 'opacity 300ms ease';
        sShort.style.opacity = '0';
        linkbarT2.appendChild(sShort);
        requestAnimationFrame(() => { sShort.style.opacity = '1'; });
      }
      if (audioOK()) {
        scheduleAfter(audioNow() + 0.45, () => { if (!card.classList.contains('is-open')) return; playDuang(0.18); });
        scheduleAfter(audioNow() + 0.90, () => { if (!card.classList.contains('is-open')) return; playDuang(0.18); });
        scheduleAfter(audioNow() + 1.35, () => { if (!card.classList.contains('is-open')) return; playDuang(0.60); });
      }
      later(() => { if (card !== activeCard) return; linkbar.classList.remove('flashing'); }, 1800);
    }
    activeCard = null;
  }

  function onGridClick(e: MouseEvent): void {
    if (suppressClickUntil && Date.now() < suppressClickUntil) { suppressClickUntil = 0; return; }
    if (wavePlaying) return;
    const t = e.target as HTMLElement | null;
    if (!t || !t.closest) return;
    const linkbar = t.closest<HTMLElement>('.mi-linkbar');
    if (linkbar) {
      e.stopPropagation();
      const lc = linkbar.closest<HTMLElement>('.mi-card');
      const link = lc ? lc.getAttribute('data-link') : null;
      if (link && link !== '#') window.open(link, '_blank', 'noopener,noreferrer');
      return;
    }
    let card = t.closest<HTMLElement>('.mi-card');
    if (!card && (e.clientX || e.clientY)) {
      const hit = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      card = hit ? hit.closest<HTMLElement>('.mi-card') : null;
    }
    if (!card) return;
    if (isMobile()) {
      e.stopPropagation();
      if (card.classList.contains('is-open')) { resetAll(); return; }
      const idx = +card.getAttribute('data-index');
      if (idx === centerIndex) { openMobile(card); return; }
      centerIndex = idx;
      renderCarousel();
      openAfterMove(card);
      return;
    }
    if (card.classList.contains('is-open')) { resetAll(); return; }
    resetAll();
    activeCard = card;
    runAnimation(card);
  }

  function onDocClick(e: MouseEvent): void {
    const t = e.target as HTMLElement | null;
    if (t && t.closest && t.closest('.mi-grid')) return;
    if (document.querySelector('.mi-card.is-open')) resetAll();
  }

  function onResize(): void {
    const m = isMobile();
    if (m === lastMobile) { if (m) renderCarousel(); return; }
    lastMobile = m;
    if (m) enterMobile(); else exitMobile();
  }

  grid.addEventListener('click', onGridClick);
  document.addEventListener('click', onDocClick);
  window.addEventListener('resize', onResize);

  if (isMobile()) enterMobile();
  else grid.style.gridTemplateColumns = 'repeat(' + cards.length + ',1fr)';

  return {
    playWaveWithAudio,
    destroy: () => {
      clearTimers();
      clearTimeout(wheelTimer);
      grid.removeEventListener('click', onGridClick);
      document.removeEventListener('click', onDocClick);
      window.removeEventListener('resize', onResize);
      if (unbindGesture) unbindGesture();
      if (actx) { try { void actx.close(); } catch { } actx = null; }
    }
  };
}

let gridApi: any = null;
let cleanups: Array<() => void> = [];
let mountTimers: number[] = [];
let skeletonFinished = false;
let confirmedPending = false;
let dataStarted = false;

function trackTimer(fn: () => void, ms: number): void {
  const t = window.setTimeout(() => {
    const i = mountTimers.indexOf(t);
    if (i >= 0) mountTimers.splice(i, 1);
    fn();
  }, ms);
  mountTimers.push(t);
}

function dismissSkeleton(wrap: HTMLElement | null): void {
  const sk = wrap ? wrap.querySelector<HTMLElement>('.mi-skeleton-grid') : null;
  if (!sk || !sk.isConnected) return;
  const shownAt = (sk as any)._shownAt || Date.now();
  const wait = Math.max(0, SKELETON_MS - (Date.now() - shownAt));
  trackTimer(() => {
    if (!sk.isConnected) return;
    sk.style.opacity = '0';
    trackTimer(() => { if (sk.parentNode) sk.parentNode.removeChild(sk); }, 340);
  }, wait);
}

function loadData(wrap: HTMLElement, realGrid: HTMLElement, articleSection: HTMLElement, autoEffects: boolean): void {
  fetch(DATA_URL, { mode: 'cors', cache: 'no-store' })
    .then((r) => r.json())
    .then((arr) => {
      if (!articleSection.isConnected) return;
      if (!arr || !arr.length) {
        realGrid.innerHTML = '<div class="mi-empty">暂无域名数据</div>';
        return;
      }
      realGrid.innerHTML = buildGrid(arr);
      articleSection.classList.add('loaded');
      gridApi = mountGrid(wrap, realGrid);
      if (autoEffects && gridApi && !isMobileView()) gridApi.playWaveWithAudio();
      dismissSkeleton(wrap);
    })
    .catch(() => {
      if (!articleSection.isConnected) return;
      realGrid.innerHTML = '<div class="mi-error">米表数据加载失败，请稍后刷新页面</div>';
      articleSection.classList.add('loaded');
      dismissSkeleton(wrap);
    });
}

function doLoad(wrap: HTMLElement, realGrid: HTMLElement, articleSection: HTMLElement): void {
  if (dataStarted) return;
  dataStarted = true;
  const overlay = wrap.querySelector<HTMLElement>('[data-mi-overlay]');
  if (overlay) overlay.style.display = 'none';
  loadData(wrap, realGrid, articleSection, true);
}

function confirmAndLoad(wrap: HTMLElement): void {
  if (confirmedPending) return;
  confirmedPending = true;
  writeConfirmed();
  if (skeletonFinished) {
    const gridEl = wrap.querySelector<HTMLElement>('[data-mi-grid]');
    const root = wrap.closest<HTMLElement>('[data-mi-root]');
    const secEl = root?.querySelector<HTMLElement>('[data-mi-article-section]');
    if (gridEl && secEl) doLoad(wrap, gridEl, secEl);
  }
}

function bindEarlyGestures(): void {
  const GESTURE_EVENTS = ['mousedown', 'touchstart', 'contextmenu', 'wheel', 'keydown'];
  function gestureHandler(e: Event): void {
    if (skeletonFinished) return;
    if (e.type === 'wheel' && e.cancelable) e.preventDefault();
    const root = document.querySelector<HTMLElement>('[data-mi-root]');
    if (root) confirmAndLoad(root.querySelector<HTMLElement>('[data-mi-grid-wrap]') as HTMLElement);
  }
  GESTURE_EVENTS.forEach((ev) => {
    document.addEventListener(ev, gestureHandler, ev === 'wheel' ? { passive: false } : false);
    cleanups.push(() => document.removeEventListener(ev, gestureHandler, ev === 'wheel' ? { passive: false } : false));
  });
}

function skeletonDone(wrap: HTMLElement, articleSection: HTMLElement): void {
  if (!wrap.isConnected) return;
  skeletonFinished = true;
  dismissSkeleton(wrap);
  const artSk = articleSection.querySelector<HTMLElement>('[data-mi-article-skeleton]');
  if (artSk) {
    artSk.style.opacity = '0';
    trackTimer(() => { if (artSk.parentNode) artSk.parentNode.removeChild(artSk); }, 340);
  }
  if (readConfirmed() || confirmedPending || isMobileView()) {
    const gridEl = wrap.querySelector<HTMLElement>('[data-mi-grid]');
    if (gridEl) doLoad(wrap, gridEl, articleSection);
  } else {
    showOverlay(wrap);
  }
}

function showOverlay(wrap: HTMLElement): void {
  const overlay = document.createElement('div');
  overlay.className = 'mi-overlay';
  overlay.setAttribute('data-mi-overlay', '');
  overlay.innerHTML =
    '<div class="mi-overlay-box">' +
    '<div class="mi-overlay-text">是否加载完整的懋和道人米表列表</div>' +
    '<div class="mi-overlay-btns"><button class="mi-btn-yes" type="button" data-mi-yes>是</button>' +
    '<button class="mi-btn-no" type="button" data-mi-no>否</button></div></div>';
  wrap.appendChild(overlay);

  const btnYes = overlay.querySelector<HTMLElement>('[data-mi-yes]');
  const btnNo = overlay.querySelector<HTMLElement>('[data-mi-no]');
  if (btnYes) btnYes.addEventListener('click', () => confirmAndLoad(wrap));
  if (btnNo) {
    btnNo.addEventListener('click', () => {
      if (confirmedPending) return;
      const txt = overlay.querySelector<HTMLElement>('.mi-overlay-text');
      const btns = overlay.querySelector<HTMLElement>('.mi-overlay-btns');
      if (txt) txt.textContent = '这位道友你好，其实这个“否”在道家念 pi，所以否就是是，我就继续加载列表了。';
      if (btns) btns.style.display = 'none';
      trackTimer(() => confirmAndLoad(wrap), 4000);
    });
  }

  const GESTURE_EVENTS = ['mousedown', 'touchstart', 'contextmenu', 'wheel', 'keydown'];
  function gestureHandler(e: Event): void {
    if (!overlay.isConnected || overlay.style.display === 'none') return;
    const t = e.target as HTMLElement | null;
    if (t && t.closest && t.closest('[data-mi-yes], [data-mi-no]')) return;
    if (e.type === 'wheel' && e.cancelable) e.preventDefault();
    confirmAndLoad(wrap);
  }
  GESTURE_EVENTS.forEach((ev) => {
    document.addEventListener(ev, gestureHandler, ev === 'wheel' ? { passive: false } : false);
    cleanups.push(() => document.removeEventListener(ev, gestureHandler, ev === 'wheel' ? { passive: false } : false));
  });
}

function teardown(): void {
  mountTimers.forEach(clearTimeout);
  mountTimers = [];
  if (gridApi) { gridApi.destroy(); gridApi = null; }
  cleanups.forEach((fn) => fn());
  cleanups = [];
  skeletonFinished = false;
  confirmedPending = false;
  dataStarted = false;
}

function setup(): void {
  const root = document.querySelector<HTMLElement>('[data-mi-root]');
  if (!root) return;
  teardown();
  const wrap = root.querySelector<HTMLElement>('[data-mi-grid-wrap]');
  const skeleton = root.querySelector<HTMLElement>('[data-mi-skeleton]');
  const realGrid = root.querySelector<HTMLElement>('[data-mi-grid]');
  const articleSection = root.querySelector<HTMLElement>('[data-mi-article-section]');
  if (!wrap || !skeleton || !realGrid || !articleSection) return;

  skeleton.innerHTML = skeletonCardsHtml();
  (skeleton as any)._shownAt = Date.now();
  realGrid.innerHTML = '';
  articleSection.classList.remove('loaded');

  bindEarlyGestures();
  trackTimer(() => skeletonDone(wrap, articleSection), SKELETON_MS);
}

document.addEventListener('astro:page-load', setup);
document.addEventListener('astro:before-swap', teardown);
