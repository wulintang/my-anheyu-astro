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

  let currentCode = 100;

  function markCode(code: number): void {
    for (const btn of codeBtns) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.wfxCode) === code));
    }
  }

  function apply(): void {
    const code = currentCode;
    const values = readValues();
    const now = {
      icon: String(code),
      text: rowMap.get(code)?.[1] ?? '',
      windDirDegree: String(values.wd),
      windScale: String(values.ws),
      humidity: String(values.hum),
      vis: String(values.vis),
      cloud: String(values.cloud),
      precip: String(values.precip),
      temp: String(values.temp)
    };
    const state = weatherStateFromNow(now, values.aqi);
    homeFx.update(state);
    pageFx.update(state);
    setText(code, values);
  }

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

  const dayBtn = stage.querySelector<HTMLButtonElement>('[data-wfx-day]');
  const nightBtn = stage.querySelector<HTMLButtonElement>('[data-wfx-night]');
  const setMode = (night: boolean) => {
    document.documentElement.classList.toggle('dark', night);
    try {
      localStorage.setItem('color-mode', night ? 'dark' : 'light');
    } catch {
      void 0;
    }
    dayBtn?.setAttribute('aria-pressed', String(!night));
    nightBtn?.setAttribute('aria-pressed', String(night));
  };
  dayBtn?.addEventListener('click', () => setMode(false));
  nightBtn?.addEventListener('click', () => setMode(true));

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
