import { createWeatherEffect, weatherStateFromNow, resolveNight, type WeatherEffectController } from './weather-effect';

const API_BASE = 'https://cdn.wulintang.net/api/weather_api.php';
const BATCH_ACTIONS = 'weather_now,weather_30d,air_now,air_5d,indices_3d,weather_24h,warning_now';
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const AQI_COLOR: Record<number, string> = {
  1: 'var(--aqi-good)',
  2: 'var(--aqi-moderate)',
  3: 'var(--aqi-light)',
  4: 'var(--aqi-high)',
  5: 'var(--aqi-heavy)',
  6: 'var(--aqi-severe)'
};

const AQI_DESC: Record<number, [string, string]> = {
  1: ['空气质量令人满意，基本无空气污染。', '各类人群可正常活动。'],
  2: ['空气质量可接受，但某些污染物可能对极少数异常敏感人群健康有较弱影响。', '极少数异常敏感人群应减少户外活动。'],
  3: ['易感人群症状有轻度加剧，健康人群出现刺激症状。', '儿童、老年人及心脏病、呼吸系统疾病患者应减少长时间、高强度的户外锻炼。'],
  4: ['进一步加剧易感人群症状，可能对健康人群心脏、呼吸系统有影响。', '儿童、老年人及心脏病、呼吸系统疾病患者避免长时间、高强度的户外锻炼，一般人群适量减少户外运动。'],
  5: ['心脏病和肺病患者症状显著加剧，运动耐受力降低，健康人群普遍出现症状。', '儿童、老年人和心脏病、肺病患者应停留在室内，停止户外运动，一般人群减少户外运动。'],
  6: ['健康人群运动耐受力降低，有明显强烈症状，提前出现某些疾病。', '儿童、老年人和病人应当留在室内，避免体力消耗，一般人群应避免户外活动。']
};

const IDX_CATS = [
  { type: '8', name: '舒适度', desc: '舒适度指数是描述天气对人体的综合影响指标之一，表征人体在多种天气条件下感觉舒适的程度。' },
  { type: '2', name: '洗车', desc: '洗车指数根据过去 12 小时和未来 48 小时有无雨雪、路面是否有积雪和泥水等条件，给出是否适宜洗车的建议。' },
  { type: '3', name: '穿衣', desc: '穿衣指数根据天空状况、气温、湿度及风等气象条件，对适宜穿着的服装进行分级，指数越小穿衣越薄。' },
  { type: '9', name: '感冒', desc: '感冒指数根据温度、湿度、风速、天气现象、温度日较差等气象因素计算感冒发生的几率。' },
  { type: '1', name: '运动', desc: '运动指数综合考虑紫外线、风力、气压、温度、光照以及雨雪沙尘等气象因素，给出是否适宜运动的建议。' },
  { type: '6', name: '旅游', desc: '旅游指数从天气角度给出出游建议，综合了体感、穿衣、感冒、紫外线等指数。' },
  { type: '5', name: '紫外线', desc: '紫外线指数指一天中太阳最高点时实际的紫外线辐射强度，通常出现在太阳正午前后四小时内，数值越大危害越大。' },
  { type: '10', name: '空气污染扩散', desc: '空气污染扩散条件指数从气象角度评价未来大气污染物稀释、扩散、聚积和清除的能力，主要考虑温度、湿度、风速和天气现象。' }
];

interface WeatherCache {
  now?: any;
  daily?: any;
  air?: any;
  air5?: any;
  indices?: any;
  hourly?: any;
  warning?: any;
  minutely?: any;
}

let cleanup: (() => void) | undefined;

function periodText(d: any): string {
  return resolveNight() ? (d.textNight || d.textDay || '--') : (d.textDay || d.textNight || '--');
}

function escapeHtml(value: any): string {
  const text = value == null || value === '' ? '--' : String(value);
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getAqiColor(aqi: string): string {
  if (!aqi) return 'var(--aqi-default)';
  const val = parseInt(aqi, 10);
  if (val <= 50) return 'var(--aqi-good)';
  if (val <= 100) return 'var(--aqi-moderate)';
  if (val <= 150) return 'var(--aqi-light)';
  if (val <= 200) return 'var(--aqi-high)';
  if (val <= 300) return 'var(--aqi-heavy)';
  return 'var(--aqi-severe)';
}

function getWarningColor(level: string): string {
  const colors: Record<string, string> = {
    White: 'var(--warn-white)', Blue: 'var(--warn-blue)', Green: 'var(--warn-green)',
    Yellow: 'var(--warn-yellow)', Orange: 'var(--warn-orange)', Red: 'var(--warn-red)', Black: 'var(--warn-black)',
    '白色': 'var(--warn-white)', '蓝色': 'var(--warn-blue)', '绿色': 'var(--warn-green)',
    '黄色': 'var(--warn-yellow)', '橙色': 'var(--warn-orange)', '红色': 'var(--warn-red)', '黑色': 'var(--warn-black)'
  };
  return colors[level] || 'var(--warn-default)';
}

function parseDate(date: string): Date {
  const p = date.split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function weekday(date: string): string {
  if (!date || date.length < 10) return '--';
  return WEEK[parseDate(date).getDay()];
}

function shortDate(date: string): string {
  return date && date.length >= 10 ? date.substring(5) : (date || '--');
}

function cnDate(date: string): string {
  if (!date) return '--';
  const parts = date.split('-');
  if (parts.length < 3) return date;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}

function dayLabel(date: string, index: number): string {
  if (index === 0) return '今天';
  if (index === 1) return '明天';
  if (index === 2) return '后天';
  return weekday(date);
}

function debounce(fn: (...args: any[]) => void, delay: number): (...args: any[]) => void {
  let timer = 0;
  return function (this: any, ...args: any[]) {
    clearTimeout(timer);
    timer = window.setTimeout(() => fn.apply(this, args), delay);
  };
}

function mount(): void {
  cleanup?.();
  cleanup = undefined;

  const root = document.getElementById('weather-generated');
  if (!root) return;

  const ac = new AbortController();
  const { signal } = ac;
  const byId = (id: string) => root.querySelector<HTMLElement>(`#${id}`);

  let currentCityId = '';
  let cityCoord = '';
  let cityCountry = '';
  let weatherCache: WeatherCache = {};
  let searchAbort: AbortController | undefined;
  let mainCardEffect: WeatherEffectController | undefined;
  let minutelyState: 'idle' | 'loading' | 'done' | 'error' | 'unsupported' = 'idle';
  let historyState: 'idle' | 'loading' | 'done' | 'error' = 'idle';
  let dailyIndex = 0;
  let historyList: any[] = [];
  let histDate = '';
  let loadSeq = 0;
  const mainCard = root.querySelector<HTMLElement>('.weather-main-card');
  const tabsCard = root.querySelector<HTMLElement>('.weather-tabs-card');
  const visitor = { ip: '--', address: '--', latitude: '', longitude: '' };
  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;

  function syncMainCardEffect(): void {
    const now = weatherCache.now?.now;
    if (!mainCard || !now) return;
    if (!mainCardEffect) mainCardEffect = createWeatherEffect(mainCard);
    mainCardEffect.update(weatherStateFromNow(now, weatherCache.air?.now?.aqi));
  }

  function requestApi(url: string, options?: RequestInit): Promise<any> {
    if (!nativeFetch) return Promise.reject(new Error('fetch not available'));
    const cleanOptions: RequestInit = { ...options };
    if (!cleanOptions.signal) cleanOptions.signal = signal;
    delete (cleanOptions as any).timeout;
    return nativeFetch(url, cleanOptions).then((r) => r.json());
  }

  function requestWeather(action: string, params?: Record<string, string>): Promise<any> {
    const qs = new URLSearchParams({ action, ...(params || {}) });
    return requestApi(`${API_BASE}?${qs.toString()}`).then((data) => (data && data.code === '200' ? data : null));
  }

  function requestWeatherApi(action: string, location: string, type?: string): Promise<any> {
    const params: Record<string, string> = { location };
    if (type) params.type = type;
    return requestWeather(action, params);
  }

  function updatePageMeta(cityName: string): void {
    if (!cityName) return;
    const pageRoot = document.querySelector<HTMLElement>('[data-weather-page]');
    const header = pageRoot?.querySelector<HTMLElement>('header');
    if (!header) return;

    let h1 = header.querySelector<HTMLElement>('h1');
    if (!h1) return;
    h1.textContent = `${cityName}天气预报`;

    let desc = header.querySelector<HTMLElement>('p');
    if (!desc) {
      desc = document.createElement('p');
      desc.className = 'mt-[var(--space-s)] text-fg-muted';
      header.appendChild(desc);
    }
    const siteName = (document.documentElement.dataset.siteTitle || '').trim() || '本站';
    const description = `${siteName}收集整理的（${cityName}）实时天气预报、气象预警、空气质量、生活指数等服务产品`;
    desc.textContent = description;
    document.title = `${cityName}天气预报 - ${siteName}`;
    for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      const meta = document.querySelector<HTMLMetaElement>(selector);
      if (meta) meta.content = description;
    }
  }

  function updateWelcome(): void {
    const el = byId('welcome-message');
    if (!el) return;
    const siteName = (document.documentElement.dataset.siteTitle || '').trim() || '本站';
    el.innerHTML = `欢迎属地为：<span data-tip-desc="IP地址为：${escapeHtml(visitor.ip)}">「${escapeHtml(visitor.address)}」</span>的网友访问${escapeHtml(siteName)}，这里是通过<a data-tip-desc="和风天气API服务" href="https://dev.qweather.com/" target="_blank">「和风天气」</a>实现的天气预报页面。`;
  }

  function getVisitorInfo(): Promise<void> {
    return requestWeather('visitor_info').then((data) => {
      if (data && data.data) {
        visitor.ip = data.data.ip || '--';
        visitor.address = data.data.address || '--';
        visitor.latitude = data.data.latitude || '';
        visitor.longitude = data.data.longitude || '';
      }
    }).catch(() => {}).then(updateWelcome);
  }

  function getCityIdByLngLat(): Promise<string> {
    if (!visitor.latitude || !visitor.longitude) return Promise.resolve('');
    const lngLat = `${visitor.longitude},${visitor.latitude}`;
    return requestWeatherApi('city_lookup', lngLat, '1').then((data) => {
      const first = data?.location?.[0];
      return first ? first.id : '';
    }).catch(() => '');
  }

  function lineChart(el: HTMLElement | null, labels: string[], series: { values: number[]; cls: string }[], ariaLabel: string): string {
    const W = Math.max(260, Math.round((el && el.clientWidth) || 640));
    const H = 190;
    const L = 34;
    const R = 14;
    const T = 16;
    const B = 24;
    const all: number[] = [];
    series.forEach((s) => s.values.forEach((v) => {
      if (typeof v === 'number' && !isNaN(v)) all.push(v);
    }));
    if (!all.length) return '';
    let min = Math.min.apply(null, all);
    let max = Math.max.apply(null, all);
    if (min === max) { min -= 1; max += 1; }
    const pad = (max - min) * 0.15;
    min -= pad;
    max += pad;
    const n = labels.length;
    const x = (i: number) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - R));
    const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
    const mid = (min + max) / 2;
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeHtml(ariaLabel)}">`;
    [max, mid, min].forEach((v) => {
      svg += `<line class="weather-grid-line" x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - R}" y2="${y(v).toFixed(1)}"></line>`;
      svg += `<text x="${L - 6}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${Math.round(v)}°</text>`;
    });
    const step = Math.max(1, Math.ceil(n / 6));
    for (let i = 0; i < n; i += step) {
      if (i > 0 && n - 1 - i < step / 2) break;
      svg += `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${escapeHtml(labels[i])}</text>`;
    }
    series.forEach((s) => {
      const pts = s.values.map((v, i) => ((typeof v === 'number' && !isNaN(v)) ? `${x(i).toFixed(1)},${y(v).toFixed(1)}` : null)).filter(Boolean);
      if (!pts.length) return;
      svg += `<polyline class="${s.cls}" points="${pts.join(' ')}"></polyline>`;
    });
    svg += '</svg>';
    return svg;
  }

  function renderNow(d: any): void {
    if (!d) return;
    const temp = byId('now-temp'); if (temp) temp.textContent = d.temp || '--';
    const text = byId('now-text'); if (text) text.textContent = d.text || '--';
    const icon = byId('now-icon'); if (icon) icon.className = `qi-${d.icon || '100'} weather-now-icon-font`;
    const wind = byId('now-wind-scale'); if (wind) wind.textContent = `${d.windScale || '--'}级`;
    const humidity = byId('now-humidity'); if (humidity) humidity.textContent = `${d.humidity || '--'}%`;
    const vis = byId('now-vis'); if (vis) vis.textContent = `${d.vis || '--'}km`;
    const precip = byId('now-precip'); if (precip) precip.textContent = `${d.precip || '--'}mm`;
    const pressure = byId('now-pressure'); if (pressure) pressure.textContent = `${d.pressure || '--'}hPa`;
    const date = byId('display-date');
    if (date) date.textContent = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    syncMainCardEffect();
  }

  function renderWarning(warnings: any[]): void {
    const container = byId('warning-container');
    if (!container) return;
    if (!warnings || warnings.length === 0) {
      container.innerHTML = '';
      container.classList.add('weather-hidden');
      return;
    }
    container.classList.remove('weather-hidden');
    container.innerHTML = warnings.map((w) => {
      const color = getWarningColor(w.level || w.severityColor || '');
      return `<span class="weather-warning-pill" data-detail="warning" data-tip-desc="气象预警详情" style="--warn:${color};"><i class="qi-350 warning-icon-sm"></i><strong>${escapeHtml(w.title || '气象预警')}</strong></span>`;
    }).join('');
  }

  function renderD30Detail(list: any[]): void {
    const detail = byId('d30-detail');
    if (!detail) return;
    const d = list[dailyIndex];
    if (!d) { detail.innerHTML = ''; return; }
    const tag = dailyIndex === 0 ? '今天' : (dailyIndex === 1 ? '明天' : '');
    detail.innerHTML = `<div class="weather-cal-detail-head"><span class="weather-cal-detail-date">${escapeHtml(d.fxDate)} ${weekday(d.fxDate)}</span>${tag ? `<span class="weather-cal-detail-tag">${tag}</span>` : ''}</div><div class="weather-cal-detail-now"><div class="weather-cal-detail-temp"><b>${escapeHtml(d.tempMin)}°~${escapeHtml(d.tempMax)}°</b><span>${escapeHtml(d.textDay)}</span></div><i class="qi-${escapeHtml(d.iconDay || '100')} weather-cal-detail-icon"></i></div><div class="weather-cal-detail-grid"><div class="weather-cal-detail-item"><b>${escapeHtml(d.windScaleDay)}级</b><span>${escapeHtml(d.windDirDay)}</span></div><div class="weather-cal-detail-item"><b>${escapeHtml(d.precip)}mm</b><span>降水量</span></div><div class="weather-cal-detail-item"><b>${escapeHtml(d.uvIndex)}</b><span>紫外线</span></div><div class="weather-cal-detail-item"><b>${escapeHtml(d.humidity)}%</b><span>相对湿度</span></div><div class="weather-cal-detail-item"><b>${escapeHtml(d.sunrise)}</b><span>日出</span></div><div class="weather-cal-detail-item"><b>${escapeHtml(d.sunset)}</b><span>日落</span></div></div>`;
  }

  function renderD30Calendar(list: any[]): void {
    const grid = byId('d30-cal');
    if (grid) {
      if (!list.length) {
        grid.innerHTML = '<div class="weather-empty"><b>暂无逐日预报</b></div>';
      } else {
        const first = list[0]?.fxDate || '';
        const offset = first && first.length >= 10 ? parseDate(first).getDay() : 0;
        let html = '';
        for (let i = 0; i < offset; i++) html += '<span class="weather-cal-cell is-empty" aria-hidden="true"></span>';
        html += list.map((d, i) => {
          const sel = dailyIndex === i;
          const day = Number((d.fxDate || '').substring(8));
          return `<button class="weather-cal-cell${sel ? ' is-selected' : ''}${i === 0 ? ' is-today' : ''}" type="button" data-index="${i}" aria-pressed="${sel ? 'true' : 'false'}" aria-label="${escapeHtml(d.fxDate)} ${escapeHtml(d.textDay)} ${escapeHtml(d.tempMin)}到${escapeHtml(d.tempMax)}度"><span class="weather-cal-date">${Number.isFinite(day) && day > 0 ? day : '--'}</span><i class="qi-${escapeHtml(d.iconDay || '100')} weather-cal-icon"></i><span class="weather-cal-temp"><span>${escapeHtml(d.tempMax)}°</span><span class="weather-cal-sep">~</span><span>${escapeHtml(d.tempMin)}°</span></span></button>`;
        }).join('');
        grid.innerHTML = html;
      }
    }
    renderD30Detail(list);
  }

  function renderDaily(data: any[]): void {
    const list = data || [];
    if (!list.length) {
      renderD30Calendar(list);
      return;
    }
    if (dailyIndex >= list.length) dailyIndex = 0;
    const summary = byId('weather-summary');
    if (summary) summary.textContent = `今日${periodText(list[0])}，气温 ${list[0].tempMin || '--'}° ~ ${list[0].tempMax || '--'}°。`;
    const mins = list.map((d) => Number(d.tempMin));
    const maxs = list.map((d) => Number(d.tempMax));
    const minAll = Math.min.apply(null, mins);
    const maxAll = Math.max.apply(null, maxs);
    const maxD = list[maxs.indexOf(maxAll)] || list[0];
    const minD = list[mins.indexOf(minAll)] || list[0];
    const rainDays = list.filter((d) => /雨/.test((d.textDay || '') + (d.textNight || ''))).length;
    const snowDays = list.filter((d) => /雪/.test((d.textDay || '') + (d.textNight || ''))).length;
    const note = byId('d30-summary');
    if (note) note.textContent = `未来 ${list.length} 天将有 ${snowDays} 天下雪、${rainDays} 天下雨，最高温 ${maxAll}°（${cnDate(maxD.fxDate)}），最低温 ${minAll}°（${cnDate(minD.fxDate)}）。`;
    renderD30Calendar(list);
  }

  function renderPrecip(): void {
    const hours = weatherCache.hourly?.hourly || [];
    const summary = byId('precip-summary');
    const minutelyList = byId('minutely-list');
    const hourlyList = byId('hourly-list');
    const total = hours.reduce((s: number, h: any) => s + (Number(h.precip) || 0), 0);
    const maxPop = hours.length ? Math.max.apply(null, hours.map((h: any) => Number(h.pop) || 0)) : 0;
    if (summary) {
      const minSummary = weatherCache.minutely?.summary || (minutelyState === 'loading' ? '正在加载分钟级降水...' : (minutelyState === 'unsupported' ? '分钟级降水仅支持中国地区' : '暂无分钟级降水摘要'));
      summary.innerHTML = `<span>${escapeHtml(minSummary)}</span><span>未来 24 小时累计降水 <b>${total.toFixed(1)} mm</b></span><span>最高降水概率 <b>${maxPop}%</b></span>`;
    }
    if (minutelyList) {
      if (minutelyState === 'loading') {
        minutelyList.innerHTML = '<div class="weather-empty"><b>正在加载分钟级降水</b></div>';
      } else if (weatherCache.minutely?.minutely?.length) {
        const list = weatherCache.minutely.minutely;
        const maxMin = Math.max.apply(null, [0.01].concat(list.map((m: any) => Number(m.precip) || 0)));
        minutelyList.innerHTML = list.map((m: any) => {
          const p = Number(m.precip) || 0;
          const pct = Math.round((p / maxMin) * 100);
          return `<div class="weather-minute"><div class="weather-minute-bar"><span class="weather-minute-fill" style="height:${pct}%"></span></div><span class="weather-minute-time">${escapeHtml((m.fxTime || '').substring(11, 16))}</span></div>`;
        }).join('');
      } else if (minutelyState === 'unsupported') {
        minutelyList.innerHTML = '<div class="weather-empty"><b>该地区暂无分钟级降水</b><span>和风天气分钟级降水仅支持中国地区</span></div>';
      } else {
        minutelyList.innerHTML = `<div class="weather-empty"><b>${minutelyState === 'error' ? '分钟级降水加载失败' : '暂无分钟降水数据'}</b></div>`;
      }
    }
    if (hourlyList) {
      if (!hours.length) {
        hourlyList.innerHTML = '<div class="weather-empty"><b>暂无逐小时降水数据</b></div>';
      } else {
        const maxPrecip = Math.max.apply(null, [0.1].concat(hours.map((h: any) => Number(h.precip) || 0)));
        hourlyList.innerHTML = hours.map((h: any) => {
          const precip = Number(h.precip) || 0;
          const pct = Math.round(Math.min(1, precip / maxPrecip) * 100);
          return `<div class="weather-hour"><span class="weather-hour-time">${escapeHtml((h.fxTime || '').substring(11, 16))}</span><i class="qi-${escapeHtml(h.icon || '100')} weather-hour-icon"></i><span class="weather-hour-pop">${escapeHtml(h.pop)}%</span><div class="weather-bar"><span class="weather-bar-fill" style="height:${pct}%"></span></div><span class="weather-hour-precip">${precip.toFixed(1)}mm</span></div>`;
        }).join('');
      }
    }
  }

  function renderAir(): void {
    const a = weatherCache.air?.now;
    const display = byId('now-aqi-display');
    const badge = byId('air-badge');
    const desc = byId('air-desc');
    const advice = byId('air-advice');
    const grid = byId('air-grid');
    const primaryEl = byId('air-primary');
    const days = byId('air-days');
    const title = byId('air-days-title');
    const future = weatherCache.air5?.daily || [];
    if (title) title.textContent = future.length ? `未来 ${future.length} 天空气质量` : '未来空气质量';
    if (!a) {
      if (display) { display.textContent = '无数据'; display.style.color = ''; }
      if (badge) { badge.style.background = 'var(--aqi-default)'; badge.innerHTML = '<b>AQI --</b>'; }
      if (desc) desc.textContent = '';
      if (advice) advice.textContent = '';
      if (grid) grid.innerHTML = '';
      if (primaryEl) primaryEl.textContent = '';
      if (days) days.innerHTML = '<div class="weather-empty"><b>暂无空气质量数据</b></div>';
      return;
    }
    const lv = Number(a.level) || 1;
    const color = AQI_COLOR[lv] || 'var(--aqi-default)';
    if (display) { display.textContent = a.category || '--'; display.style.color = getAqiColor(a.aqi); }
    if (badge) {
      badge.style.background = color;
      badge.innerHTML = `<b>AQI ${escapeHtml(a.aqi)}</b><span>${escapeHtml(a.category)} · ${escapeHtml(a.level)}级</span>`;
    }
    const d = AQI_DESC[lv] || AQI_DESC[1];
    if (desc) desc.textContent = d[0];
    if (advice) advice.textContent = `小建议：${d[1]}`;
    const primary = a.primary === 'NA' || !a.primary ? '' : a.primary;
    const items: [string, any][] = [['PM2.5', a.pm2p5], ['PM10', a.pm10], ['O3', a.o3], ['NO2', a.no2], ['SO2', a.so2], ['CO', a.co]];
    if (grid) {
      grid.innerHTML = items.map((p) => `<div class="weather-air-box"><span>${p[0]}${primary === p[0] ? ' *' : ''}</span><b>${escapeHtml(p[1])}</b></div>`).join('');
    }
    if (primaryEl) {
      const meta: string[] = [`首要污染物：${primary || '无'}`];
      if (a.standard) meta.push(`标准：${escapeHtml(a.standard)}`);
      if (a.pubTime) meta.push(`发布时间：${escapeHtml(String(a.pubTime).replace('T', ' ').substring(0, 16))}`);
      primaryEl.textContent = meta.join('　');
    }
    if (days) {
      days.innerHTML = future.length ? future.map((x: any, i: number) => {
        const c = AQI_COLOR[Number(x.level)] || 'var(--aqi-default)';
        return `<div class="weather-air-day"><div class="weather-air-day-top"><span class="weather-air-day-date">${dayLabel(x.fxDate || '', i)} ${shortDate(x.fxDate)}</span><span class="weather-air-day-cat" style="color:${c}">${escapeHtml(x.category)}</span></div><span class="weather-air-day-aqi" style="color:${c}">${escapeHtml(x.aqi)}</span><span class="weather-air-day-primary">首要污染物 ${x.primary === 'NA' || !x.primary ? '无' : escapeHtml(x.primary)}</span></div>`;
      }).join('') : '<div class="weather-empty"><b>暂无空气质量预报</b></div>';
    }
    syncMainCardEffect();
  }

  function renderIndices(): void {
    const all = weatherCache.indices?.daily || [];
    const container = byId('indices-list');
    if (!container) return;
    const dates = Array.from(new Set(all.map((x: any) => x.date))).sort() as string[];
    const cats = IDX_CATS.filter((c) => all.some((x: any) => String(x.type) === c.type));
    if (!dates.length || !cats.length) {
      container.innerHTML = '<div class="weather-empty"><b>暂无生活指数数据</b></div>';
      return;
    }
    container.innerHTML = cats.map((c) => {
      const items = dates.map((date) => all.find((x: any) => String(x.type) === c.type && x.date === date) || {});
      const today = items[0] || {};
      const rest = items.slice(1);
      const restHtml = rest.length ? `<div class="weather-idx-days">${rest.map((it: any, i: number) => `<div class="weather-idx-row"><span>${dayLabel(it.date || '', i + 1)} ${shortDate(it.date || '')}</span><b>${escapeHtml(it.category)}</b></div>`).join('')}</div>` : '';
      return `<div class="weather-idx-card"><h4 class="weather-idx-name">${c.name}指数</h4><div class="weather-idx-today"><span class="weather-idx-cat">${escapeHtml(today.category)}</span><span class="weather-idx-date">今天 ${shortDate(today.date || '')}</span></div><p class="weather-idx-text">${escapeHtml(today.text)}</p>${restHtml}<p class="weather-idx-desc">${c.desc}</p></div>`;
    }).join('');
  }

  function renderAstro(): void {
    const grid = byId('astro-grid');
    if (!grid) return;
    const f = weatherCache.daily?.daily?.[0];
    if (!f) {
      grid.innerHTML = '<div class="weather-empty"><b>暂无日月运行数据</b></div>';
      return;
    }
    let dayLen = '--';
    if (f.sunrise && f.sunset) {
      const toMin = (t: string) => { const p = t.split(':'); return Number(p[0]) * 60 + Number(p[1]); };
      const m = toMin(f.sunset) - toMin(f.sunrise);
      dayLen = `${Math.floor(m / 60)} 小时 ${m % 60} 分`;
    }
    const items: [string, string][] = [
      ['日出', `<b>${escapeHtml(f.sunrise)}</b>`],
      ['日落', `<b>${escapeHtml(f.sunset)}</b>`],
      ['昼长', `<b>${escapeHtml(dayLen)}</b>`],
      ['月升', `<b>${escapeHtml(f.moonrise)}</b>`],
      ['月落', `<b>${escapeHtml(f.moonset)}</b>`],
      ['月相', `<b>${escapeHtml(f.moonPhase)}</b>`],
      ['月相图标', `<i class="qi-${escapeHtml(f.moonPhaseIcon || '800')}"></i>`]
    ];
    grid.innerHTML = items.map((p) => `<div class="weather-astro-item"><p>${p[0]}</p>${p[1]}</div>`).join('');
  }

  function renderHistory(selectDate?: string): void {
    const note = byId('history-note');
    const summary = byId('hist-summary');
    const chart = byId('hist-chart');
    const sel = byId('hist-select') as HTMLSelectElement | null;
    const prevBtn = byId('hist-prev') as HTMLButtonElement | null;
    const nextBtn = byId('hist-next') as HTMLButtonElement | null;
    if (!chart) return;

    if (historyState === 'loading') {
      if (note) note.textContent = '正在加载最近 10 天历史数据...';
      if (summary) summary.innerHTML = '';
      if (sel) sel.innerHTML = '';
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      chart.innerHTML = '<div class="weather-empty"><b>正在加载历史数据</b></div>';
      return;
    }
    if (!historyList.length) {
      if (note) note.textContent = '';
      if (sel) sel.innerHTML = '';
      if (summary) summary.innerHTML = '';
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      chart.innerHTML = `<div class="weather-empty"><b>${historyState === 'error' ? '历史数据加载失败' : '暂无历史数据'}</b></div>`;
      return;
    }
    if (note) note.textContent = `历史实况接口提供最近 10 天数据；下面是 ${historyList.length} 天实况，可切换日期查看当日指标与 24 小时气温。`;
    histDate = selectDate || histDate || historyList[historyList.length - 1].date;
    if (!historyList.some((x) => x.date === histDate)) histDate = historyList[historyList.length - 1].date;
    const desc = historyList.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    if (sel) {
      sel.innerHTML = desc.map((h) => `<option value="${h.date}">${h.date} ${weekday(h.date)}</option>`).join('');
      sel.value = histDate;
      sel.onchange = () => renderHistory(sel.value);
    }
    const idx = desc.findIndex((h) => h.date === histDate);
    if (prevBtn) {
      prevBtn.disabled = idx >= desc.length - 1;
      prevBtn.onclick = () => { if (desc[idx + 1]) renderHistory(desc[idx + 1].date); };
    }
    if (nextBtn) {
      nextBtn.disabled = idx <= 0;
      nextBtn.onclick = () => { if (desc[idx - 1]) renderHistory(desc[idx - 1].date); };
    }
    const cur = historyList.find((x) => x.date === histDate) || historyList[historyList.length - 1];
    const hours = cur.hourly || [];
    const temps = hours.map((h: any) => Number(h.temp));
    const avg = temps.length ? (temps.reduce((s: number, v: number) => s + v, 0) / temps.length).toFixed(1) : '--';
    const items: [string, string][] = [
      ['最高温', escapeHtml(cur.tempMax) + '°'],
      ['最低温', escapeHtml(cur.tempMin) + '°'],
      ['平均温', escapeHtml(avg) + '°'],
      ['降水量', escapeHtml(cur.precip) + 'mm'],
      ['相对湿度', escapeHtml(cur.humidity) + '%'],
      ['气压', escapeHtml(cur.pressure) + 'hPa'],
      ['日出', escapeHtml(cur.sunrise)],
      ['日落', escapeHtml(cur.sunset)],
      ['天气现象', escapeHtml(cur.text)]
    ];
    if (summary) summary.innerHTML = items.map((p) => `<div class="weather-hist-item"><span>${p[0]}</span><b>${p[1]}</b></div>`).join('');
    chart.innerHTML = hours.length ? lineChart(chart, hours.map((h: any) => (h.time || '').substring(11, 16)), [
      { values: temps, cls: 'weather-line-high' }
    ], '24 小时气温趋势图') : '<div class="weather-empty"><b>暂无逐小时数据</b></div>';
  }

  function ensureMinutely(): void {
    if (minutelyState === 'loading' || minutelyState === 'done' || minutelyState === 'unsupported') return;
    if (!cityCoord) return;
    if (cityCountry && cityCountry !== '中国' && cityCountry !== '中國') {
      minutelyState = 'unsupported';
      renderPrecip();
      return;
    }
    minutelyState = 'loading';
    const seq = loadSeq;
    requestWeatherApi('minutely_5m', cityCoord).then((res) => {
      if (seq !== loadSeq) return;
      if (res) {
        weatherCache.minutely = res;
        minutelyState = 'done';
      } else {
        minutelyState = 'error';
      }
      renderPrecip();
    }).catch(() => {
      if (seq !== loadSeq) return;
      minutelyState = 'error';
      renderPrecip();
    });
  }

  function ymd(d: Date): string {
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  }

  function ensureHistory(): void {
    if (historyState === 'loading' || historyState === 'done') return;
    if (!currentCityId) return;
    historyState = 'loading';
    const seq = loadSeq;
    const locId = currentCityId;
    const days: string[] = [];
    const base = new Date();
    for (let i = 1; i <= 10; i++) days.push(ymd(new Date(base.getTime() - i * 86400000)));
    Promise.all(days.map((dt) => requestWeather('historical_weather', { location: locId, date: dt }).then((h) => {
      if (!h || !h.weatherDaily) return null;
      const dd = { ...h.weatherDaily };
      const hours = h.weatherHourly || [];
      const noon = hours.find((x: any) => (x.time || '').substring(11, 13) === '12') || hours[0] || {};
      dd.icon = noon.icon || '';
      dd.text = noon.text || '';
      dd.hourly = hours.map((x: any) => ({ time: x.time || '', temp: x.temp || '' }));
      return dd;
    }).catch(() => null))).then((arr) => {
      if (seq !== loadSeq) return;
      historyList = (arr.filter(Boolean) as any[]).sort((a, b) => (a.date < b.date ? -1 : 1));
      historyState = historyList.length ? 'done' : 'error';
      renderHistory();
    }).catch(() => {
      if (seq !== loadSeq) return;
      historyState = 'error';
      renderHistory();
    });
  }

  function activeTab(): string {
    const btn = root.querySelector<HTMLElement>('.weather-tab[aria-selected="true"]');
    return btn?.dataset.tab || 'd30';
  }

  function setTab(tab: string): void {
    root.querySelectorAll<HTMLElement>('.weather-tab').forEach((b) => {
      const active = b.dataset.tab === tab;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.tabIndex = active ? 0 : -1;
    });
    root.querySelectorAll<HTMLElement>('.weather-panel').forEach((p) => {
      p.hidden = p.id !== `panel-${tab}`;
    });
    if (tab === 'd30') renderDaily(weatherCache.daily?.daily || []);
    if (tab === 'precip') { ensureMinutely(); renderPrecip(); }
    if (tab === 'air') renderAir();
    if (tab === 'indices') renderIndices();
    if (tab === 'astro') renderAstro();
    if (tab === 'history') { ensureHistory(); renderHistory(); }
  }

  function openModal(title: string, html: string): void {
    const modal = byId('detail-modal');
    const overlay = byId('detail-overlay');
    const titleEl = byId('modal-title');
    const body = byId('modal-body');
    if (!modal || !overlay || !titleEl || !body) return;
    titleEl.textContent = title;
    body.innerHTML = html;
    modal.classList.remove('pointer-events-none', 'opacity-0', 'scale-95');
    modal.classList.add('opacity-100', 'scale-100');
    modal.setAttribute('aria-hidden', 'false');
    modal.removeAttribute('inert');
    overlay.classList.remove('pointer-events-none', 'opacity-0');
    overlay.classList.add('opacity-100');
  }

  function closeModal(): void {
    const modal = byId('detail-modal');
    const overlay = byId('detail-overlay');
    if (!modal || !overlay) return;
    modal.classList.add('pointer-events-none', 'opacity-0', 'scale-95');
    modal.classList.remove('opacity-100', 'scale-100');
    modal.setAttribute('aria-hidden', 'true');
    modal.setAttribute('inert', '');
    overlay.classList.add('pointer-events-none', 'opacity-0');
    overlay.classList.remove('opacity-100');
  }

  function showDetail(type: string): void {
    if (type === 'hourly') {
      const hourly = weatherCache.hourly?.hourly || [];
      if (!hourly.length) {
        openModal('24小时趋势', '<div class="weather-empty"><b>暂无逐小时数据</b></div>');
        return;
      }
      openModal('24小时趋势', `<div class="weather-modal-list">${hourly.map((h: any) => `<div class="weather-modal-row"><div class="weather-modal-main"><span class="weather-modal-date">${escapeHtml((h.fxTime || '').substring(11, 16))}</span><i class="qi-${escapeHtml(h.icon || '100')} weather-modal-icon"></i><span class="weather-modal-text">${escapeHtml(h.text)}</span><span class="weather-modal-temp">${escapeHtml(h.temp)}°</span></div><div class="weather-modal-meta"><span>${escapeHtml(h.windDir)} ${escapeHtml(h.windScale)}级</span><span>湿度${escapeHtml(h.humidity)}%</span><span>降水概率${escapeHtml(h.pop)}%</span><span>云量${escapeHtml(h.cloud)}%</span></div></div>`).join('')}</div>`);
      return;
    }
    if (type === 'warning') {
      const warnings = weatherCache.warning?.warning || [];
      if (!warnings.length) {
        openModal('气象预警详情', '<div class="weather-empty"><b>暂无气象预警</b></div>');
        return;
      }
      openModal('气象预警详情', warnings.map((w: any) => {
        const color = getWarningColor(w.level || w.severityColor || '');
        const time = w.pubTime ? w.pubTime.replace('T', ' ').substring(0, 16) : '--';
        return `<div class="weather-warning-card" style="--warn:${color};"><b>${escapeHtml(w.title)}</b><p class="weather-warning-text">${escapeHtml(w.text)}</p><p class="weather-warning-time">发布时间：${escapeHtml(time)}</p></div>`;
      }).join(''));
      return;
    }
    openModal('暂无详情', '<div class="weather-empty"><b>暂无相关数据展示</b></div>');
  }

  function fetchData(locId: string): void {
    if (!locId) {
      const summary = byId('weather-summary');
      if (summary) summary.textContent = '请手动选择城市查看天气';
      return;
    }
    currentCityId = locId;
    const seq = ++loadSeq;
    weatherCache = {};
    cityCoord = '';
    cityCountry = '';
    minutelyState = 'idle';
    historyState = 'idle';
    historyList = [];
    histDate = '';
    dailyIndex = 0;
    renderPrecip();
    renderHistory();

    requestWeatherApi('city_lookup', locId).then((geo) => {
      if (seq !== loadSeq) return;
      const first = geo?.location?.[0];
      if (!first) return;
      cityCountry = String(first.country || '');
      if (first.name) {
        const name = byId('display-city');
        if (name) name.textContent = first.name;
        updatePageMeta(first.name);
      }
      if (first.lon && first.lat) cityCoord = `${first.lon},${first.lat}`;
      if (activeTab() === 'precip') {
        ensureMinutely();
        renderPrecip();
      }
    }).catch(() => {});

    requestWeather('batch', { location: locId, actions: BATCH_ACTIONS }).then((batch) => {
      if (seq !== loadSeq) return;
      const data = batch?.data || {};
      weatherCache = {
        now: data.weather_now || null,
        daily: data.weather_30d || null,
        air: data.air_now || null,
        air5: data.air_5d || null,
        indices: data.indices_3d || null,
        hourly: data.weather_24h || null,
        warning: data.warning_now || null
      };
      renderNow(weatherCache.now?.now);
      renderDaily(weatherCache.daily?.daily || []);
      renderAir();
      renderIndices();
      renderAstro();
      renderWarning(weatherCache.warning?.warning || []);
      const tab = activeTab();
      if (tab === 'precip') { ensureMinutely(); renderPrecip(); }
      if (tab === 'history') { ensureHistory(); renderHistory(); }
    }).catch(() => {
      if (seq !== loadSeq) return;
      const summary = byId('weather-summary');
      if (summary) summary.textContent = '数据加载失败，请稍后重试';
      const listEl = byId('d30-cal');
      if (listEl) listEl.innerHTML = '<div class="weather-empty"><b>数据加载失败，请稍后重试</b></div>';
    });
  }

  root.querySelectorAll<HTMLElement>('.weather-tab').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab || 'd30'), { signal });
  });

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const calCell = target.closest<HTMLElement>('.weather-cal-cell[data-index]');
    if (calCell) {
      dailyIndex = Number(calCell.dataset.index);
      renderD30Calendar(weatherCache.daily?.daily || []);
      const picked = root.querySelector<HTMLElement>('.weather-cal-cell.is-selected');
      if (picked) picked.focus();
      const detail = byId('d30-detail');
      const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      if (detail && tabsCard && tabsCard.clientWidth < 44 * rootSize) {
        detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }
    const detail = target.closest<HTMLElement>('[data-detail]');
    if (detail) {
      showDetail(detail.dataset.detail || '');
      return;
    }
    if (target.id === 'detail-modal' || target.id === 'detail-overlay') closeModal();
  }, { signal });

  byId('modal-close')?.addEventListener('click', closeModal, { signal });

  const locationBtn = byId('location-btn');
  const selector = byId('location-selector');
  const input = byId('city-search-input') as HTMLInputElement | null;
  locationBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!selector) return;
    selector.classList.toggle('weather-hidden');
    if (!selector.classList.contains('weather-hidden')) input?.focus();
  }, { signal });
  selector?.addEventListener('click', (event) => event.stopPropagation(), { signal });
  document.addEventListener('click', (event) => {
    if (selector && !selector.contains(event.target as Node) && event.target !== locationBtn) {
      selector.classList.add('weather-hidden');
    }
  }, { signal });

  if (input) {
    input.addEventListener('input', debounce((event: Event) => {
      const val = (event.target as HTMLInputElement).value.trim();
      const results = byId('search-results');
      if (!val) { if (results) results.innerHTML = ''; return; }
      searchAbort?.abort();
      searchAbort = new AbortController();
      requestApi(`${API_BASE}?action=city_lookup&location=${encodeURIComponent(val)}`, { signal: searchAbort.signal })
        .then((res) => {
          if (!results) return;
          if (res && res.code === '200' && res.location && res.location.length) {
            results.innerHTML = res.location.map((l: any) => `<div class="weather-search-item" data-city-id="${l.id}" data-city-name="${l.name}" data-tip-desc="切换至${l.name}天气">${escapeHtml(cityLabel(l))}</div>`).join('');
          } else {
            results.innerHTML = `<div class="weather-search-item">${escapeHtml((res && res.msg) || '未找到匹配城市')}</div>`;
          }
        }).catch(() => {});
    }, 400), { signal });
  }

  function cityLabel(l: any): string {
    const parts = [l.name, l.adm2, l.adm1].filter(Boolean).map((v: any) => String(v).trim());
    const out: string[] = [];
    parts.forEach((p) => {
      if (!out.some((x) => x === p || x.startsWith(p) || p.startsWith(x))) out.push(p);
    });
    return out.join(' · ');
  }

  byId('search-results')?.addEventListener('click', (event) => {
    const item = (event.target as HTMLElement).closest<HTMLElement>('.weather-search-item');
    if (!item) return;
    const cityId = item.dataset.cityId;
    const cityName = item.dataset.cityName;
    if (!cityId) return;
    currentCityId = cityId;
    selector?.classList.add('weather-hidden');
    if (input) input.value = '';
    const results = byId('search-results');
    if (results) results.innerHTML = '';
    if (cityName) updatePageMeta(cityName);
    fetchData(cityId);
  }, { signal });

  byId('refresh-btn')?.addEventListener('click', () => fetchData(currentCityId), { signal });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeModal();
      selector?.classList.add('weather-hidden');
    }
  }, { signal });

  let resizeTimer = 0;
  let lastWidth = tabsCard ? Math.round(tabsCard.getBoundingClientRect().width) : 0;
  let resizeObserver: ResizeObserver | undefined;
  function redrawCharts(): void {
    const histPanel = byId('panel-history');
    if (histPanel && !histPanel.hidden) renderHistory(histDate);
  }
  if (tabsCard && 'ResizeObserver' in window) {
    resizeObserver = new ResizeObserver((entries) => {
      const width = Math.round(entries[0].contentRect.width);
      if (width === lastWidth) return;
      lastWidth = width;
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(redrawCharts, 120);
    });
    resizeObserver.observe(tabsCard);
  }

  const dateEl = byId('display-date');
  if (dateEl) dateEl.textContent = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

  getVisitorInfo()
    .then(getCityIdByLngLat)
    .then((cityId) => {
      if (cityId) currentCityId = cityId;
      fetchData(currentCityId);
    })
    .catch(() => fetchData(currentCityId));

  cleanup = () => {
    clearTimeout(resizeTimer);
    resizeObserver?.disconnect();
    mainCardEffect?.destroy();
    mainCardEffect = undefined;
    searchAbort?.abort();
    ac.abort();
  };
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = undefined;
});
