import { createWeatherEffect, weatherStateFromNow, type WeatherEffectController } from './weather-effect';

type Row = [number, string, string, number];

const KEYS = ['temp', 'wd', 'ws', 'aqi', 'vis', 'hum', 'cloud', 'precip'] as const;
type Key = typeof KEYS[number];
type Values = Record<Key, number>;

function defaultsFor(family: string, lv: number): Values {
  switch (family) {
    case 'clear': return { temp: 24, wd: 90, ws: 2, aqi: 35, vis: 26, hum: 40, cloud: 5, precip: 0 };
    case 'partly': return { temp: 21, wd: 90, ws: 2, aqi: 42, vis: 22, hum: 50, cloud: lv > 1 ? 40 : 22, precip: 0 };
    case 'overcast': return { temp: 15, wd: 90, ws: 2, aqi: 58, vis: 14, hum: 68, cloud: 96, precip: 0 };
    case 'shower': return { temp: 20, wd: 90, ws: 3, aqi: 28, vis: 9, hum: 80, cloud: 70, precip: Math.round(lv * 2 * 10) / 10 };
    case 'thunder': return { temp: 12, wd: 90, ws: lv > 2 ? 5 : 4, aqi: 32, vis: 5, hum: 86, cloud: 92, precip: Math.round(lv * 5 * 10) / 10 };
    case 'rain': {
      const v = Math.min(6, lv);
      return {
        temp: Math.max(8, Math.round(20 - v * 1.6)),
        wd: 90,
        ws: Math.min(6, Math.round(v) + 1),
        aqi: 24,
        vis: Math.round(Math.min(12, Math.max(0.6, 9.5 / Math.max(0.5, v))) * 100) / 100,
        hum: 90,
        cloud: 90,
        precip: v <= 1 ? 1.2 : Math.round(v * v * 1.05 * 10) / 10
      };
    }
    case 'sleet': return { temp: -1, wd: 90, ws: 2, aqi: 28, vis: 3.5, hum: 88, cloud: 88, precip: Math.round(lv * 2 * 10) / 10 };
    case 'snow': {
      const v = Math.min(6, lv);
      return {
        temp: Math.round(-v * 1.5 - 1),
        wd: 90,
        ws: Math.min(5, Math.round(v) + 1),
        aqi: 26,
        vis: Math.round(Math.min(8, Math.max(0.8, 6 / Math.max(0.5, v))) * 100) / 100,
        hum: 82,
        cloud: 88,
        precip: Math.round(v * 1.2 * 10) / 10
      };
    }
    case 'fog': {
      const v = Math.max(1, lv);
      return {
        temp: 6,
        wd: 90,
        ws: 1,
        aqi: Math.min(500, Math.round(v * 55)),
        vis: Math.round(Math.min(6, Math.max(0.05, 4.5 / Math.pow(v, 2.2))) * 100) / 100,
        hum: 96,
        cloud: 60,
        precip: 0
      };
    }
    case 'haze': {
      const v = Math.max(1, lv);
      return {
        temp: 9,
        wd: 90,
        ws: 1,
        aqi: Math.min(500, Math.round(v * 65)),
        vis: Math.round(Math.min(8, Math.max(0.6, 13 / Math.pow(v, 1.7))) * 100) / 100,
        hum: 60,
        cloud: 45,
        precip: 0
      };
    }
    case 'sand': {
      const v = Math.max(1, lv);
      return {
        temp: 16,
        wd: 270,
        ws: Math.min(10, Math.round(v) + 1),
        aqi: Math.min(500, Math.round(v * 80)),
        vis: Math.round(Math.min(4, Math.max(0.25, 3 / Math.pow(v, 1.5))) * 100) / 100,
        hum: 28,
        cloud: Math.round(35 + v * 5),
        precip: 0
      };
    }
    case 'hot': return { temp: 36, wd: 90, ws: 1, aqi: 70, vis: 22, hum: 30, cloud: 3, precip: 0 };
    case 'cold': return { temp: -12, wd: 90, ws: 2, aqi: 40, vis: 20, hum: 45, cloud: 5, precip: 0 };
    default: return { temp: 18, wd: 90, ws: 1, aqi: 80, vis: 12, hum: 55, cloud: 70, precip: 0 };
  }
}

const WIND_DIRS: Array<[number, string]> = [
  [0, '北'], [45, '东北'], [90, '东'], [135, '东南'],
  [180, '南'], [225, '西南'], [270, '西'], [315, '西北']
];

function degreeToChinese(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  let best = WIND_DIRS[0];
  let diff = 360;
  for (const row of WIND_DIRS) {
    let delta = Math.abs(d - row[0]);
    if (delta > 180) delta = 360 - delta;
    if (delta < diff) {
      diff = delta;
      best = row;
    }
  }
  return best[1] + '风';
}

const MIN_COVER: Record<string, number> = {
  clear: 0.04, partly: 0.26, overcast: 0.94, shower: 0.62, thunder: 0.88, rain: 0.86, sleet: 0.86,
  snow: 0.86, fog: 0.55, haze: 0.45, sand: 0.3, hot: 0.03, cold: 0.06, unknown: 0.62
};
const SUN_BASE: Record<string, number> = {
  clear: 1, partly: 0.85, overcast: 0.16, shower: 0.45, thunder: 0.08, rain: 0.04,
  sleet: 0.05, snow: 0.1, fog: 0.22, haze: 0.36, sand: 0.25, hot: 1, cold: 1, unknown: 0.18
};

function bound(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

interface Diag {
  night: boolean;
  nightSrc: string;
  nightCode: boolean;
  cover: number;
  sunA: number;
  dens: number;
  rainN: number;
  snowN: number;
  hailN: number;
  cloudN: number;
}

function diagnose(host: HTMLElement, code: number, fam: string, lv: number, s: ReturnType<typeof weatherStateFromNow>): Diag {
  const root = document.documentElement;
  const nightCode = (code >= 150 && code <= 153) || code === 350 || code === 351 || code === 456 || code === 457;
  let night = nightCode;
  let nightSrc = nightCode ? 'icon 夜间码' : '';
  if (!nightCode) {
    if (root.classList.contains('dark')) {
      night = true;
      nightSrc = '.dark class';
    } else {
      let mode: string | null = null;
      try { mode = localStorage.getItem('color-mode'); } catch { mode = null; }
      if (mode === 'dark') {
        night = true;
        nightSrc = 'color-mode=dark';
      } else if (mode === 'light') {
        night = false;
        nightSrc = 'color-mode=light';
      } else {
        const dt = new Date();
        const mins = dt.getHours() * 60 + dt.getMinutes();
        night = mins >= 18 * 60 || mins < 6 * 60;
        nightSrc = '本地时间 ' + String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
      }
    }
  }
  const cover = Math.max(bound(s.cloud / 100, 0, 1), MIN_COVER[fam] ?? 0.4);
  const aqiAmt = s.aqi <= 50 ? 0 : s.aqi <= 100 ? 0.07 : s.aqi <= 150 ? 0.16 : s.aqi <= 200 ? 0.26 : s.aqi <= 300 ? 0.38 : 0.52;
  const visMist = bound((10 - s.vis) / 10, 0, 1);
  const fogAmt = bound(visMist * 0.92, 0, 1);
  const hazeAmt = bound(aqiAmt * 0.85, 0, 1);
  const sunBaseA = (SUN_BASE[fam] ?? 0.18)
    * bound(1 - cover * 0.8, 0, 1)
    * bound(1 - hazeAmt * 0.85, 0, 1)
    * bound(1 - fogAmt * 0.9, 0, 1)
    * bound(1 - aqiAmt * 0.55, 0, 1);
  const cs = getComputedStyle(host);
  const ew = host.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
  const eh = host.clientHeight - parseFloat(cs.paddingTop || '0') - parseFloat(cs.paddingBottom || '0');
  const dens = bound((ew * eh) / (520 * 216), 0.4, 2.4);
  const rainAmt = fam === 'shower' ? 0.55 + lv * 0.35 : fam === 'thunder' ? 1 + lv * 0.55 : fam === 'rain' ? lv : fam === 'sleet' ? 0.6 * lv : 0;
  const snowAmt = fam === 'snow' ? lv : fam === 'sleet' ? 0.75 * lv : 0;
  const pm = bound(s.precip, 0, 40);
  const rainN = rainAmt > 0 ? Math.min(760, Math.round(110 + rainAmt * 120 + pm * 3)) : 0;
  const snowN = snowAmt > 0 ? Math.min(460, Math.round(56 + snowAmt * 76 + bound(pm, 0, 20) * 2.2)) : 0;
  const hailN = code === 304 ? 58 : 0;
  return { night, nightSrc, nightCode, cover, sunA: night ? 0 : sunBaseA, dens, rainN, snowN, hailN, cloudN: Math.max(1, Math.min(12, Math.round(1 + cover * 10))) };
}

function boot(): void {
  const stage = document.querySelector<HTMLElement>('[data-wfx-check]');
  if (!stage || stage.dataset.mounted === '1') return;
  const home = stage.querySelector<HTMLElement>('[data-fx-card="home"]');
  const page = stage.querySelector<HTMLElement>('[data-fx-card="page"]');
  if (!home || !page) return;
  stage.dataset.mounted = '1';

  const homeFx: WeatherEffectController = createWeatherEffect(home);
  const pageFx: WeatherEffectController = createWeatherEffect(page);

  let rows: Row[] = [];
  try {
    rows = JSON.parse(stage.dataset.wfxCodes || '[]') as Row[];
  } catch {
    rows = [];
  }
  const rowMap = new Map<number, Row>();
  for (const row of rows) rowMap.set(row[0], row);

  const codeBtns = Array.from(stage.querySelectorAll<HTMLButtonElement>('[data-wfx-code]'));
  const inputs: Partial<Record<Key, HTMLInputElement>> = {};
  const outs: Partial<Record<Key, HTMLElement>> = {};
  for (const key of KEYS) {
    const input = stage.querySelector<HTMLInputElement>(`[data-wfx="${key}"]`);
    const out = stage.querySelector<HTMLElement>(`[data-wfx-out="${key}"]`);
    if (input) inputs[key] = input;
    if (out) outs[key] = out;
  }

  function readValues(): Values {
    const values = {} as Values;
    for (const key of KEYS) values[key] = Number(inputs[key]?.value ?? 0);
    return values;
  }

  function syncInputs(values: Values): void {
    for (const key of KEYS) {
      if (inputs[key]) inputs[key]!.value = String(values[key]);
      if (outs[key]) outs[key]!.textContent = String(values[key]);
    }
  }

  function setText(code: number, values: Values): void {
    const row = rowMap.get(code);
    const text = row ? row[1] : '未知';
    const set = (selector: string, value: string) => {
      const el = stage!.querySelector<HTMLElement>(selector);
      if (el) el.textContent = value;
    };
    set('[data-home-text]', text);
    set('[data-page-text]', text);
    set('[data-page-temp]', String(values.temp));
    set('[data-page-ws]', String(values.ws));
    set('[data-page-hum]', String(values.hum));
    set('[data-page-vis]', String(values.vis));
    set('[data-page-precip]', String(values.precip));
    set('[data-page-aqi]', String(values.aqi));
    const icon = stage!.querySelector<HTMLElement>('[data-page-icon]');
    if (icon) icon.className = `qi-${code} weather-now-icon-font`;
  }

  const diagFields = ['night', 'nightSrc', 'nightCode', 'cover', 'sunA', 'dens', 'rainN', 'snowN', 'hailN', 'cloudN'] as const;
  const diagOuts: Partial<Record<typeof diagFields[number], HTMLElement>> = {};
  for (const field of diagFields) {
    const el = stage.querySelector<HTMLElement>(`[data-wfx-diag="${field}"]`);
    if (el) diagOuts[field] = el;
  }
  const nowOut = stage.querySelector<HTMLElement>('[data-wfx-now-json]');
  const stateOut = stage.querySelector<HTMLElement>('[data-wfx-state-json]');
  const errOut = stage.querySelector<HTMLElement>('[data-wfx-error]');

  let currentCode = 100;

  function markCode(code: number): void {
    for (const btn of codeBtns) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.wfxCode) === code));
    }
  }

  function apply(): void {
    const code = currentCode;
    const values = readValues();
    const row = rowMap.get(code);
    const fam = row?.[2] ?? 'unknown';
    const lv = row?.[3] ?? 1;
    const now = {
      obsTime: new Date().toISOString(),
      temp: String(values.temp),
      icon: String(code),
      text: row?.[1] ?? '',
      wind360: String(values.wd),
      windDir: degreeToChinese(values.wd),
      windScale: String(values.ws),
      windSpeed: String(Math.round(values.ws * 3.6 + 1)),
      humidity: String(values.hum),
      precip: values.precip.toFixed(1),
      pressure: '1013',
      cloud: String(values.cloud),
      vis: String(values.vis)
    };
    const state = weatherStateFromNow(now, values.aqi);
    if (nowOut) nowOut.textContent = JSON.stringify(now, null, 2);
    if (stateOut) stateOut.textContent = JSON.stringify(state, null, 2);
    const dg = diagnose(page, code, fam, lv, state);
    for (const field of diagFields) {
      const el = diagOuts[field];
      if (!el) continue;
      const v = dg[field];
      el.textContent = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v);
    }
    try {
      homeFx.update(state);
      pageFx.update(state);
    } catch (e) {
      reportError('update 异常：' + (e instanceof Error ? e.message : String(e)));
    }
    setText(code, values);
  }

  function reportError(msg: string): void {
    if (!errOut) return;
    const line = document.createElement('div');
    line.textContent = msg;
    errOut.appendChild(line);
  }
  window.addEventListener('error', (ev) => {
    reportError('运行异常：' + ev.message + (ev.filename ? ' @ ' + ev.filename.split('/').pop() + ':' + ev.lineno : ''));
  });

  for (const btn of codeBtns) {
    btn.addEventListener('click', () => {
      const code = Number(btn.dataset.wfxCode);
      if (!code) return;
      currentCode = code;
      const row = rowMap.get(code);
      if (row) syncInputs(defaultsFor(row[2], row[3]));
      markCode(code);
      apply();
    });
  }
  for (const key of KEYS) {
    inputs[key]?.addEventListener('input', () => {
      if (outs[key]) outs[key]!.textContent = inputs[key]!.value;
      apply();
    });
  }

  const followBtn = stage.querySelector<HTMLButtonElement>('[data-wfx-follow]');
  const dayBtn = stage.querySelector<HTMLButtonElement>('[data-wfx-day]');
  const nightBtn = stage.querySelector<HTMLButtonElement>('[data-wfx-night]');
  const markMode = (mode: 'follow' | 'day' | 'night') => {
    followBtn?.setAttribute('aria-pressed', String(mode === 'follow'));
    dayBtn?.setAttribute('aria-pressed', String(mode === 'day'));
    nightBtn?.setAttribute('aria-pressed', String(mode === 'night'));
  };
  const setMode = (night: boolean) => {
    document.documentElement.classList.toggle('dark', night);
    try {
      localStorage.setItem('color-mode', night ? 'dark' : 'light');
    } catch {
      void 0;
    }
    markMode(night ? 'night' : 'day');
    apply();
  };
  followBtn?.addEventListener('click', () => {
    const hadOriginal = stage.dataset.wfxModeHad === '1';
    const original = stage.dataset.wfxModeOriginal ?? '';
    try {
      if (!hadOriginal) localStorage.removeItem('color-mode');
      else localStorage.setItem('color-mode', original);
    } catch {
      void 0;
    }
    markMode('follow');
    apply();
  });
  dayBtn?.addEventListener('click', () => setMode(false));
  nightBtn?.addEventListener('click', () => setMode(true));

  try {
    const original = localStorage.getItem('color-mode');
    stage.dataset.wfxModeHad = original === null ? '0' : '1';
    stage.dataset.wfxModeOriginal = original ?? '';
  } catch {
    void 0;
  }
  markMode('follow');
  syncInputs(defaultsFor('clear', 1));
  markCode(currentCode);
  apply();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
document.addEventListener('astro:page-load', boot);
