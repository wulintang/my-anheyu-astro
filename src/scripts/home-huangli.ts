type LunarApi = Record<string, any>;

const lunar = globalThis as unknown as LunarApi;
const LUNAR_SRC = 'https://img.blog.dao.js.cn/js/lunar.js';

interface FeatureConfig {
  wechat: { enable: boolean; face: string; backFace: string; blurBackground: string; link: string };
  weather: {
    enable: boolean;
    qweatherKey: string;
    qweatherAPIHost: string;
    loading: string;
    defaultRectangle: boolean;
    rectangle: string;
  };
}

let cleanup: (() => void) | undefined;

/* 页面内只注入一份 lunar.js，黄历与今夕是何年共用 */
function ensureLunarScript(): void {
  if (document.getElementById('home-feature-lunar-script')) return;
  const tag = document.createElement('script');
  tag.id = 'home-feature-lunar-script';
  tag.src = LUNAR_SRC;
  tag.defer = true;
  document.body.appendChild(tag);
}

function readConfig(root: HTMLElement): FeatureConfig {
  const fallback: FeatureConfig = {
    wechat: { enable: false, face: '', backFace: '', blurBackground: '', link: '/wechat' },
    weather: {
      enable: false, qweatherKey: '', qweatherAPIHost: 'devapi.qweather.com',
      loading: '', defaultRectangle: false, rectangle: '112.6534116,27.96920845'
    }
  };
  try {
    const raw = root.dataset.homeFeature;
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      wechat: { ...fallback.wechat, ...(parsed.wechat || {}) },
      weather: { ...fallback.weather, ...(parsed.weather || {}) }
    };
  } catch {
    return fallback;
  }
}

function mount(): void {
  const root = document.querySelector<HTMLElement>('[data-home-feature]');
  if (!root) return;

  const config = readConfig(root);
  ensureLunarScript();

  const ac = new AbortController();
  const { signal } = ac;
  const startedAt = Date.now();
  const timers: number[] = [];

  /* ── 统一化悬浮提示：与师承页辈分 data-tip-desc 同一套范式 ── */
  const tip = document.querySelector<HTMLElement>('[data-home-huangli-tip]');
  let active = false;
  if (tip) {
    document.addEventListener('mousemove', (e) => {
      const target = e.target as HTMLElement;
      const host = target.closest<HTMLElement>('[data-tip-desc]');
      if (host && root.contains(host) && host.dataset.tipDesc) {
        tip.textContent = host.dataset.tipDesc;
        tip.style.display = 'block';
        tip.setAttribute('aria-hidden', 'false');
        active = true;
        const rect = tip.getBoundingClientRect();
        let left = e.clientX - rect.width / 2;
        let top = e.clientY - rect.height - 12;
        if (left < 5) left = 5;
        if (left + rect.width > window.innerWidth - 5) left = window.innerWidth - rect.width - 5;
        if (top < 5) top = e.clientY + 20;
        tip.style.left = `${left}px`;
        tip.style.top = `${top}px`;
        return;
      }
      if (active) {
        tip.style.display = 'none';
        tip.setAttribute('aria-hidden', 'true');
        active = false;
      }
    }, { signal });
    document.addEventListener('mouseout', () => {
      tip.style.display = 'none';
      tip.setAttribute('aria-hidden', 'true');
      active = false;
    }, { signal });
  }

  const daoFix = (s: string) => String(s || '').replace(/太乙/g, '太一').replace(/歳/g, '嵗');

  /* ── 黄历大卡 ── */
  function renderHuangli(): void {
    const wrapper = root.querySelector<HTMLElement>('[data-home-huangli]');
    if (!wrapper) return;
    const $ = (id: string) => document.getElementById(id);

    try {
      const d = lunar.Lunar.fromDate(new Date());
      const tao = lunar.Tao.fromLunar(d);

      const yearBanner = $('taoist-hl-year-banner');
      if (yearBanner) yearBanner.textContent = `道历${String(tao.toString()).split('年')[0]}年`;

      const md = $('taoist-hl-md');
      if (md) md.innerHTML = d.getMonthInChinese() + '月' + d.getDayInChinese();

      const ymd = $('taoist-hl-ymd');
      if (ymd) {
        ymd.innerHTML =
          d.getYearGan() + d.getYearZhi() + d.getYearShengXiao() + '年 ' +
          d.getMonthInGanZhi() + '月 ' +
          d.getDayInGanZhi() + '日 ' +
          '星期' + d.getSolar().getWeekInChinese();
      }

      const setText = (id: string, text: string) => {
        const el = $(id);
        if (el) el.textContent = text;
      };
      setText('taoist-hl-nayin', d.getDayNaYin());
      setText('taoist-hl-chongsha', '冲' + d.getChongDesc() + ' 煞' + d.getSha());
      setText('taoist-hl-pengzu', d.getPengZuGan() + ' ' + d.getPengZuZhi());
      setText('taoist-hl-xishen', d.getPositionXiDesc());
      setText('taoist-hl-fushen', d.getPositionFuDesc());
      setText('taoist-hl-caishen', d.getPositionCaiDesc());

      const festBanner = $('taoist-hl-fest-banner');
      if (festBanner) {
        const tags: string[] = [];
        if (tao.isDaySanYuan()) tags.push('三元');
        if (tao.isDaySanHui()) tags.push('三会');
        if (tao.isDayWuLa()) tags.push('五腊');
        if (tao.isDayMingWu() || tao.isDayAnWu()) tags.push('戊日(不朝真)');
        const fests = typeof tao.getFestivals === 'function' ? tao.getFestivals() : [];
        fests.forEach((f: any) => {
          const name = daoFix(f?.getName?.() || '');
          if (name) tags.push(name);
        });
        festBanner.textContent = tags.length > 0 ? tags.join(' · ') : '今日休息，暂无道教节日';
      }

      const fill = (id: string, value: any) => {
        const el = $(id);
        if (!el || value == null) return;
        const i = document.createElement('i');
        i.textContent = Array.isArray(value) ? value.join(' ') : String(value);
        el.appendChild(i);
      };
      fill('taoist-hl-yi', d.getDayYi());
      fill('taoist-hl-ji', d.getDayJi());
      fill('taoist-hl-jshen', d.getDayJiShen());
      fill('taoist-hl-xshen', d.getDayXiongSha());

      const delay = Math.max(0, 800 - (Date.now() - startedAt));
      timers.push(window.setTimeout(() => wrapper.classList.add('loaded'), delay));
    } catch (e) {
      console.error('首页黄历卡片渲染失败：', e);
    }
  }

  /* ── 今夕是何年 · 修行进度 ── */
  function renderXiuxing(): void {
    const wrapper = root.querySelector<HTMLElement>('[data-xiuxing]');
    if (!wrapper) return;

    const toCN = (num: number): string => {
      const chars = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
      const units = ['', '十', '百', '千'];
      if (num === 0) return chars[0];
      if (num === 10) return '十';
      if (num < 20 && num > 10) return '十' + chars[num % 10];
      let res = '';
      const str = String(num);
      for (let i = 0; i < str.length; i++) {
        const n = parseInt(str[i], 10);
        const u = units[str.length - i - 1];
        if (n !== 0) res += chars[n] + u;
        else if (res.charAt(res.length - 1) !== chars[0]) res += chars[n];
      }
      return res.replace(/零+/g, '零').replace(/零$/, '');
    };
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    const render = () => {
      try {
        const now = new Date();
        const year = now.getFullYear();
        const todayZero = new Date(year, now.getMonth(), now.getDate());
        const DAO_BASE = 2697;

        const getLunarData = (y: number) => {
          try {
            const l = lunar.Lunar.fromYmd(y, 1, 1);
            const s = l.getSolar();
            return {
              date: new Date(s.getYear(), s.getMonth() - 1, s.getDay()),
              name: l.getYearInGanZhi(),
              daoYearCN: '道历' + toCN(l.getYear() + DAO_BASE) + '载'
            };
          } catch {
            return {
              date: new Date(y, 0, 1),
              name: String(y),
              daoYearCN: '道历' + toCN(y + DAO_BASE) + '载'
            };
          }
        };

        const thisYear = getLunarData(year);
        let targetCNY: ReturnType<typeof getLunarData>;
        let lastCNY: ReturnType<typeof getLunarData>;
        if (todayZero < thisYear.date) {
          targetCNY = thisYear;
          lastCNY = getLunarData(year - 1);
        } else {
          targetCNY = getLunarData(year + 1);
          lastCNY = thisYear;
        }

        const dDiff = Math.round((targetCNY.date.getTime() - todayZero.getTime()) / 86400000) + 1;
        const festTotal = Math.round((targetCNY.date.getTime() - lastCNY.date.getTime()) / 86400000);
        const festPassed = Math.floor((now.getTime() - lastCNY.date.getTime()) / 86400000);
        const festPerc = Math.min(100, Math.max(0, Math.floor((festPassed / festTotal) * 100)));

        const prev = getLunarData(year - 1);
        const curr = getLunarData(year);
        const next = getLunarData(year + 1);
        let cyclePassed: number;
        let cycleTotal: number;
        if (now < curr.date) {
          cyclePassed = Math.floor((now.getTime() - prev.date.getTime()) / 86400000);
          cycleTotal = Math.round((curr.date.getTime() - prev.date.getTime()) / 86400000);
        } else {
          cyclePassed = Math.floor((now.getTime() - curr.date.getTime()) / 86400000);
          cycleTotal = Math.round((next.date.getTime() - curr.date.getTime()) / 86400000);
        }
        const yearProgress = Math.min(100, Math.max(0, Math.floor((cyclePassed / (cycleTotal || 1)) * 100)));

        const lunarNow = lunar.Lunar.fromDate(now);
        const monthDays = typeof lunarNow.getDaysOfMonth === 'function'
          ? lunarNow.getDaysOfMonth()
          : (lunarNow.days !== undefined ? lunarNow.days : 30);
        const lunarDay = lunarNow.getDay();
        const monthProgress = Math.floor((lunarDay / monthDays) * 100);

        const hour = now.getHours();
        const hourZhi = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'][Math.floor(((hour + 1) % 24) / 2)];
        const weekDays = ['日', '一', '二', '三', '四', '五', '六'];

        const tipsPool = {
          daily: [
            '【' + hourZhi + '时】今日修行已历' + toCN(hour) + '载时辰，莫忘收心求静',
            '【' + hourZhi + '时】浮生已过' + toCN(hour) + '小时，今日之炁是否清明？',
            '【' + hourZhi + '时】光阴易逝，莫要熬夜伤神，早睡养精蓄锐',
            '【' + hourZhi + '时】今日已行过' + toCN(hour) + '小时，修行即在当下'
          ],
          weekly: [
            '本周已过' + toCN(now.getDay() || 7) + '天。步履莫急，徐徐而行',
            '星期' + weekDays[now.getDay()] + '，本周已过去' + toCN(now.getDay() || 7) + '天，功课完成了多少？',
            '一周七日已走过' + toCN(now.getDay() || 7) + '昼夜，尘劳关锁，莫忘自省',
            '本周修行进度已达' + toCN(now.getDay() || 7) + '日，周末宜访道'
          ],
          monthly: [
            '农历本月已过' + toCN(lunarDay) + '天，子儿挣了多少？',
            '农历本月已行过' + toCN(lunarDay) + '日，福报亦要勤修',
            '农历本月已过去' + toCN(lunarDay) + '天。记得给祖师爷上柱香',
            '岁月流转，农历本月第' + toCN(lunarDay) + '日，心神可曾安宁？'
          ],
          yearly: [
            curr.daoYearCN + '，岁次' + curr.name + '，已行过' + toCN(cyclePassed) + '天',
            curr.daoYearCN + '，今年已走过' + toCN(cyclePassed) + '天。静观云卷云舒',
            curr.daoYearCN + '，此番春秋已行' + toCN(cyclePassed) + '昼夜，愿你炁体康泰',
            curr.daoYearCN + '，' + curr.name + '载已过' + toCN(cyclePassed) + '天，功德几何？'
          ],
          festival: [
            '距' + targetCNY.name + '元旦仅余' + toCN(dDiff) + '日。除旧布新，养炁早睡',
            '距离' + targetCNY.name + '元旦还有' + toCN(dDiff) + '天。年关将至，多喝温水',
            targetCNY.name + '元旦倒计时' + toCN(dDiff) + '天：清净心神，恭迎新岁',
            '距' + targetCNY.name + '元旦余' + toCN(dDiff) + '日，愿你功德圆满'
          ]
        };

        const texts = [
          { t: '今天已过去 ' + hour + ' 小时', p: Math.floor(((hour + now.getMinutes() / 60) / 24) * 100), tip: pick(tipsPool.daily) },
          { t: '本周已过去 ' + (now.getDay() || 7) + ' 天', p: Math.floor(((now.getDay() || 7) / 7) * 100), tip: pick(tipsPool.weekly) },
          { t: '本月已过去 ' + lunarDay + ' 天', p: monthProgress, tip: pick(tipsPool.monthly) },
          { t: '今年已过去 ' + yearProgress + '%', p: yearProgress, tip: pick(tipsPool.yearly) },
          { t: '距春节还剩 ' + dDiff + ' 天', p: festPerc, tip: pick(tipsPool.festival) }
        ];

        const items = wrapper.querySelectorAll<HTMLElement>('.xiuxing-item');
        items.forEach((item, i) => {
          const cur = texts[i];
          if (!cur) return;
          const label = item.querySelector<HTMLElement>('.xiuxing-label');
          const pct = item.querySelector<HTMLElement>('.xiuxing-pct');
          const bar = item.querySelector<HTMLElement>('.xiuxing-bar-fill');
          const barWrap = item.querySelector<HTMLElement>('.xiuxing-bar');
          if (label) label.textContent = cur.t;
          if (pct) pct.textContent = cur.p + '%';
          if (bar) {
            bar.style.width = cur.p + '%';
            bar.classList.toggle('hot', cur.p > 80);
          }
          if (barWrap) barWrap.setAttribute('data-tip-desc', cur.tip);
        });

        const delay = Math.max(0, 800 - (Date.now() - startedAt));
        timers.push(window.setTimeout(() => wrapper.classList.add('loaded'), delay));
      } catch (e) {
        console.error('今夕是何年卡片渲染失败：', e);
      }
    };

    render();
    timers.push(window.setInterval(render, 60000) as unknown as number);
  }

  /* ── 天气时钟地址卡 ── */
  function mountClock(): void {
    const card = root.querySelector<HTMLElement>('[data-clock]');
    if (!card || !config.weather.enable || !config.weather.qweatherKey) return;

    const loadingEl = card.querySelector<HTMLElement>('[data-clock-loading]');
    const innerEl = card.querySelector<HTMLElement>('[data-clock-inner]');
    const dateEl = card.querySelector<HTMLElement>('[data-clock-date]');
    const timeEl = card.querySelector<HTMLElement>('[data-clock-time]');
    const weatherEl = card.querySelector<HTMLElement>('[data-clock-weather]');
    const locationEl = card.querySelector<HTMLElement>('[data-clock-location]');
    const periodEl = card.querySelector<HTMLElement>('[data-clock-period]');
    const cfg = config.weather;

    const zero = (n: number, d = 2) => String(n).padStart(d, '0');
    const weekNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    const colorMap: Record<string, string> = {
      '100': '#fdcc45', '101': '#fe6976', '102': '#fe7f5b', '103': '#fe7f5b', '104': '#2152d1',
      '300': '#49b1f5', '301': '#49b1f5', '302': '#fdcc46', '303': '#fdcc46', '304': '#fdcc46',
      '800': '#2152d1', '801': '#2152d1', '802': '#2152d1', '803': '#2152d1', '804': '#2152d1'
    };

    const updateTime = () => {
      const now = new Date();
      if (dateEl) dateEl.textContent = `${zero(now.getFullYear(), 4)}-${zero(now.getMonth() + 1)}-${zero(now.getDate())} ${weekNames[now.getDay()]}`;
      if (timeEl) timeEl.textContent = `${zero(now.getHours())}:${zero(now.getMinutes())}:${zero(now.getSeconds())}`;
      if (periodEl) periodEl.textContent = now.getHours() >= 12 ? 'PM' : 'AM';
    };

    const fetchCity = async (location: string): Promise<string> => {
      try {
        const res = await fetch(`https://geoapi.qweather.com/v2/city/lookup?location=${encodeURIComponent(location)}&key=${encodeURIComponent(cfg.qweatherKey)}`, { signal });
        const data = await res.json();
        return data.code === '200' && data.location?.length ? data.location[0].name || '未知' : '未知';
      } catch {
        return '未知';
      }
    };

    const fetchWeather = async (location: string) => {
      try {
        const host = cfg.qweatherAPIHost.replace(/^https?:\/\//, '').replace(/\/$/, '');
        const res = await fetch(`https://${host}/v7/weather/now?location=${encodeURIComponent(location)}&key=${encodeURIComponent(cfg.qweatherKey)}`, { signal });
        const data = await res.json();
        if (data.code === '200' && data.now && weatherEl) {
          const icon = String(data.now.icon || '').trim();
          const color = colorMap[icon] || 'var(--accent-text)';
          weatherEl.innerHTML = `${icon ? `<i class="qi-${icon} hf-weather-icon" style="color:${color}"></i> ` : ''}${data.now.text || ''} <span style="font-size:var(--step--1)">${data.now.temp || ''}°C</span>`;
        }
      } catch {
        // 静默失败
      }
    };

    const initWeather = async () => {
      let location = cfg.rectangle;
      let city = '未知';
      if (cfg.defaultRectangle) {
        city = await fetchCity(location);
      } else {
        try {
          const res = await fetch('/api/public/weather/ip-location', { signal });
          const result = await res.json();
          if (result.code === 200 && result.data) {
            city = result.data.city || result.data.province || result.data.country || '未知';
            if (result.data.longitude && result.data.latitude) {
              location = `${result.data.longitude},${result.data.latitude}`;
            } else if (result.default_rectangle) {
              location = result.default_rectangle;
            }
          } else {
            city = await fetchCity(location);
          }
        } catch {
          city = await fetchCity(location);
        }
      }
      if (locationEl) locationEl.textContent = city;
      await fetchWeather(location);
      if (loadingEl) loadingEl.style.display = 'none';
      if (innerEl) innerEl.hidden = false;
    };

    updateTime();
    timers.push(window.setInterval(updateTime, 1000) as unknown as number);
    void initWeather();
  }

  /* lunar 就绪后统一渲染黄历与今夕；天气时钟不依赖 lunar，直接启动 */
  if (lunar.Lunar && lunar.Tao) {
    renderHuangli();
    renderXiuxing();
  } else {
    let tries = 0;
    let timer = 0;
    timer = window.setInterval(() => {
      if (lunar.Lunar && lunar.Tao) {
        window.clearInterval(timer);
        renderHuangli();
        renderXiuxing();
      } else if (++tries > 100) {
        window.clearInterval(timer);
        console.error('lunar.js 未加载');
      }
    }, 100);
    timers.push(timer);
  }
  mountClock();

  cleanup = () => {
    timers.forEach((id) => {
      window.clearTimeout(id);
      window.clearInterval(id);
    });
    ac.abort();
  };
}

document.addEventListener('astro:page-load', () => {
  cleanup?.();
  cleanup = undefined;
  mount();
});
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = undefined;
});
