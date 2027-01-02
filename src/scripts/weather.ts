import { createWeatherEffect, weatherStateFromNow, resolveNight, type WeatherEffectController } from './weather-effect';

const API_BASE = 'https://cdn.wulintang.net/api/weather_api.php';

let cleanup: (() => void) | undefined;

function periodIcon(d: any): string {
  return resolveNight() ? (d.iconNight || d.iconDay || '100') : (d.iconDay || d.iconNight || '100');
}

function periodText(d: any): string {
  return resolveNight() ? (d.textNight || d.textDay || '--') : (d.textDay || d.textNight || '--');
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
    '黄色': 'var(--warn-yellow)', '橙色': 'var(--warn-orange)', '红色': 'var(--warn-red)'
  };
  return colors[level] || 'var(--warn-default)';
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
  let weatherCache: Record<string, any> = {};
  let searchAbort: AbortController | undefined;
  let mainCardEffect: WeatherEffectController | undefined;
  const mainCard = root.querySelector<HTMLElement>('.weather-main-card');

  function syncMainCardEffect(): void {
    const now = weatherCache.now?.now;
    if (!mainCard || !now) return;
    if (!mainCardEffect) mainCardEffect = createWeatherEffect(mainCard);
    mainCardEffect.update(weatherStateFromNow(now, weatherCache.air?.now?.aqi));
  }
  const visitor = { ip: '--', address: '--', latitude: '', longitude: '' };
  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;

  function requestApi(url: string, options?: RequestInit): Promise<any> {
    if (!nativeFetch) return Promise.reject(new Error('fetch not available'));
    const cleanOptions: RequestInit = { ...options, signal };
    delete (cleanOptions as any).timeout;
    return nativeFetch(url, cleanOptions).then((r) => r.json());
  }

  function requestWeatherApi(action: string, location: string, type?: string): Promise<any> {
    let params = `action=${encodeURIComponent(action)}&location=${encodeURIComponent(location)}`;
    if (type) params += `&type=${encodeURIComponent(type)}`;
    return requestApi(`${API_BASE}?${params}`).then((data) => (data && data.code === '200' ? data : null));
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
    el.innerHTML = `欢迎属地为：<span data-tip-desc="IP地址为：${visitor.ip}">「${visitor.address}」</span>的网友访问${siteName}，这里是通过<a data-tip-desc="和风天气API服务" href="https://dev.qweather.com/" target="_blank">「和风天气」</a>实现的天气预报页面。`;
  }

  function getVisitorInfo(): Promise<void> {
    return requestApi(`${API_BASE}?action=visitor_info`).then((data) => {
      if (data && data.code === '200' && data.data) {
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
      const color = getWarningColor(w.level);
      return `<span class="weather-warning-pill" data-detail="warning" data-tip-desc="气象预警详情" style="--warn:${color};"><i class="qi-350 warning-icon-sm"></i><strong>${w.title}</strong></span>`;
    }).join('');
  }

  function renderDaily(data: any[]): void {
    if (!data || data.length === 0) return;
    const summary = byId('weather-summary');
    if (summary) summary.textContent = `今日${periodText(data[0])}，气温 ${data[0].tempMin || '--'}° ~ ${data[0].tempMax || '--'}°。`;
    const list = byId('daily-forecast');
    if (list) {
      list.innerHTML = data.map((d) => `<div class="weather-forecast-row weather-forecast-day" data-detail="daily" data-tip-desc="7天天气趋势详情"><div class="weather-forecast-main"><span class="weather-forecast-date">${d.fxDate ? d.fxDate.substring(5) : '--'}</span><div class="weather-forecast-icons"><i class="qi-${periodIcon(d)}"></i></div><span class="weather-forecast-desc">${periodText(d)}</span><span class="weather-forecast-temp">${d.tempMin || '--'}° / ${d.tempMax || '--'}°</span></div><div class="weather-forecast-meta"><span>${d.windDirDay || '--'} ${d.windScaleDay || '--'}级</span><span>湿度${d.humidity || '--'}%</span><span>降水${d.precip || '--'}mm</span><span>紫外${d.uvIndex || '--'}</span></div></div>`).join('');
    }
    const first = data[0];
    const sunrise = byId('now-sunrise'); if (sunrise) sunrise.textContent = first.sunrise || '--';
    const sunset = byId('now-sunset'); if (sunset) sunset.textContent = first.sunset || '--';
    const moonrise = byId('now-moonrise'); if (moonrise) moonrise.textContent = first.moonrise || '--';
    const moonset = byId('now-moonset'); if (moonset) moonset.textContent = first.moonset || '--';
    const moonphase = byId('now-moonphase'); if (moonphase) moonphase.textContent = first.moonPhase || '--';
    const moonIcon = byId('now-moonphase-icon');
    if (moonIcon) moonIcon.innerHTML = first.moonPhaseIcon ? `<i class="qi-${first.moonPhaseIcon}"></i>` : '--';
  }

  function renderIndices(data: any[]): void {
    if (!data || data.length === 0) return;
    const container = byId('indices-container');
    if (!container) return;
    container.innerHTML = data.map((i) => `<div class="weather-index-item" data-detail="indices" data-tip-desc="生活指数详情"><div class="weather-index-top"><span class="weather-index-name">${i.name || '--'}</span><span class="weather-index-cat">${i.category || '--'}</span></div><p class="weather-index-text">${i.text || '--'}</p></div>`).join('');
  }

  function renderAir(d: any): void {
    const aqi = byId('now-aqi');
    const display = byId('now-aqi-display');
    if (!d) {
      if (aqi) aqi.textContent = '--';
      if (display) display.textContent = '无数据';
      return;
    }
    const color = getAqiColor(d.aqi);
    if (aqi) { aqi.textContent = d.aqi || '--'; aqi.style.color = color; }
    if (display) { display.textContent = d.category || '--'; display.style.color = color; }
    const pm25 = byId('detail-pm25'); if (pm25) pm25.textContent = d.pm2p5 || '--';
    const pm10 = byId('detail-pm10'); if (pm10) pm10.textContent = d.pm10 || '--';
    const o3 = byId('detail-o3'); if (o3) o3.textContent = d.o3 || '--';
    const no2 = byId('detail-no2'); if (no2) no2.textContent = d.no2 || '--';
    const so2 = byId('detail-so2'); if (so2) so2.textContent = d.so2 || '--';
    const primary = byId('detail-primary'); if (primary) primary.textContent = d.primary || '--';
    syncMainCardEffect();
  }

  function showDetail(type: string): void {
    const modal = byId('detail-modal');
    const title = byId('modal-title');
    const body = byId('modal-body');
    if (!modal || !title || !body) return;
    modal.style.display = 'flex';
    body.innerHTML = '';

    if (type === 'astro') {
      title.textContent = '日月运行详情';
      const d = weatherCache.daily?.daily?.[0] || {};
      body.innerHTML = `<div class="weather-detail-grid"><div class="weather-detail-item"><p class="weather-text-sm weather-text-light">日出时间</p><p class="weather-detail-val">${d.sunrise || '--'}</p></div><div class="weather-detail-item"><p class="weather-text-sm weather-text-light">日落时间</p><p class="weather-detail-val">${d.sunset || '--'}</p></div><div class="weather-detail-item"><p class="weather-text-sm weather-text-light">月升时间</p><p class="weather-detail-val">${d.moonrise || '--'}</p></div><div class="weather-detail-item"><p class="weather-text-sm weather-text-light">月落时间</p><p class="weather-detail-val">${d.moonset || '--'}</p></div><div class="weather-detail-item"><p class="weather-text-sm weather-text-light">月相</p><p class="weather-detail-val">${d.moonPhase || '--'}</p></div><div class="weather-detail-item"><p class="weather-text-sm weather-text-light">月相图标</p><p class="weather-detail-val">${d.moonPhaseIcon ? `<i class="qi-${d.moonPhaseIcon}"></i>` : '--'}</p></div></div>`;
    } else if (type === 'air') {
      title.textContent = '空气质量精细指标';
      const a = weatherCache.air?.now || {};
      const items = [
        { n: 'AQI', v: a.aqi, c: true }, { n: 'PM2.5', v: a.pm2p5 }, { n: 'PM10', v: a.pm10 },
        { n: 'O3', v: a.o3 }, { n: 'NO2', v: a.no2 }, { n: 'SO2', v: a.so2 },
        { n: 'CO', v: a.co }, { n: '首要污染物', v: a.primary }
      ];
      body.innerHTML = `<div class="weather-detail-grid">${items.map((p) => `<div class="weather-detail-item"><p class="weather-text-sm weather-text-light">${p.n}</p><p class="weather-detail-val" style="color:${p.c ? getAqiColor(p.v) : 'inherit'}">${p.v || '--'}</p></div>`).join('')}</div>`;
    } else if (type === 'warning') {
      title.textContent = '气象预警详情';
      const warnings = weatherCache.warning?.warning;
      if (!warnings) return;
      body.innerHTML = warnings.map((w) => {
        const color = getWarningColor(w.level);
        const time = w.pubTime ? w.pubTime.replace('T', ' ').substring(0, 16) : '--';
        return `<div class="weather-detail-card-warning" style="--warn:${color};"><b>${w.title}</b><p class="weather-warning-text">${w.text}</p><p class="weather-warning-time">发布时间：${time}</p></div>`;
      }).join('');
    } else if (type === 'daily') {
      title.textContent = '7天天气趋势详情';
      const daily = weatherCache.daily?.daily || [];
      body.innerHTML = `<div class="weather-forecast-list">${daily.map((d) => `<div class="weather-forecast-row weather-forecast-day"><div class="weather-forecast-main"><span class="weather-forecast-date">${d.fxDate || '--'}</span><div class="weather-forecast-icons"><i class="qi-${periodIcon(d)}"></i></div><span class="weather-forecast-desc">${periodText(d)}</span><span class="weather-forecast-temp">${d.tempMin || '--'}° / ${d.tempMax || '--'}°</span></div><div class="weather-forecast-meta"><span>${d.windDirDay || '--'} ${d.windScaleDay || '--'}级</span><span>湿度${d.humidity || '--'}%</span><span>降水${d.precip || '--'}mm</span><span>气压${d.pressure || '--'}hPa</span><span>紫外${d.uvIndex || '--'}</span><span>能见度${d.vis || '--'}km</span></div></div>`).join('')}</div>`;
    } else if (type === 'indices') {
      title.textContent = '生活指数详情';
      const indices = weatherCache.indices?.daily || [];
      body.innerHTML = indices.map((i) => `<div class="weather-detail-blue-card"><b>${i.name || '--'}：${i.category || '--'}</b><p class="weather-text-sm">${i.text || '--'}</p></div>`).join('');
    } else if (type === 'hourly') {
      title.textContent = '24小时趋势';
      const hourly = weatherCache.hourly?.hourly || [];
      body.innerHTML = `<div class="weather-forecast-list">${hourly.map((h) => `<div class="weather-forecast-row weather-forecast-day"><div class="weather-forecast-main"><span class="weather-forecast-date">${h.fxTime ? h.fxTime.substring(11, 16) : '--'}</span><div class="weather-forecast-icons"><i class="qi-${h.icon || '100'}"></i></div><span class="weather-forecast-desc">${h.text || '--'}</span><span class="weather-forecast-temp">${h.temp || '--'}°</span></div><div class="weather-forecast-meta"><span>${h.windDir || '--'} ${h.windScale || '--'}级</span><span>湿度${h.humidity || '--'}%</span><span>降水概率${h.pop || '--'}%</span><span>云量${h.cloud || '--'}%</span></div></div>`).join('')}</div>`;
    } else {
      title.textContent = '暂无详情';
      body.innerHTML = '<div class="weather-detail-empty">暂无相关数据展示</div>';
    }
  }

  function closeModal(): void {
    const modal = byId('detail-modal');
    if (modal) modal.style.display = 'none';
  }

  function fetchData(locId: string): void {
    if (!locId) {
      const summary = byId('weather-summary');
      if (summary) summary.textContent = '请手动选择城市查看天气';
      return;
    }
    weatherCache = {};
    requestWeatherApi('city_lookup', locId).then((geo) => {
      const first = geo?.location?.[0];
      if (first) {
        const name = byId('display-city');
        if (name) name.textContent = first.name;
        updatePageMeta(first.name);
      }
    }).catch(() => {});

    Promise.all([
      requestWeatherApi('weather_now', locId),
      requestWeatherApi('weather_7d', locId),
      requestWeatherApi('indices_1d', locId),
      requestWeatherApi('air_now', locId),
      requestWeatherApi('weather_24h', locId),
      requestWeatherApi('warning_now', locId)
    ]).then((results) => {
      weatherCache = { now: results[0], daily: results[1], indices: results[2], air: results[3], hourly: results[4], warning: results[5] };
      if (weatherCache.now) renderNow(weatherCache.now.now);
      if (weatherCache.daily) renderDaily(weatherCache.daily.daily);
      if (weatherCache.indices) renderIndices(weatherCache.indices.daily);
      renderAir(weatherCache.air?.now || null);
      renderWarning(weatherCache.warning?.warning || null);
    }).catch(() => {
      const summary = byId('weather-summary');
      if (summary) summary.textContent = '数据加载失败，请稍后重试';
    });
  }

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const detail = target.closest<HTMLElement>('[data-detail]');
    if (detail) {
      showDetail(detail.dataset.detail || '');
      return;
    }
    if (target.id === 'detail-modal') closeModal();
  }, { signal });

  byId('modal-close')?.addEventListener('click', closeModal, { signal });

  document.addEventListener('astro-narrow:color-mode-change', () => {
    if (weatherCache.daily) renderDaily(weatherCache.daily.daily);
    const modal = byId('detail-modal');
    const title = byId('modal-title');
    if (modal && modal.style.display === 'flex' && title?.textContent === '7天天气趋势详情') showDetail('daily');
  }, { signal });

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
          if (res && res.code === '200' && res.location && results) {
            results.innerHTML = res.location.map((l: any) => `<div class="weather-search-item" data-city-id="${l.id}" data-city-name="${l.name}" data-tip-desc="切换至${l.name}天气">${l.name} - ${l.adm2 || ''}, ${l.adm1}</div>`).join('');
          }
        }).catch(() => {});
    }, 400), { signal });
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
    if (event.key === 'Escape') closeModal();
  }, { signal });

  getVisitorInfo()
    .then(getCityIdByLngLat)
    .then((cityId) => {
      if (cityId) currentCityId = cityId;
      fetchData(currentCityId);
    })
    .catch(() => fetchData(currentCityId));

  cleanup = () => {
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
