type LunarApi = Record<string, any>;

const lunar = globalThis as unknown as LunarApi;
const LUNAR_SRC = 'https://img.blog.dao.js.cn/js/lunar.js';

let cleanup: (() => void) | undefined;

function ensureLunarScript(): void {
  if (document.getElementById('daoli-lunar-script')) return;
  const tag = document.createElement('script');
  tag.id = 'daoli-lunar-script';
  tag.src = LUNAR_SRC;
  tag.defer = true;
  document.body.appendChild(tag);
}

function mount(): void {
  const root = document.getElementById('daoli-generated');
  if (!root) return;

  ensureLunarScript();

  const ac = new AbortController();
  const { signal } = ac;

  let current: any = null;

  const daoFix = (str: string) => {
    if (!str) return '';
    return str.replace(/太乙/g, '太一').replace(/歳/g, '嵗');
  };

  const tipEl = document.createElement('div');
  tipEl.id = 'daoli-fest-tip';
  document.body.appendChild(tipEl);

  function render(): void {
    if (!current) current = lunar.SolarMonth.fromDate(new Date());

    const box = document.getElementById('daoli-grid-box');
    if (!box) return;

    const days = current.getDays();
    const firstDL = days[0].getLunar();
    const tao = lunar.Tao.fromLunar(firstDL);
    const taoFullStr = tao.toString();
    const taoYearHan = taoFullStr.split('年')[0];

    const titleTao = document.getElementById('daoli-title-tao');
    if (titleTao) titleTao.textContent = `道历${taoYearHan}年`;
    const titleGanzhi = document.getElementById('daoli-title-ganzhi');
    if (titleGanzhi) titleGanzhi.textContent = daoFix(`${firstDL.getYearInGanZhi()}年 ${firstDL.getMonthInChinese()}月`);
    const titleSolar = document.getElementById('daoli-title-solar');
    if (titleSolar) titleSolar.textContent = `${current.getYear()}年${current.getMonth()}月`;

    let html = '';
    const offset = days[0].getWeek();
    for (let i = 0; i < offset; i++) {
      html += '<div class="daoli-day-cell daoli-cell-empty"></div>';
    }

    const todayYmd = lunar.Solar.fromDate(new Date()).toYmd();

    days.forEach((d: any) => {
      const dl = d.getLunar();
      const dt = lunar.Tao.fromLunar(dl);
      const fests = dt.getFestivals().map((f: any) => daoFix(f.getName()));
      const isToday = d.toYmd() === todayYmd;

      html += `<a href="/huangli?date=${d.toYmd()}" class="daoli-day-cell${isToday ? ' daoli-today' : ''}">` +
        '<div class="daoli-ss-box">' +
        (dt.isDaySanYuan() ? '<b class="daoli-ss-yuan">三元</b>' : '') +
        (dt.isDaySanHui() ? '<b class="daoli-ss-hui">三会</b>' : '') +
        (dt.isDayWuLa() ? '<b class="daoli-ss-la">五腊</b>' : '') +
        ((dt.isDayMingWu() || dt.isDayAnWu()) ? '<b class="daoli-ss-wu">戊日</b>' : '') +
        '</div>' +
        '<div class="daoli-date-v-box">' +
        `<span class="daoli-s-num">${d.getDay()}</span>` +
        `<span class="daoli-l-num">${dl.getDay() === 1 ? `${dl.getMonthInChinese()}月` : dl.getDayInChinese()}</span>` +
        '</div>' +
        '<div class="daoli-fest-row">' +
        (fests.length > 0 ? `<div class="daoli-fest-circle" data-tip="${fests.join('\n')}">节</div>` : '') +
        '</div>' +
        '</a>';
    });

    box.innerHTML = html;
  }

  const gridBox = document.getElementById('daoli-grid-box');
  gridBox?.addEventListener('mouseover', (e) => {
    const target = (e.target as HTMLElement)?.closest?.('.daoli-fest-circle') as HTMLElement | null;
    if (!target) return;
    const text = target.getAttribute('data-tip');
    if (!text) return;
    tipEl.textContent = text;
    tipEl.style.display = 'block';
    const rect = target.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    let top = rect.top - tipRect.height - 8;
    if (left < 5) left = 5;
    if (left + tipRect.width > window.innerWidth - 5) left = window.innerWidth - tipRect.width - 5;
    if (top < 5) top = rect.bottom + 8;
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  }, { signal });

  gridBox?.addEventListener('mouseout', (e) => {
    const related = (e as MouseEvent).relatedTarget as Element | null;
    if (!related || !related.closest?.('.daoli-fest-circle')) {
      tipEl.style.display = 'none';
    }
  }, { signal });

  document.getElementById('daoli-p-btn')?.addEventListener('click', () => {
    if (!current) return;
    current = current.next(-1);
    render();
  }, { signal });

  document.getElementById('daoli-n-btn')?.addEventListener('click', () => {
    if (!current) return;
    current = current.next(1);
    render();
  }, { signal });

  let tries = 0;
  let timer = 0;
  const init = () => {
    try {
      render();
    } catch (e) {
      console.error('道历渲染失败:', e);
    }
  };
  if (lunar.SolarMonth && lunar.Solar && lunar.Tao) {
    init();
  } else {
    timer = window.setInterval(() => {
      if (lunar.SolarMonth && lunar.Solar && lunar.Tao) {
        window.clearInterval(timer);
        init();
      } else if (++tries > 50) {
        window.clearInterval(timer);
        console.error('lunar.js 未加载');
      }
    }, 200);
  }

  cleanup = () => {
    window.clearInterval(timer);
    tipEl.remove();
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
