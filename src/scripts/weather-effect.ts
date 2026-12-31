export interface WeatherEffectState {
  icon: number;
  temp: number;
  wd: number;
  ws: number;
  aqi: number;
  vis: number;
  hum: number;
  cloud: number;
  precip: number;
}

export interface WeatherEffectController {
  update(state: WeatherEffectState): void;
  destroy(): void;
}

const CODE_ROWS: Array<[number, string, string, number, boolean?]> = [
  [100, '晴', 'clear', 1],
  [102, '少云', 'partly', 1],
  [101, '多云', 'partly', 2],
  [103, '晴间多云', 'partly', 2],
  [104, '阴', 'overcast', 3],
  [150, '晴', 'clear', 1],
  [152, '少云', 'partly', 1],
  [151, '多云', 'partly', 2],
  [153, '晴间多云', 'partly', 2],
  [300, '阵雨', 'shower', 2],
  [301, '强阵雨', 'shower', 3],
  [350, '阵雨', 'shower', 2],
  [351, '强阵雨', 'shower', 3],
  [302, '雷阵雨', 'thunder', 2],
  [303, '强雷阵雨', 'thunder', 3],
  [304, '雷阵雨伴有冰雹', 'thunder', 3, true],
  [305, '小雨', 'rain', 1],
  [309, '毛毛雨', 'rain', 0.6],
  [314, '小到中雨', 'rain', 1.5],
  [306, '中雨', 'rain', 2],
  [315, '中到大雨', 'rain', 2.5],
  [307, '大雨', 'rain', 3],
  [316, '大到暴雨', 'rain', 3.5],
  [310, '暴雨', 'rain', 4],
  [317, '暴雨到大暴雨', 'rain', 4.8],
  [311, '大暴雨', 'rain', 5.5],
  [318, '大暴雨到特大暴雨', 'rain', 5.8],
  [312, '特大暴雨', 'rain', 6],
  [308, '极端降雨', 'rain', 6],
  [313, '冻雨', 'rain', 1.2],
  [399, '雨', 'rain', 2],
  [400, '小雪', 'snow', 1],
  [408, '小到中雪', 'snow', 1.5],
  [401, '中雪', 'snow', 2],
  [409, '中到大雪', 'snow', 2.5],
  [402, '大雪', 'snow', 3],
  [410, '大到暴雪', 'snow', 3.5],
  [403, '暴雪', 'snow', 4],
  [407, '阵雪', 'snow', 1.5],
  [457, '阵雪', 'snow', 1.5],
  [499, '雪', 'snow', 2],
  [404, '雨夹雪', 'sleet', 1],
  [405, '雨雪天气', 'sleet', 1.5],
  [406, '阵雨夹雪', 'sleet', 1.2],
  [456, '阵雨夹雪', 'sleet', 1.2],
  [500, '薄雾', 'fog', 1.5],
  [501, '雾', 'fog', 2.5],
  [514, '大雾', 'fog', 4],
  [509, '浓雾', 'fog', 3.5],
  [510, '强浓雾', 'fog', 4.5],
  [515, '特强浓雾', 'fog', 5],
  [502, '霾', 'haze', 2],
  [511, '中度霾', 'haze', 2.5],
  [512, '重度霾', 'haze', 3.5],
  [513, '严重霾', 'haze', 4.5],
  [504, '浮尘', 'sand', 2],
  [503, '扬沙', 'sand', 3],
  [507, '沙尘暴', 'sand', 4],
  [508, '强沙尘暴', 'sand', 5],
  [900, '热', 'hot', 3],
  [901, '冷', 'cold', 3],
  [999, '未知', 'unknown', 1]
];

interface CodeInfo {
  code: number;
  text: string;
  family: string;
  lv: number;
  night: boolean;
  hail: boolean;
}

const CODE_MAP: Record<number, CodeInfo> = {};
for (const row of CODE_ROWS) {
  const code = row[0];
  const night = (code >= 150 && code <= 153) || code === 350 || code === 351 || code === 456 || code === 457;
  CODE_MAP[code] = { code, text: row[1], family: row[2], lv: row[3], night, hail: !!row[4] };
}

const TEXT_CODES: Array<[string, number]> = [
  ['雷阵雨伴有冰雹', 304], ['强雷阵雨', 303], ['雷阵雨', 302], ['强阵雨', 301], ['阵雨', 300],
  ['特大暴雨', 312], ['大暴雨', 311], ['暴雨', 310], ['大雨', 307], ['中雨', 306], ['小雨', 305], ['毛毛雨', 309], ['冻雨', 313],
  ['雨夹雪', 404], ['雨雪', 405],
  ['暴雪', 403], ['大雪', 402], ['中雪', 401], ['小雪', 400], ['阵雪', 407],
  ['强浓雾', 510], ['特强浓雾', 515], ['浓雾', 509], ['大雾', 514], ['薄雾', 500], ['雾', 501],
  ['严重霾', 513], ['重度霾', 512], ['中度霾', 511], ['霾', 502],
  ['强沙尘暴', 508], ['沙尘暴', 507], ['扬沙', 503], ['浮尘', 504],
  ['晴间多云', 103], ['少云', 102], ['多云', 101], ['阴', 104], ['晴', 100], ['热', 900], ['冷', 901]
];

const WIND_DEGS: Array<[string, number]> = [
  ['东北', 45], ['东南', 135], ['西南', 225], ['西北', 315],
  ['北', 0], ['东', 90], ['南', 180], ['西', 270]
];

function resolveIcon(now: any): number {
  const raw = parseInt(String(now?.icon ?? '').trim(), 10);
  if (Number.isFinite(raw) && CODE_MAP[raw]) return raw;
  const text = String(now?.text ?? '');
  for (const [word, code] of TEXT_CODES) {
    if (text.includes(word)) return code;
  }
  return 999;
}

function resolveWindDegree(now: any): number {
  const deg = parseFloat(String(now?.windDirDegree ?? ''));
  if (Number.isFinite(deg)) return ((deg % 360) + 360) % 360;
  const text = String(now?.windDir ?? '');
  for (const [word, value] of WIND_DEGS) {
    if (text.includes(word)) return value;
  }
  return 90;
}

function resolveWindScale(now: any): number {
  const scale = parseFloat(String(now?.windScale ?? ''));
  if (Number.isFinite(scale)) return Math.min(12, Math.max(0, Math.round(scale)));
  const kmh = parseFloat(String(now?.windSpeed ?? ''));
  if (!Number.isFinite(kmh)) return 0;
  const limits = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  let level = 0;
  for (const limit of limits) {
    if (kmh >= limit) level++;
  }
  return Math.min(12, Math.max(0, level));
}

function num(value: any, fallback: number): number {
  const n = parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : fallback;
}

export function weatherStateFromNow(now: any, aqiValue?: any): WeatherEffectState {
  const icon = resolveIcon(now);
  const info = CODE_MAP[icon] || CODE_MAP[999];
  const aqi = parseFloat(String(aqiValue ?? now?.aqi ?? ''));
  if (!now) {
    return { icon, temp: 20, wd: 90, ws: 2, aqi: 40, vis: 20, hum: 55, cloud: 50, precip: 0 };
  }
  return {
    icon,
    temp: Math.round(num(now.temp, 20)),
    wd: resolveWindDegree(now),
    ws: resolveWindScale(now),
    aqi: Number.isFinite(aqi) ? Math.min(500, Math.max(0, aqi)) : 40,
    vis: Math.min(30, Math.max(0.05, num(now.vis, 20))),
    hum: Math.min(100, Math.max(0, Math.round(num(now.humidity, 55)))),
    cloud: Math.min(100, Math.max(0, Math.round(num(now.cloud, info.family === 'clear' || info.family === 'hot' ? 5 : 60)))),
    precip: Math.min(40, Math.max(0, num(now.precip, 0)))
  };
}

const TAU = Math.PI * 2;
const CLOUD_W = 360;
const CLOUD_H = 180;

function rand(a: number, b?: number): number {
  return b === undefined ? Math.random() * a : a + Math.random() * (b - a);
}
function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
function mixRgb(a: number[], b: number[], t: number): number[] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function toRGB01(c: number[]): number[] {
  return [c[0] / 255, c[1] / 255, c[2] / 255];
}
function hexToRgb(h: string): number[] {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function cssRgb(a: number[]): string {
  return 'rgb(' + Math.round(clamp(a[0], 0, 255)) + ',' + Math.round(clamp(a[1], 0, 255)) + ',' + Math.round(clamp(a[2], 0, 255)) + ')';
}
function seeded(seed: number): () => number {
  let s = (seed | 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const SKY: Record<string, { d: string[]; n: string[] }> = {
  clear: { d: ['#0a66cf', '#2f86d8', '#67a9e5', '#a8d0f1'], n: ['#04114a', '#061e74', '#16418c', '#275e9a'] },
  partly: { d: ['#3a6cae', '#5b86c8', '#86a8d6', '#a9c3e2'], n: ['#0b1733', '#16294f', '#26406b', '#31507c'] },
  overcast: { d: ['#6b7d97', '#8497b1', '#8a9bae', '#7f8f9f'], n: ['#1a2130', '#283142', '#333f51', '#3b4759'] },
  shower: { d: ['#4a648a', '#5d789c', '#7a90a8', '#93a6b8'], n: ['#141f33', '#1d2b44', '#293853', '#33445e'] },
  thunder: { d: ['#252d37', '#37414c', '#454e58', '#555d67'], n: ['#0a0f18', '#141b28', '#1d2636', '#263142'] },
  rain: { d: ['#3a4c65', '#4a5d76', '#5a6b7d', '#667684'], n: ['#101928', '#172339', '#1f2e46', '#27374f'] },
  sleet: { d: ['#4a627f', '#5f7894', '#7b90a6', '#93a4b8'], n: ['#141e31', '#1f2c44', '#2c3b54', '#384962'] },
  snow: { d: ['#5476ad', '#6989ba', '#8aa2c4', '#9db0ce'], n: ['#131d35', '#1d2b4a', '#2a3b5e', '#374c70'] },
  fog: { d: ['#97a4b2', '#a6b3c2', '#8a96a0', '#737f88'], n: ['#1a222e', '#242e3c', '#2c3745', '#333e4d'] },
  haze: { d: ['#9a9a98', '#8b8b89', '#686866', '#4e4e4d'], n: ['#1d1f22', '#25282c', '#2c2f34', '#33363b'] },
  sand: { d: ['#bfa27d', '#b0936f', '#8a7049', '#6c5635'], n: ['#2a241c', '#342c21', '#3d3326', '#473b2b'] },
  hot: { d: ['#1f66bd', '#4c8fd4', '#e0a763', '#f2c687'], n: ['#04114a', '#061e74', '#16418c', '#275e9a'] },
  cold: { d: ['#0d5697', '#3a86c2', '#9cc5e3', '#d8ecf8'], n: ['#061435', '#0d2452', '#183a6e', '#255189'] },
  unknown: { d: ['#6f8099', '#8496b0', '#8b9bad', '#8292a1'], n: ['#1c2434', '#2a3446', '#364356', '#3e4b5e'] }
};

interface Sprites {
  clouds: HTMLCanvasElement[];
  tintCache: Map<string, HTMLCanvasElement>;
  sun: HTMLCanvasElement;
  ray: HTMLCanvasElement;
  moon: HTMLCanvasElement;
  star: HTMLCanvasElement;
  snow: HTMLCanvasElement[];
  hail: HTMLCanvasElement;
  rain: HTMLCanvasElement;
  bolts: HTMLCanvasElement[];
}

let spriteBank: Sprites | null = null;

function buildCloud(seed: number, light?: boolean): HTMLCanvasElement {
  const c = makeCanvas(CLOUD_W, CLOUD_H);
  const x = c.getContext('2d')!;
  const r = seeded(seed);
  const puffs: Array<{ px: number; py: number; pr: number }> = [];
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.5) / 9;
    const dome = Math.pow(Math.sin(Math.PI * u), 0.8);
    const px = CLOUD_W * (0.13 + 0.74 * u + (r() - 0.5) * 0.05);
    const pr = CLOUD_H * (0.16 + 0.10 * r()) * (0.58 + 0.42 * dome);
    const py = CLOUD_H * (0.64 - 0.25 * dome * (0.7 + 0.3 * r()));
    puffs.push({ px, py, pr });
  }
  for (let i = 0; i < 28; i++) {
    const u = r();
    const dome = Math.pow(Math.sin(Math.PI * u), 0.8);
    const px = CLOUD_W * (0.10 + 0.80 * u);
    const pr = CLOUD_H * (0.075 + 0.085 * r()) * (0.55 + 0.45 * dome);
    const py = CLOUD_H * (0.66 - 0.26 * dome * r());
    puffs.push({ px, py, pr });
  }
  for (let i = 0; i < 9; i++) {
    const px = CLOUD_W * (0.14 + 0.72 * r());
    const pr = CLOUD_H * (0.09 + 0.06 * r());
    const py = CLOUD_H * (0.65 + 0.03 * r());
    puffs.push({ px, py, pr });
  }
  puffs.sort((a, b) => a.py - b.py);

  for (const p of puffs) {
    const g = x.createRadialGradient(p.px, p.py, p.pr * 0.55, p.px, p.py, p.pr);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.84, 'rgba(255,255,255,1)');
    g.addColorStop(0.95, 'rgba(255,255,255,0.62)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(p.px, p.py, p.pr, 0, TAU);
    x.fill();
  }

  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = light ? '#ffffff' : '#eef3fb';
  x.fillRect(0, 0, CLOUD_W, CLOUD_H);

  for (const q of puffs) {
    const hl = x.createRadialGradient(q.px - q.pr * 0.22, q.py - q.pr * 0.34, q.pr * 0.08, q.px - q.pr * 0.12, q.py - q.pr * 0.24, q.pr * 1.05);
    hl.addColorStop(0, 'rgba(255,255,255,0.38)');
    hl.addColorStop(0.6, 'rgba(255,255,255,0.08)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = hl;
    x.beginPath();
    x.arc(q.px, q.py, q.pr, 0, TAU);
    x.fill();
    const sh = x.createRadialGradient(q.px + q.pr * 0.16, q.py + q.pr * 0.44, q.pr * 0.12, q.px + q.pr * 0.10, q.py + q.pr * 0.30, q.pr * 1.05);
    sh.addColorStop(0, light ? 'rgba(96,114,146,0.09)' : 'rgba(86,104,136,0.16)');
    sh.addColorStop(0.55, light ? 'rgba(96,114,146,0.03)' : 'rgba(86,104,136,0.05)');
    sh.addColorStop(1, 'rgba(86,104,136,0)');
    x.fillStyle = sh;
    x.beginPath();
    x.arc(q.px, q.py, q.pr, 0, TAU);
    x.fill();
  }

  const shade = x.createLinearGradient(0, 0, 0, CLOUD_H);
  if (light) {
    shade.addColorStop(0, 'rgba(255,255,255,0.20)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0)');
    shade.addColorStop(0.74, 'rgba(110,132,168,0.10)');
    shade.addColorStop(1, 'rgba(80,102,140,0.30)');
  } else {
    shade.addColorStop(0, 'rgba(255,255,255,0.18)');
    shade.addColorStop(0.42, 'rgba(255,255,255,0)');
    shade.addColorStop(0.66, 'rgba(84,100,132,0.26)');
    shade.addColorStop(1, 'rgba(46,60,92,0.62)');
  }
  x.fillStyle = shade;
  x.fillRect(0, 0, CLOUD_W, CLOUD_H);

  x.globalCompositeOperation = 'destination-out';
  const cut = x.createLinearGradient(0, CLOUD_H * 0.80, 0, CLOUD_H * 0.99);
  cut.addColorStop(0, 'rgba(0,0,0,0)');
  cut.addColorStop(0.6, 'rgba(0,0,0,0.35)');
  cut.addColorStop(1, 'rgba(0,0,0,0.92)');
  x.fillStyle = cut;
  x.fillRect(0, 0, CLOUD_W, CLOUD_H);
  x.globalCompositeOperation = 'source-over';
  return c;
}

function buildSun(): HTMLCanvasElement {
  const s = 512;
  const c = makeCanvas(s, s);
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,252,236,1)');
  g.addColorStop(0.10, 'rgba(255,249,222,1)');
  g.addColorStop(0.165, 'rgba(255,238,176,0.96)');
  g.addColorStop(0.20, 'rgba(255,232,158,0.55)');
  g.addColorStop(0.32, 'rgba(255,224,140,0.22)');
  g.addColorStop(0.58, 'rgba(255,214,120,0.07)');
  g.addColorStop(1, 'rgba(255,210,110,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  return c;
}

function buildRay(): HTMLCanvasElement {
  const s = 512;
  const c = makeCanvas(s, s);
  const x = c.getContext('2d')!;
  x.translate(s / 2, s / 2);
  const r = seeded(777);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + r() * 0.22;
    const len = s * (0.30 + r() * 0.18);
    const width = 0.075 + r() * 0.045;
    const g = x.createRadialGradient(0, 0, s * 0.08, 0, 0, len);
    g.addColorStop(0, 'rgba(255,246,214,0.22)');
    g.addColorStop(0.5, 'rgba(255,240,200,0.08)');
    g.addColorStop(1, 'rgba(255,236,190,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(Math.cos(a - width) * s * 0.05, Math.sin(a - width) * s * 0.05);
    x.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    x.lineTo(Math.cos(a + width) * s * 0.05, Math.sin(a + width) * s * 0.05);
    x.closePath();
    x.fill();
  }
  return c;
}

function buildMoon(): HTMLCanvasElement {
  const s = 256;
  const c = makeCanvas(s, s);
  const x = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;
  const R = 46;
  let g = x.createRadialGradient(cx, cy, R * 0.6, cx, cy, s * 0.5);
  g.addColorStop(0, 'rgba(190,214,255,0.40)');
  g.addColorStop(0.35, 'rgba(170,198,250,0.15)');
  g.addColorStop(1, 'rgba(150,180,240,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);

  const t = makeCanvas(s, s);
  const tx = t.getContext('2d')!;
  g = tx.createRadialGradient(cx - 12, cy - 12, 4, cx, cy, R);
  g.addColorStop(0, '#fffdf4');
  g.addColorStop(0.65, '#f3f1df');
  g.addColorStop(1, '#cdd8ea');
  tx.fillStyle = g;
  tx.beginPath();
  tx.arc(cx, cy, R, 0, TAU);
  tx.fill();
  tx.globalCompositeOperation = 'source-atop';
  const cr = seeded(42);
  for (let i = 0; i < 7; i++) {
    const ca = cr() * TAU;
    const cd = cr() * R * 0.7;
    const crr = 3 + cr() * 7;
    tx.fillStyle = 'rgba(150,160,180,' + (0.10 + cr() * 0.12) + ')';
    tx.beginPath();
    tx.arc(cx + Math.cos(ca) * cd, cy + Math.sin(ca) * cd, crr, 0, TAU);
    tx.fill();
  }
  tx.globalCompositeOperation = 'destination-out';
  g = tx.createRadialGradient(cx + R * 0.82, cy - R * 0.34, R * 0.30, cx + R * 0.82, cy - R * 0.34, R * 0.92);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.84, 'rgba(0,0,0,0.95)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  tx.fillStyle = g;
  tx.beginPath();
  tx.arc(cx + R * 0.82, cy - R * 0.34, R * 0.92, 0, TAU);
  tx.fill();
  x.drawImage(t, 0, 0);
  return c;
}

function buildStar(): HTMLCanvasElement {
  const s = 32;
  const c = makeCanvas(s, s);
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.10, 'rgba(255,255,255,0.96)');
  g.addColorStop(0.20, 'rgba(226,238,255,0.42)');
  g.addColorStop(0.42, 'rgba(200,220,255,0.10)');
  g.addColorStop(1, 'rgba(180,205,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, s, s);
  return c;
}

function buildSnow(kind: number): HTMLCanvasElement {
  const s = 64;
  const c = makeCanvas(s, s);
  const x = c.getContext('2d')!;
  const cx = 32;
  const cy = 32;
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(250,253,255,0.92)');
  g.addColorStop(0.52, 'rgba(232,242,255,0.42)');
  g.addColorStop(1, 'rgba(220,236,255,0)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(cx, cy, 30, 0, TAU);
  x.fill();
  if (kind !== 1) {
    x.shadowColor = 'rgba(210,230,255,0.9)';
    x.shadowBlur = 4;
    x.strokeStyle = 'rgba(255,255,255,0.96)';
    x.lineWidth = kind === 2 ? 3.2 : 2.4;
    x.lineCap = 'round';
    const arms = kind === 2 ? 6 : 4;
    const len = kind === 2 ? 25 : 20;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * TAU;
      x.beginPath();
      x.moveTo(cx, cy);
      x.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      x.stroke();
      if (kind === 2) {
        const bx = cx + Math.cos(a) * len * 0.6;
        const by = cy + Math.sin(a) * len * 0.6;
        for (let k = 0; k < 2; k++) {
          const sgn = k === 0 ? -1 : 1;
          const ba = a + sgn * 0.62;
          const bl = len * 0.36;
          x.beginPath();
          x.moveTo(bx, by);
          x.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
          x.stroke();
        }
      }
    }
    x.shadowBlur = 0;
    x.fillStyle = 'rgba(255,255,255,1)';
    x.beginPath();
    x.arc(cx, cy, 4.2, 0, TAU);
    x.fill();
  }
  return c;
}

function buildHail(): HTMLCanvasElement {
  const s = 48;
  const c = makeCanvas(s, s);
  const x = c.getContext('2d')!;
  const cx = 24;
  const cy = 24;
  const glow = x.createRadialGradient(cx, cy, 3, cx, cy, 23);
  glow.addColorStop(0, 'rgba(214,236,255,0.42)');
  glow.addColorStop(0.55, 'rgba(170,208,255,0.14)');
  glow.addColorStop(1, 'rgba(150,195,255,0)');
  x.fillStyle = glow;
  x.beginPath();
  x.arc(cx, cy, 23, 0, TAU);
  x.fill();
  const r = seeded(19);
  x.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.2;
    const rad = 10.2 + r() * 3.4;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) x.moveTo(px, py);
    else x.lineTo(px, py);
  }
  x.closePath();
  const bg = x.createRadialGradient(cx - 4, cy - 5, 1, cx, cy, 15);
  bg.addColorStop(0, 'rgba(255,255,255,1)');
  bg.addColorStop(0.4, 'rgba(232,246,255,0.96)');
  bg.addColorStop(0.78, 'rgba(160,206,242,0.86)');
  bg.addColorStop(1, 'rgba(112,170,220,0.66)');
  x.fillStyle = bg;
  x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.9)';
  x.lineWidth = 1.8;
  x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.98)';
  x.beginPath();
  x.ellipse(cx - 4.2, cy - 5, 3.4, 2.2, -0.5, 0, TAU);
  x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.5)';
  x.lineWidth = 1.1;
  x.beginPath();
  x.moveTo(cx + 1, cy + 2);
  x.lineTo(cx + 6, cy - 2);
  x.stroke();
  return c;
}

function buildRain(): HTMLCanvasElement {
  const w0 = 8;
  const h0 = 96;
  const c = makeCanvas(w0, h0);
  const x = c.getContext('2d')!;
  const streak = (width: number, a1: number, color: string, fadeIn: number) => {
    const g = x.createLinearGradient(0, 0, 0, h0);
    g.addColorStop(0, 'rgba(' + color + ',0)');
    g.addColorStop(fadeIn, 'rgba(' + color + ',' + (a1 * 0.22).toFixed(3) + ')');
    g.addColorStop(0.7, 'rgba(' + color + ',' + (a1 * 0.72).toFixed(3) + ')');
    g.addColorStop(0.93, 'rgba(' + color + ',' + a1 + ')');
    g.addColorStop(1, 'rgba(' + color + ',0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(w0 / 2 - width * 0.4, 0);
    x.lineTo(w0 / 2 + width * 0.4, 0);
    x.lineTo(w0 / 2 + width * 0.5, h0);
    x.lineTo(w0 / 2 - width * 0.5, h0);
    x.closePath();
    x.fill();
  };
  streak(4.6, 0.34, '150,194,250', 0.3);
  streak(2.8, 0.68, '205,227,255', 0.24);
  streak(1.5, 1, '248,252,255', 0.18);
  return c;
}

function buildBolt(seed: number): HTMLCanvasElement {
  const W0 = 360;
  const H0 = 420;
  const c = makeCanvas(W0, H0);
  const x = c.getContext('2d')!;
  const r = seeded(seed);
  const grow = (x0: number, y0: number, len: number, drift: number, jitter: number) => {
    const pts: Array<[number, number]> = [[x0, y0]];
    const steps = Math.max(3, Math.round(len / 26));
    let px = x0;
    let py = y0;
    for (let i = 0; i < steps; i++) {
      px += (r() - 0.5) * jitter + drift / steps;
      py += (len / steps) * (0.75 + r() * 0.5);
      pts.push([px, py]);
    }
    return pts;
  };
  const paths: Array<Array<[number, number]>> = [];
  const main = grow(W0 * (0.42 + r() * 0.16), -10, H0 * 1.04, (r() - 0.5) * 70, 46);
  paths.push(main);
  const branchCount = 3 + Math.floor(r() * 2);
  for (let b = 0; b < branchCount; b++) {
    const from = main[2 + Math.floor(r() * (main.length - 4))];
    const dir = r() < 0.5 ? -1 : 1;
    const branch = grow(from[0], from[1], 70 + r() * 120, dir * (24 + r() * 50), 30);
    paths.push(branch);
    if (r() < 0.65) {
      const sub = branch[1 + Math.floor(r() * (branch.length - 2))];
      paths.push(grow(sub[0], sub[1], 34 + r() * 54, dir * (10 + r() * 22), 22));
    }
  }
  const strokePath = (pts: Array<[number, number]>) => {
    x.beginPath();
    x.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
    x.stroke();
  };
  x.lineJoin = 'round';
  x.lineCap = 'round';
  x.shadowColor = 'rgba(110,150,255,0.95)';
  x.shadowBlur = 26;
  x.strokeStyle = 'rgba(120,160,255,0.34)';
  x.lineWidth = 7;
  for (const p of paths) strokePath(p);
  x.shadowBlur = 12;
  x.strokeStyle = 'rgba(175,205,255,0.72)';
  x.lineWidth = 3;
  for (const p of paths) strokePath(p);
  x.shadowBlur = 0;
  x.strokeStyle = 'rgba(248,252,255,0.98)';
  x.lineWidth = 1.3;
  for (const p of paths) strokePath(p);
  return c;
}

function getSprites(): Sprites {
  if (spriteBank) return spriteBank;
  const clouds: HTMLCanvasElement[] = [];
  for (let i = 0; i < 5; i++) clouds.push(buildCloud(101 + i * 37));
  clouds.push(buildCloud(311, true));
  clouds.push(buildCloud(577, true));
  spriteBank = {
    clouds,
    tintCache: new Map(),
    sun: buildSun(),
    ray: buildRay(),
    moon: buildMoon(),
    star: buildStar(),
    snow: [buildSnow(0), buildSnow(1), buildSnow(2)],
    hail: buildHail(),
    rain: buildRain(),
    bolts: [buildBolt(7), buildBolt(23), buildBolt(59), buildBolt(101)]
  };
  return spriteBank;
}

function tinted(A: Sprites, variant: number, rgb: number[]): HTMLCanvasElement {
  const key = variant + ':' + Math.round(clamp(rgb[0], 0, 1) * 24) + ',' + Math.round(clamp(rgb[1], 0, 1) * 24) + ',' + Math.round(clamp(rgb[2], 0, 1) * 24);
  const hit = A.tintCache.get(key);
  if (hit) return hit;
  if (A.tintCache.size > 110) A.tintCache.clear();
  const src = A.clouds[variant % A.clouds.length];
  const c = makeCanvas(CLOUD_W, CLOUD_H);
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = 'rgb(' + Math.round(clamp(rgb[0], 0, 1) * 255) + ',' + Math.round(clamp(rgb[1], 0, 1) * 255) + ',' + Math.round(clamp(rgb[2], 0, 1) * 255) + ')';
  x.fillRect(0, 0, CLOUD_W, CLOUD_H);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-over';
  A.tintCache.set(key, c);
  return c;
}

function cloudTintOf(d: any): number[] {
  const fam = d.fam;
  const night = d.night;
  const base = night ? [0.27, 0.34, 0.47] : [1, 1, 1];
  let t: number[];
  switch (fam) {
    case 'overcast': t = night ? [0.16, 0.2, 0.28] : [0.86, 0.9, 0.95]; break;
    case 'rain':
    case 'shower': t = night ? [0.1, 0.13, 0.19] : [0.4, 0.46, 0.56]; break;
    case 'thunder': t = night ? [0.07, 0.085, 0.12] : [0.26, 0.29, 0.34]; break;
    case 'snow':
    case 'sleet': t = night ? [0.3, 0.36, 0.47] : [0.74, 0.8, 0.9]; break;
    case 'fog': t = night ? [0.26, 0.3, 0.37] : [0.86, 0.88, 0.92]; break;
    case 'haze': t = night ? [0.2, 0.2, 0.21] : [0.84, 0.82, 0.77]; break;
    case 'sand': t = night ? [0.28, 0.24, 0.19] : [0.86, 0.76, 0.6]; break;
    case 'hot': t = [1, 0.95, 0.86]; break;
    case 'cold': t = night ? [0.3, 0.38, 0.52] : [0.93, 0.97, 1]; break;
    case 'unknown': t = night ? base : [0.78, 0.82, 0.86]; break;
    default: t = base.slice();
  }
  if (!night && (fam === 'rain' || fam === 'thunder')) {
    const k = 1 - Math.min(d.lv, 6) * 0.05;
    t = [t[0] * k, t[1] * k, t[2] * k];
  }
  if (fam !== 'haze' && fam !== 'sand') t = mixRgb(t, toRGB01(d.aqiCol), d.aqiAmt * 0.55);
  return t;
}

function skyStopsOf(d: any): string[] {
  const base = SKY[d.fam] || SKY.unknown;
  const hexes = d.night ? base.n : base.d;
  const stops: string[] = [];
  const darken = d.fam === 'rain' || d.fam === 'thunder' ? clamp(d.lv * 0.035, 0, 0.2) : 0;
  let tintCol: number[];
  if (d.fam === 'sand') tintCol = d.night ? [46, 36, 24] : [170, 136, 90];
  else if (d.fam === 'haze') tintCol = d.night ? [34, 32, 30] : [168, 160, 142];
  else tintCol = d.night ? [36, 40, 48] : [176, 170, 158];
  const tintK = clamp(Math.max(d.hazeAmt * 0.5, d.aqiAmt * 0.45, d.fogAmt * 0.3), 0, 0.8);
  for (let i = 0; i < hexes.length; i++) {
    let c = hexToRgb(hexes[i]);
    if (darken > 0) c = mixRgb(c, [22, 28, 38], darken);
    if (d.fam === 'hot' && i >= 2) c = mixRgb(c, [255, 170, 96], 0.35);
    if (d.fam === 'cold') c = mixRgb(c, [210, 234, 250], 0.2);
    if (d.fam === 'snow' || d.fam === 'sleet') c = mixRgb(c, d.night ? [40, 54, 78] : [200, 212, 228], 0.18);
    c = mixRgb(c, tintCol, tintK);
    stops.push(cssRgb(c));
  }
  return stops;
}

let nightMemoAt = 0;
let nightMemoValue = false;
function resolveNight(): boolean {
  const ms = Date.now();
  if (ms - nightMemoAt < 1000) return nightMemoValue;
  const root = document.documentElement;
  let value = false;
  if (root.classList.contains('dark')) {
    value = true;
  } else {
    let mode: string | null = null;
    try { mode = localStorage.getItem('color-mode'); } catch {   }
    if (mode !== 'light' && mode !== 'dark') {
      const toMin = (v: string | undefined): number | null => {
        const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v || '');
        return m ? Number(m[1]) * 60 + Number(m[2]) : null;
      };
      const d = new Date();
      const now = d.getHours() * 60 + d.getMinutes();
      const light = toMin(root.dataset.themeLightStart);
      const dark = toMin(root.dataset.themeDarkStart);
      value = light !== null && dark !== null && light !== dark
        ? (light < dark ? (now >= dark || now < light) : (now >= dark && now < light))
        : (now >= 18 * 60 || now < 6 * 60);
    }
  }
  nightMemoAt = ms;
  nightMemoValue = value;
  return value;
}

function derive(s: WeatherEffectState): any {
  const info = CODE_MAP[s.icon] || CODE_MAP[999];
  const fam = info.family;
  const lv = info.lv;
  const night = info.night || resolveNight();
  const ws = clamp(s.ws, 0, 12);
  const windAmt = Math.pow(ws / 10, 1.08);
  const dirH = -Math.sin((s.wd * Math.PI) / 180);
  const windX = dirH * windAmt;

  const vis = clamp(s.vis, 0.02, 40);
  const visMist = clamp((10 - vis) / 10, 0, 1);
  const aqi = clamp(s.aqi, 0, 500);
  const aqiAmt = aqi <= 50 ? 0 : aqi <= 100 ? 0.07 : aqi <= 150 ? 0.16 : aqi <= 200 ? 0.26 : aqi <= 300 ? 0.38 : 0.52;
  const aqiCol = aqi <= 100 ? [210, 202, 180] : aqi <= 200 ? [180, 152, 108] : [142, 112, 78];
  const hum = clamp(s.hum, 0, 100);
  const pAmt = clamp(s.precip, 0, 40);

  let rainAmt = 0;
  let snowAmt = 0;
  let thunderOn = false;
  const hailOn = info.hail;
  let fogFam = 0;
  let hazeFam = 0;
  let dustFam = 0;
  let sunBase = 0;
  switch (fam) {
    case 'clear': sunBase = 1; break;
    case 'partly': sunBase = 0.85; break;
    case 'overcast': sunBase = 0.16; break;
    case 'shower': rainAmt = 0.55 + lv * 0.35; sunBase = 0.45; break;
    case 'thunder': rainAmt = 1 + lv * 0.55; sunBase = 0.08; thunderOn = true; break;
    case 'rain': rainAmt = lv; sunBase = 0.04; break;
    case 'sleet': rainAmt = 0.6 * lv; snowAmt = 0.75 * lv; sunBase = 0.05; break;
    case 'snow': snowAmt = lv; sunBase = 0.1; break;
    case 'fog': fogFam = lv * 0.2; sunBase = 0.22; break;
    case 'haze': hazeFam = lv * 0.16; sunBase = 0.36; break;
    case 'sand': dustFam = lv / 5; sunBase = 0.25; break;
    case 'hot': sunBase = 1; break;
    case 'cold': sunBase = 1; break;
    default: sunBase = 0.18;
  }

  if (hailOn) rainAmt *= 0.5;

  const minCover: Record<string, number> = {
    clear: 0.04, partly: 0.26, overcast: 0.94, shower: 0.62, thunder: 0.88, rain: 0.86, sleet: 0.86,
    snow: 0.86, fog: 0.55, haze: 0.45, sand: 0.3, hot: 0.03, cold: 0.06, unknown: 0.62
  };
  const cover = Math.max(clamp(s.cloud / 100, 0, 1), minCover[fam] || 0.4);

  const fogAmt = clamp(Math.max(fogFam, visMist * 0.92), 0, 1);
  const hazeAmt = clamp(Math.max(hazeFam, aqiAmt * 0.85), 0, 1);

  const d: any = {
    info, fam, lv, night, ws, wd: s.wd,
    windAmt, windX, dirH,
    hum, aqiAmt, aqiCol, visMist,
    cover, fogAmt, hazeAmt, dustFam,
    sunBase
  };

  let fogBase = d.night ? [46, 54, 68] : [226, 233, 241];
  if (d.fam === 'sand') fogBase = d.night ? [58, 46, 30] : [198, 170, 122];
  else if (d.fam === 'haze' || d.aqiAmt > 0.2) fogBase = mixRgb(fogBase, d.night ? [36, 34, 32] : [168, 158, 138], clamp(d.hazeAmt * 0.75, 0, 0.85));
  d.fogCol = Math.round(fogBase[0]) + ',' + Math.round(fogBase[1]) + ',' + Math.round(fogBase[2]);
  d.fogA = clamp(0.07 + fogAmt * 0.16, 0, 0.26);
  d.fogBandsN = fogAmt > 0.01 ? Math.max(1, Math.round(2 + fogAmt * 8)) : 0;

  if (d.fam === 'sand') d.hazeCol = d.night ? [46, 36, 24] : [154, 120, 76];
  else if (d.night) d.hazeCol = [30, 33, 38];
  else d.hazeCol = [158, 142, 112];

  const sunBaseA = sunBase * clamp(1 - cover * 0.8, 0, 1) * clamp(1 - hazeAmt * 0.85, 0, 1) * clamp(1 - fogAmt * 0.9, 0, 1) * clamp(1 - aqiAmt * 0.55, 0, 1);
  d.sunA = night ? 0 : sunBaseA;
  d.moonA = night ? sunBaseA * 0.92 : 0;
  d.sunX = 0.79;
  d.sunY = 0.36;
  d.sunS = fam === 'hot' ? 0.7 : 0.58;
  d.sunRays = fam === 'clear' || fam === 'hot';

  d.starN = night ? Math.round(110 * clamp(1 - cover * 1.04, 0, 1) * clamp(1 - hazeAmt * 1.7, 0, 1) * clamp(1 - visMist * 1.15, 0, 1) * clamp(1 - aqiAmt * 1.4, 0, 1)) : 0;
  d.meteorN = night ? Math.min(4, Math.round(4 * clamp(1 - cover, 0, 1) * clamp(1 - hazeAmt, 0, 1))) : 0;

  d.cloudN = Math.max(1, Math.min(12, Math.round(1 + cover * 10)));
  d.cloudAlpha = clamp(0.5 + cover * 0.42, 0, 0.94);
  d.cloudDir = windX < 0 ? -1 : 1;

  d.rainN = 0;
  d.rainLen = 34;
  d.rainW = 4.6;
  d.rainSpd = 720;
  d.rainA = 0.5;
  d.rainSlant = 0;
  d.rainMist = 0;
  if (rainAmt > 0) {
    const am = Math.min(rainAmt, 6);
    d.rainN = Math.min(760, Math.round(110 + rainAmt * 120 + pAmt * 3));
    const rs = 0.56 + am * 0.16;
    d.rainLen = 38 * rs;
    d.rainW = 3.4 * (0.7 + am * 0.12);
    d.rainSpd = 640 + am * 60;
    d.rainA = clamp(0.52 + am * 0.07, 0, 0.96);
    d.rainSlant = clamp(dirH * windAmt * 1.05, -1.2, 1.2);
    d.rainMist = clamp(0.08 + rainAmt * 0.05, 0, 0.34);
  }

  d.snowN = 0;
  d.snowSize = [4.6, 11];
  d.snowFall = [30, 62];
  d.snowA = 0.86;
  if (snowAmt > 0) {
    const sm = Math.min(snowAmt, 4);
    d.snowN = Math.min(460, Math.round(56 + snowAmt * 76 + clamp(pAmt, 0, 20) * 2.2));
    const ss = 0.7 + sm * 0.15;
    d.snowSize = [4.6 * ss, 11.2 * ss];
    d.snowFall = [26 + snowAmt * 9, 54 + snowAmt * 15];
    d.snowA = clamp(0.74 + snowAmt * 0.06, 0, 0.98);
  }

  d.hailN = hailOn ? 58 : 0;

  d.dustN = 0;
  d.dustA = 0;
  d.dustCol = '212,186,140';
  if (fam === 'sand' || dustFam > 0) {
    d.dustN = Math.min(170, Math.round(18 + dustFam * 130 + ws * 3));
    d.dustA = 0.55 + dustFam * 0.45;
    d.dustCol = night ? '154,132,100' : '212,186,140';
  } else if (ws >= 6 && fam !== 'snow' && fam !== 'rain' && fam !== 'thunder' && fam !== 'sleet' && fam !== 'fog') {
    d.dustN = Math.min(90, (ws - 5) * 14);
    d.dustA = 0.35;
    d.dustCol = night ? '160,150,130' : '225,212,184';
  }

  d.pmN = Math.round(aqiAmt * 95 * (1 - fogAmt * 0.85));
  d.windN = ws >= 4 && Math.abs(dirH) > 0.2 ? Math.min(18, Math.round((ws - 3) * 3.2)) : 0;
  d.windLineA = clamp((ws - 3) / 5, 0.25, 1);

  const wetBase = clamp((hum - 55) / 38, 0, 1);
  const wetRain = rainAmt > 0 ? clamp(0.32 + rainAmt * 0.16, 0, 1) : 0;
  const wetFog = fogFam > 0 ? clamp(0.2 + fogFam * 0.55, 0, 1) : 0;
  d.wet = clamp(Math.max(wetBase, wetRain, wetFog), 0, 1);
  d.drops = rainAmt > 0 ? clamp(0.4 + rainAmt * 0.16, 0, 1) : 0;

  d.thunderOn = thunderOn;
  d.thunderT = Math.max(1.6, 3.2 - lv * 0.45 - windAmt * 0.35);
  d.thunderFlash = 0.3 + lv * 0.06;

  d.cloudTint = cloudTintOf(d);
  d.sky = skyStopsOf(d);
  return d;
}

const THUNDER_FR: Array<[number, number]> = [[0.01, 0.10], [0.056, 0.166], [0.19, 0.31]];

export function createWeatherEffect(host: HTMLElement): WeatherEffectController {
  host.classList.add('weather-fx');

  const canvas = document.createElement('canvas');
  canvas.className = 'weather-fx-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const shade = document.createElement('div');
  shade.className = 'weather-fx-shade';
  shade.setAttribute('aria-hidden', 'true');
  host.insertBefore(shade, host.firstChild);
  host.insertBefore(canvas, host.firstChild);
  const ctx = canvas.getContext('2d')!;
  const A = getSprites();

  let W = 0;
  let H = 0;
  let EX = 0;
  let EY = 0;
  let EW = 0;
  let EH = 0;
  let scale = 1;
  let DPR = 1;
  let dens = 1;
  let dropCv: HTMLCanvasElement | null = null;
  let pool: any = null;
  let state: WeatherEffectState = { icon: 999, temp: 20, wd: 90, ws: 2, aqi: 40, vis: 20, hum: 55, cloud: 50, precip: 0 };
  let time = 0;
  let lastNow = 0;
  let raf = 0;
  let destroyed = false;
  let appliedNight: boolean | null = null;

  function makeMeteor(): any {
    const m = { x: 0, y: 0, vx: 0, vy: 0, len: 0, wait: 0 };
    resetMeteor(m, true);
    return m;
  }
  function resetMeteor(m: any, initial: boolean): void {
    m.len = rand(70, 130) * scale;
    m.vx = -rand(240, 360) * scale;
    m.vy = -m.vx * rand(0.14, 0.24);
    m.x = EX + EW + m.len + rand(0, EW * 0.6);
    m.y = EY + rand(0, EH * 0.92);
    m.wait = initial ? rand(0, 5) : rand(1.2, 6);
  }

  function resetPools(): void {
    pool = { clouds: [], stars: [], meteors: [], rain: [], snow: [], hail: [], impacts: [], dust: [], pm: [], wind: [], bands: [] };
    const rc = seeded(101);
    for (let i = 0; i < 12; i++) {
      const sz = (0.34 + rc() * 0.30) * EW;
      pool.clouds.push({ x: EX + rc() * (EW + sz) - sz * 0.6, y: EY + (-0.18 + rc() * 1.02) * EH, sz, rate: 0.6 + rc() * 0.9, v: (rc() * 5) | 0, a: 0.82 + rc() * 0.16 });
    }
    for (let i = 0; i < 110; i++) {
      const big = i < 16;
      pool.stars.push({ x: EX + Math.random() * EW, y: EY + Math.random() * EH, sz: (big ? 8 + Math.random() * 6 : 3 + Math.random() * 3.6) * scale, sp: 0.6 + Math.random() * 1.8, ph: Math.random() * TAU });
    }
    for (let i = 0; i < 4; i++) pool.meteors.push(makeMeteor());
    for (let i = 0; i < 760; i++) pool.rain.push({ x: EX + rand(-EW * 0.3, EW * 1.1), y: EY + rand(-EH, EH), z: Math.random() });
    for (let i = 0; i < 520; i++) {
      pool.snow.push({ x: EX + rand(-20 * scale, EW + 20 * scale), y: EY + rand(-20 * scale, EH), z: Math.pow(Math.random(), 1.6), r: Math.random(), ph: rand(TAU), freq: rand(0.4, 1.1), rot: rand(TAU), kind: Math.random() < 0.22 ? 2 : Math.random() < 0.5 ? 0 : 1 });
    }
    for (let i = 0; i < 90; i++) {
      const hz = Math.random();
      pool.hail.push({ x: EX + rand(-EW * 0.15, EW * 1.05), y: EY + rand(-EH, EH), z: hz, vy: (460 + hz * 420) * scale, vx: 0, rot: rand(TAU), vr: (Math.random() - 0.5) * 12, bounce: 0 });
    }
    for (let i = 0; i < 170; i++) pool.dust.push({ x: EX + rand(0, EW), y: EY + rand(0, EH), z: Math.random(), ph: rand(TAU), freq: rand(0.6, 1.8) });
    for (let i = 0; i < 100; i++) pool.pm.push({ x: EX + rand(0, EW), y: EY + rand(0, EH), z: Math.random(), ph: rand(TAU) });
    for (let i = 0; i < 18; i++) pool.wind.push({ x: EX + rand(0, EW), y: EY + rand(0, EH), z: Math.random(), len: 0.6 + Math.random() * 0.8, bend: (Math.random() - 0.5) * 10 });
    const rb = seeded(31);
    for (let i = 0; i < 10; i++) {
      pool.bands.push({ x: EX + rb() * EW, y: EY + (0.04 + i * 0.09 + rb() * 0.05) * EH, rx: (0.4 + rb() * 0.35) * EW, ry: (0.12 + rb() * 0.12) * EH, rate: 0.5 + rb() * 0.9 });
    }
  }

  function buildDrops(): void {
    if (!dropCv) dropCv = makeCanvas(1, 1);
    dropCv.width = Math.max(1, Math.round(W * DPR));
    dropCv.height = Math.max(1, Math.round(H * DPR));
    const x = dropCv.getContext('2d')!;
    x.setTransform(DPR, 0, 0, DPR, 0, 0);
    x.clearRect(0, 0, W, H);
    const ratio = scale;
    const r = seeded(99);
    for (let i = 0; i < 46; i++) {
      const rr = (0.9 + Math.pow(r(), 2.2) * 4.2) * ratio;
      const px = EX + clamp(r() * EW, rr + 3, Math.max(1, EW - rr - 3));
      const py = EY + clamp(r() * EH, rr + 3, Math.max(1, EH - rr - 3));
      const g = x.createRadialGradient(px - rr * 0.3, py - rr * 0.32, rr * 0.08, px, py, rr);
      g.addColorStop(0, 'rgba(255,255,255,0.6)');
      g.addColorStop(0.3, 'rgba(226,238,250,0.2)');
      g.addColorStop(0.75, 'rgba(190,210,232,0.1)');
      g.addColorStop(1, 'rgba(170,195,220,0.24)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(px, py, rr, 0, TAU);
      x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.3)';
      x.lineWidth = Math.max(0.6, rr * 0.14);
      x.beginPath();
      x.arc(px, py, rr * 0.86, Math.PI * 1.05, Math.PI * 1.5);
      x.stroke();
    }
  }

  function drawClouds(x: CanvasRenderingContext2D, d: any, dt: number): void {
    const n = d.cloudN;
    const cw = d.cloudTint;
    const dir = d.cloudDir;
    const speedBase = (4 + d.ws * 1.5) * scale;
    const left = EX - 20;
    const right = EX + EW + 20;
    for (let i = 0; i < n; i++) {
      const c = pool.clouds[i];
      c.x += dir * c.rate * speedBase * dt;
      if (c.x > right + c.sz) c.x = left - c.sz;
      if (c.x < left - c.sz * 2) c.x = right;
      x.globalAlpha = c.a * d.cloudAlpha;
      x.drawImage(tinted(A, c.v, cw), c.x, c.y, c.sz, c.sz * 0.5);
    }
    x.globalAlpha = 1;
  }

  function drawRain(x: CanvasRenderingContext2D, d: any, dt: number): void {
    const ratio = scale;
    const n = Math.round(d.rainN * dens);
    const ang = -Math.atan(d.rainSlant);
    const len = d.rainLen * ratio;
    const wid = d.rainW * ratio;
    for (let i = 0; i < n; i++) {
      const p = pool.rain[i];
      const sp = d.rainSpd * ratio * (0.68 + p.z * 0.62);
      p.y += sp * dt;
      p.x += sp * d.rainSlant * dt;
      if (p.y > EY + EH + 24) {
        p.y = EY - len - rand(0, 30);
        p.x = EX + rand(-EW * 0.35, EW * 1.05);
      }
      if (p.x < EX - EW * 0.4) p.x += EW * 1.45;
      if (p.x > EX + EW * 1.05) p.x -= EW * 1.45;
      const dz = 0.55 + p.z * 0.8;
      const pl = len * dz;
      const pw = wid * (0.5 + p.z * 0.6);
      x.save();
      x.translate(p.x, p.y);
      x.rotate(ang);
      x.globalAlpha = clamp(d.rainA * (0.55 + p.z * 0.55), 0, 1);
      x.drawImage(A.rain, -pw / 2, -pl, pw, pl);
      x.restore();
    }
    x.globalAlpha = 1;
  }

  function drawSnow(x: CanvasRenderingContext2D, d: any, dt: number, t: number): void {
    const n = Math.round(d.snowN * dens);
    const ratio = scale;
    const wAmt = clamp(Math.abs(d.windX), 0, 1.2);
    for (let i = 0; i < n; i++) {
      const p = pool.snow[i];
      const sz = (d.snowSize[0] + (d.snowSize[1] - d.snowSize[0]) * p.z) * ratio;
      const fall = (d.snowFall[0] + (d.snowFall[1] - d.snowFall[0]) * p.z) * ratio;
      p.y += fall * dt;
      const sway = (9 + 16 * p.r) * ratio * (1 - Math.min(1, wAmt) * 0.72);
      p.x += (d.windX * 150 * ratio * (0.7 + p.z * 0.6) + Math.cos(t * p.freq + p.ph) * sway * p.freq * 1.4) * dt;
      p.rot += (p.r - 0.5) * (0.8 + wAmt * 1.4) * dt;
      if (p.y > EY + EH + 14) {
        p.y = EY - 14 - rand(0, 20);
        p.x = EX + rand(-EW * 0.25, EW * 1.15);
      }
      if (p.x < EX - 30) p.x += EW + 60;
      if (p.x > EX + EW + 30) p.x -= EW + 60;
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.rot);
      x.globalAlpha = clamp(d.snowA * (0.55 + p.z * 0.5), 0, 1);
      x.drawImage(A.snow[p.kind], -sz / 2, -sz / 2, sz, sz);
      x.restore();
    }
    x.globalAlpha = 1;
  }

  function drawHail(x: CanvasRenderingContext2D, d: any, dt: number): void {
    const ratio = scale;
    for (let k = pool.impacts.length - 1; k >= 0; k--) {
      const im = pool.impacts[k];
      im.t += dt;
      if (im.t >= im.life) {
        pool.impacts.splice(k, 1);
        continue;
      }
      const u = im.t / im.life;
      const rr = im.r * (0.3 + u * 1.1);
      x.globalAlpha = (1 - u) * 0.8;
      x.strokeStyle = 'rgba(228,244,255,0.95)';
      x.lineWidth = Math.max(0.8, 2.4 * (1 - u)) * ratio;
      x.beginPath();
      x.arc(im.x, im.y, rr, 0, TAU);
      x.stroke();
      x.globalAlpha = (1 - u) * 0.55;
      x.beginPath();
      x.arc(im.x, im.y, rr * 0.42, 0, TAU);
      x.stroke();
      for (let dk = 0; dk < 3; dk++) {
        const da = im.a0 + dk * 2.1;
        x.beginPath();
        x.moveTo(im.x + Math.cos(da) * rr * 0.5, im.y + Math.sin(da) * rr * 0.5);
        x.lineTo(im.x + Math.cos(da) * rr * 1.25, im.y + Math.sin(da) * rr * 1.25);
        x.stroke();
      }
    }
    x.globalAlpha = 1;
    const g = 760 * ratio;
    const n = Math.round(d.hailN * dens);
    for (let i = 0; i < n; i++) {
      const p = pool.hail[i];
      p.vy += g * dt;
      p.vx += (d.rainSlant * 120 - p.vx) * Math.min(1, dt * 1.6);
      p.x += p.vx * ratio * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.y > EY + EH - 1) {
        pool.impacts.push({ x: clamp(p.x, EX, EX + EW), y: EY + EH - rand(1, 5), t: 0, life: rand(0.32, 0.58), r: (4 + p.z * 7) * ratio, a0: rand(TAU) });
        if (pool.impacts.length > 36) pool.impacts.shift();
        if (p.bounce < 1) {
          p.bounce++;
          p.y = EY + EH - 1;
          p.vy = -p.vy * (0.2 + p.z * 0.1);
          p.vx = p.vx * 0.45;
          p.vr *= -0.5;
        } else {
          p.y = EY - 18 - rand(0, 40);
          p.x = EX + rand(-EW * 0.15, EW * 1.05);
          p.vy = (450 + p.z * 430) * ratio;
          p.vx = d.rainSlant * 130 * ratio;
          p.bounce = 0;
          p.rot = rand(TAU);
        }
      }
      if (p.x < EX - EW * 0.35) p.x += EW * 1.4;
      if (p.x > EX + EW * 1.05) p.x -= EW * 1.4;
      const tail = (5 + p.z * 6) * ratio;
      const speedTail = tail * clamp(p.vy / (760 * ratio), 0.3, 1.4);
      x.globalAlpha = 0.24 + p.z * 0.16;
      x.strokeStyle = 'rgba(214,236,255,0.9)';
      x.lineWidth = Math.max(1, (1.8 + p.z * 1.6) * ratio);
      x.lineCap = 'round';
      x.beginPath();
      x.moveTo(p.x, p.y);
      x.lineTo(p.x - p.vx * ratio * 0.028, p.y - p.vy * 0.028 * clamp(p.vy / (760 * ratio), 0.4, 1.4) - speedTail * 0.2);
      x.stroke();
      const hs = (9 + p.z * 9) * ratio;
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.rot);
      x.globalAlpha = 0.9 + p.z * 0.1;
      x.drawImage(A.hail, -hs / 2, -hs / 2, hs, hs);
      x.restore();
    }
    x.globalAlpha = 1;
  }

  function drawFogBands(x: CanvasRenderingContext2D, d: any, dt: number): void {
    const n = d.fogBandsN;
    const dir = d.cloudDir;
    const ratio = scale;
    for (let i = 0; i < n; i++) {
      const b = pool.bands[i];
      b.x += dir * b.rate * (5 + d.ws * 2.4) * ratio * dt;
      if (b.x > EX + EW + b.rx) b.x = EX - b.rx;
      if (b.x < EX - b.rx) b.x = EX + EW + b.rx;
      x.save();
      x.translate(b.x, b.y);
      x.scale(1, b.ry / b.rx);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, b.rx);
      const a = d.fogA * b.rate;
      g.addColorStop(0, 'rgba(' + d.fogCol + ',' + a.toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(' + d.fogCol + ',' + (a * 0.5).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + d.fogCol + ',0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(0, 0, b.rx, 0, TAU);
      x.fill();
      x.restore();
    }
  }

  function drawStars(x: CanvasRenderingContext2D, n: number, t: number): void {
    for (let i = 0; i < n; i++) {
      const s = pool.stars[i];
      const a = clamp(0.45 + 0.55 * Math.sin(t * s.sp + s.ph), 0, 1);
      const al = Math.pow(a, 1.7) * 1.05;
      if (al < 0.03) continue;
      x.globalAlpha = Math.min(1, al);
      x.drawImage(A.star, s.x - s.sz / 2, s.y - s.sz / 2, s.sz, s.sz);
    }
    x.globalAlpha = 1;
  }

  function drawMeteors(x: CanvasRenderingContext2D, n: number, dt: number): void {
    for (let i = 0; i < n; i++) {
      const m = pool.meteors[i];
      if (m.wait > 0) {
        m.wait -= dt;
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < EX - m.len || m.y > EY + EH * 0.92) {
        resetMeteor(m, false);
        continue;
      }
      const ang = Math.atan2(m.vy, m.vx);
      const tx = m.x - Math.cos(ang) * m.len;
      const ty = m.y - Math.sin(ang) * m.len;
      const g = x.createLinearGradient(m.x, m.y, tx, ty);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.28, 'rgba(210,228,255,0.55)');
      g.addColorStop(1, 'rgba(190,215,255,0)');
      x.strokeStyle = g;
      x.lineWidth = 1.6;
      x.lineCap = 'round';
      x.beginPath();
      x.moveTo(m.x, m.y);
      x.lineTo(tx, ty);
      x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.92)';
      x.beginPath();
      x.arc(m.x, m.y, 1.5, 0, TAU);
      x.fill();
    }
  }

  function drawDust(x: CanvasRenderingContext2D, d: any, dt: number, t: number): void {
    const n = Math.round(d.dustN * dens);
    const ratio = scale;
    const sp0 = 14 + d.ws * 22;
    let vx = d.windX === 0 ? 8 : (d.windX > 0 ? 1 : -1) * sp0;
    if (Math.abs(d.windX) < 0.05) vx = 10;
    for (let i = 0; i < n; i++) {
      const p = pool.dust[i];
      p.x += vx * (0.55 + p.z * 0.9) * ratio * dt;
      p.y += (Math.sin(t * p.freq + p.ph) * 14 + (p.z - 0.4) * 5) * ratio * dt;
      if (p.x > EX + EW + 30) {
        p.x = EX - 30;
        p.y = EY + rand(0, EH);
      }
      if (p.x < EX - 30) {
        p.x = EX + EW + 30;
        p.y = EY + rand(0, EH);
      }
      if (p.y < EY - 10) p.y = EY + EH + 8;
      if (p.y > EY + EH + 10) p.y = EY - 8;
      const len = (2 + p.z * 3.4) * (1 + d.ws * 0.5) * ratio;
      x.globalAlpha = (0.24 + p.z * 0.38) * d.dustA;
      x.fillStyle = 'rgb(' + d.dustCol + ')';
      x.fillRect(p.x, p.y, len, (1 + p.z * 1.6) * ratio);
    }
    x.globalAlpha = 1;
  }

  function drawPM(x: CanvasRenderingContext2D, d: any, dt: number, t: number): void {
    const n = Math.round(d.pmN * dens);
    const ratio = scale;
    const vx = d.windX * 18 * ratio;
    x.fillStyle = d.night ? 'rgb(208,198,178)' : 'rgb(78,68,54)';
    for (let i = 0; i < n; i++) {
      const p = pool.pm[i];
      p.x += (vx * (0.5 + p.z) + Math.sin(t * 0.6 + p.ph) * 4 * ratio) * dt;
      p.y += Math.cos(t * 0.5 + p.ph) * 3 * ratio * dt;
      if (p.x > EX + EW + 6) p.x = EX - 6;
      if (p.x < EX - 6) p.x = EX + EW + 6;
      if (p.y > EY + EH + 6) p.y = EY - 6;
      if (p.y < EY - 6) p.y = EY + EH + 6;
      x.globalAlpha = 0.10 + p.z * 0.28;
      const r = (0.7 + p.z * 1.1) * ratio;
      x.fillRect(p.x, p.y, r, r);
    }
    x.globalAlpha = 1;
  }

  function drawWindLines(x: CanvasRenderingContext2D, d: any, dt: number): void {
    const n = d.windN;
    if (!n) return;
    const ratio = scale;
    const dir = d.windX < 0 ? -1 : 1;
    const sp = (60 + d.ws * 26) * ratio;
    const baseLen = (26 + d.ws * 9) * ratio;
    x.strokeStyle = d.night ? 'rgb(210,222,240)' : 'rgb(255,255,255)';
    x.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const p = pool.wind[i];
      p.x += dir * sp * (0.6 + p.z * 0.7) * dt;
      if (p.x > EX + EW + baseLen) p.x = EX - baseLen;
      if (p.x < EX - baseLen) p.x = EX + EW + baseLen;
      const L = baseLen * p.len;
      x.globalAlpha = (0.05 + p.z * 0.08) * d.windLineA;
      x.lineWidth = (0.9 + p.z * 0.9) * ratio;
      x.beginPath();
      x.moveTo(p.x, p.y);
      x.quadraticCurveTo(p.x + dir * L * 0.5, p.y + p.bend, p.x + dir * L, p.y);
      x.stroke();
    }
    x.globalAlpha = 1;
  }

  function drawHeat(x: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    x.save();
    x.strokeStyle = 'rgba(255,236,200,0.11)';
    x.lineWidth = 1.2;
    for (let hi = 0; hi < 5; hi++) {
      const yy = h * (0.6 + hi * 0.08);
      x.beginPath();
      for (let hx = 0; hx <= w; hx += 14) {
        const wy = yy + Math.sin(hx * 0.028 + t * (1.6 + hi * 0.25) + hi) * (2.2 + hi * 0.6);
        if (hx === 0) x.moveTo(hx, wy);
        else x.lineTo(hx, wy);
      }
      x.stroke();
    }
    x.restore();
  }

  function thunderFrame(t: number, T: number): { local: number; bolts: any[]; flash: number } {
    const local = ((t % T) + T) % T;
    const cyc = Math.floor(t / T);
    const r = seeded(cyc * 7919 + 17);
    const bolts: any[] = [];
    let flash = 0;
    for (let i = 0; i < 3; i++) {
      const a = THUNDER_FR[i][0] * T;
      const b = THUNDER_FR[i][1] * T;
      let al = 0;
      if (local >= a && local <= b) {
        const u = (local - a) / (b - a);
        al = u < 0.22 ? Math.pow(u / 0.22, 0.8) : Math.pow(1 - (u - 0.22) / 0.78, 1.5);
      }
      bolts.push({ al, spr: Math.floor(r() * A.bolts.length), bx: 0.08 + r() * 0.84, flip: r() < 0.5 ? -1 : 1, sc: 0.82 + r() * 0.32, rot: (r() - 0.5) * 0.12 });
      flash += al;
    }
    return { local, bolts, flash: Math.min(1.25, flash) };
  }

  function drawBolts(x: CanvasRenderingContext2D, fr: any): void {
    for (const b of fr.bolts) {
      if (b.al < 0.015) continue;
      const bh = EH * 1.08 * b.sc;
      const bw = bh * (360 / 420);
      x.save();
      x.globalAlpha = Math.min(1, b.al);
      x.translate(EX + b.bx * EW, EY + EH * 0.02);
      x.rotate(b.rot);
      x.scale(b.flip, 1);
      x.drawImage(A.bolts[b.spr], -bw / 2, -bh * 0.02, bw, bh);
      x.restore();
    }
    x.globalAlpha = 1;
  }

  function drawGlass(x: CanvasRenderingContext2D, w: number, h: number, d: any): void {
    if (d.wet > 0.01) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r0 = Math.min(w, h) * 0.38;
      const r1 = Math.max(w, h) * 0.8;
      const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1);
      g.addColorStop(0, 'rgba(226,234,244,0)');
      g.addColorStop(1, 'rgba(226,234,244,' + (0.2 * d.wet).toFixed(3) + ')');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
    }
    if (d.drops > 0.01 && dropCv) {
      x.globalAlpha = Math.min(1, 0.85 * d.drops);
      x.drawImage(dropCv, 0, 0, w, h);
      x.globalAlpha = 1;
    }
    if (d.fam === 'cold') {
      const fg = x.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.42, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      fg.addColorStop(0, 'rgba(214,236,255,0)');
      fg.addColorStop(1, 'rgba(214,236,255,0.34)');
      x.fillStyle = fg;
      x.fillRect(0, 0, w, h);
    }
  }

  function drawScene(x: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number, d: any): void {
    x.setTransform(DPR, 0, 0, DPR, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, w, h);

    const sky = x.createLinearGradient(0, 0, 0, h);
    const st = d.sky;
    const pos = [0, 0.4, 0.74, 1];
    for (let si = 0; si < st.length; si++) sky.addColorStop(pos[si], st[si]);
    x.fillStyle = sky;
    x.fillRect(0, 0, w, h);

    if (d.starN > 0) drawStars(x, d.starN, t);
    if (d.meteorN > 0) drawMeteors(x, d.meteorN, dt);

    if (d.moonA > 0.02) {
      const ms = EW * 0.4;
      x.save();
      x.globalAlpha = d.moonA;
      x.drawImage(A.moon, EX + EW * 0.76 - ms / 2, EY + EH * 0.34 - ms / 2, ms, ms);
      x.restore();
    }
    if (d.sunA > 0.02) {
      const size = EW * d.sunS;
      const sx = EX + EW * d.sunX;
      const sy = EY + EH * d.sunY;
      x.save();
      x.translate(sx, sy);
      if (d.sunRays && d.sunA > 0.25) {
        x.save();
        x.rotate(t * 0.028);
        const rs = size * 1.75 * (1 + 0.035 * Math.sin(t * 1.1));
        x.globalAlpha = d.sunA * 0.9;
        x.drawImage(A.ray, -rs / 2, -rs / 2, rs, rs);
        x.restore();
      }
      x.globalAlpha = d.sunA;
      x.drawImage(A.sun, -size / 2, -size / 2, size, size);
      x.restore();
      if (d.aqiAmt > 0.03) {
        const rg = x.createRadialGradient(sx, sy, 0, sx, sy, size * 0.32);
        rg.addColorStop(0, 'rgba(255,96,40,' + (0.78 * d.aqiAmt).toFixed(3) + ')');
        rg.addColorStop(1, 'rgba(255,96,40,0)');
        x.fillStyle = rg;
        x.beginPath();
        x.arc(sx, sy, size * 0.32, 0, TAU);
        x.fill();
      }
    }

    drawClouds(x, d, dt);
    if (d.fogBandsN > 0) drawFogBands(x, d, dt);

    if (d.fogAmt > 0.01) {
      const g1 = x.createLinearGradient(0, 0, 0, h);
      g1.addColorStop(0, 'rgba(' + d.fogCol + ',' + (0.18 * d.fogAmt).toFixed(3) + ')');
      g1.addColorStop(0.45, 'rgba(' + d.fogCol + ',' + (0.05 * d.fogAmt).toFixed(3) + ')');
      g1.addColorStop(1, 'rgba(' + d.fogCol + ',' + (0.48 * d.fogAmt).toFixed(3) + ')');
      x.fillStyle = g1;
      x.fillRect(0, 0, w, h);
    }

    if (d.hazeAmt > 0.01) {
      const hc = d.hazeCol;
      const hk = d.hazeAmt;
      x.fillStyle = 'rgba(' + hc[0] + ',' + hc[1] + ',' + hc[2] + ',' + (0.34 * hk).toFixed(3) + ')';
      x.fillRect(0, 0, w, h);
      const hg = x.createLinearGradient(0, h * 0.3, 0, h);
      hg.addColorStop(0, 'rgba(' + hc[0] + ',' + hc[1] + ',' + hc[2] + ',0)');
      hg.addColorStop(1, 'rgba(' + hc[0] + ',' + hc[1] + ',' + hc[2] + ',' + (0.4 * hk).toFixed(3) + ')');
      x.fillStyle = hg;
      x.fillRect(0, 0, w, h);
    }

    const fr = d.thunderOn ? thunderFrame(t, d.thunderT) : null;
    if (fr && fr.flash > 0.01) {
      x.fillStyle = 'rgba(188,208,255,' + (d.thunderFlash * Math.min(1, fr.flash)).toFixed(3) + ')';
      x.fillRect(0, 0, w, h);
    }

    if (d.rainN > 0) drawRain(x, d, dt);
    if (d.hailN > 0) drawHail(x, d, dt);
    if (d.snowN > 0) drawSnow(x, d, dt, t);

    if (d.rainN > 0 && d.rainMist > 0.005) {
      const mg = x.createLinearGradient(0, h * 0.5, 0, h);
      mg.addColorStop(0, 'rgba(206,219,236,0)');
      mg.addColorStop(1, 'rgba(206,219,236,' + d.rainMist.toFixed(3) + ')');
      x.fillStyle = mg;
      x.fillRect(0, 0, w, h);
    }

    if (fr) drawBolts(x, fr);

    if (d.dustN > 0) drawDust(x, d, dt, t);
    if (d.pmN > 0) drawPM(x, d, dt, t);
    if (d.windN > 0) drawWindLines(x, d, dt);
    if (d.fam === 'hot' && d.sunA > 0.3) drawHeat(x, w, h, t);

    drawGlass(x, w, h, d);
    x.globalAlpha = 1;
  }

  function resize(): void {
    const cw = host.clientWidth;
    const ch = host.clientHeight;
    if (!cw || !ch) return;
    if (cw === W && ch === H && canvas.width === Math.round(cw * DPR)) return;
    W = cw;
    H = ch;
    const cs = getComputedStyle(host);
    const pl = parseFloat(cs.paddingLeft) || 0;
    const pt = parseFloat(cs.paddingTop) || 0;
    const pr = parseFloat(cs.paddingRight) || 0;
    const pb = parseFloat(cs.paddingBottom) || 0;
    EX = pl;
    EY = pt;
    EW = Math.max(1, cw - pl - pr);
    EH = Math.max(1, ch - pt - pb);
    scale = clamp(Math.hypot(EW, EH) / Math.hypot(520, 216), 0.45, 2.4);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    dens = clamp((EW * EH) / (520 * 216), 0.4, 2.4);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    resetPools();
    buildDrops();
  }

  function renderFrame(dt: number): void {
    if (!W || !H || !pool) return;
    time += dt;
    const d = derive(state);
    if (appliedNight !== d.night) {
      host.classList.toggle('weather-fx-night', !!d.night);
      appliedNight = d.night;
    }
    drawScene(ctx, W, H, time, dt, d);
  }

  function tick(now: number): void {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    renderFrame(dt);
    raf = requestAnimationFrame(tick);
  }

  function start(): void {
    if (destroyed || raf) return;
    lastNow = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function stop(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  const ro = new ResizeObserver(() => {
    resize();
  });
  ro.observe(host);

  resize();
  renderFrame(0);
  start();

  return {
    update(next: WeatherEffectState) {
      state = { ...next };
    },
    destroy() {
      destroyed = true;
      stop();
      ro.disconnect();
      canvas.remove();
      shade.remove();
      host.classList.remove('weather-fx', 'weather-fx-night');
      pool = null;
    }
  };
}
