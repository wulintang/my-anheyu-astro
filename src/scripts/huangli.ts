type LunarApi = Record<string, any>;

const lunar = globalThis as unknown as LunarApi;
const LUNAR_SRC = 'https://img.blog.dao.js.cn/js/lunar.js';

let cleanup: (() => void) | undefined;

function ensureLunarScript(): void {
  if (document.getElementById('huangli-lunar-script')) return;
  const tag = document.createElement('script');
  tag.id = 'huangli-lunar-script';
  tag.src = LUNAR_SRC;
  tag.defer = true;
  document.body.appendChild(tag);
}

function mount(): void {
  const root = document.getElementById('huangli-generated');
  if (!root) return;

  ensureLunarScript();

  const ac = new AbortController();
  const { signal } = ac;

  const urlParams = new URLSearchParams(window.location.search);
  const dateParam = urlParams.get('date');
  let initialDate = new Date();
  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const parts = dateParam.split('-');
    initialDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  }

  const cur = {
    y: initialDate.getFullYear(),
    m: initialDate.getMonth() + 1,
    d: initialDate.getDate()
  };
  const originalTitle = document.title;
  const seM = document.getElementById('seM') as HTMLSelectElement | null;

  if (seM && !seM.options.length) {
    for (let mi = 1; mi <= 12; mi++) {
      const opt = document.createElement('option');
      opt.value = String(mi);
      opt.textContent = String(mi);
      seM.appendChild(opt);
    }
  }

  const daoFix = (str: string) => str.replace(/太乙/g, '太一').replace(/歳/g, '嵗');
  const pad = (n: number) => String(n).padStart(2, '0');
  const byId = (id: string) => document.getElementById(id);
  const setText = (id: string, text: string) => {
    const el = byId(id);
    if (el) el.textContent = text;
  };
  const jieri = (text: string) => {
    const b = document.createElement('b');
    b.className = 'laohuangli-jieri';
    b.textContent = text;
    return b;
  };
  const fill = (id: string, arr: string[]) => {
    const el = byId(id);
    if (!el) return;
    const fragment = document.createDocumentFragment();
    arr.forEach((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      fragment.appendChild(li);
    });
    el.replaceChildren(fragment);
  };

  function syncUrl(): void {
    const dateStr = `${cur.y}-${pad(cur.m)}-${pad(cur.d)}`;
    const url = `${window.location.pathname}?date=${dateStr}`;
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history.replaceState(window.history.state, '', url);
    }
  }

  function render(): void {
    syncUrl();
    document.title = `${cur.y}年${cur.m}月${cur.d}日老黄历 - ${originalTitle}`;

    const sol = lunar.Solar.fromYmd(cur.y, cur.m, cur.d);
    const lun = sol.getLunar();
    const lunY = lunar.LunarYear.fromYear(lun.getYear());
    const tao = lunar.Tao.fromLunar(lun);
    const nowLunar = lunar.Lunar.fromDate(new Date());
    const timeZhi = nowLunar.getTimeZhi();

    const taoFestList = byId('taoFestList');
    if (taoFestList) {
      const nodes: HTMLElement[] = [];
      if (tao.isDaySanYuan()) nodes.push(jieri('三元'));
      if (tao.isDaySanHui()) nodes.push(jieri('三会'));
      if (tao.isDayWuLa()) nodes.push(jieri('五腊'));
      if (tao.isDayMingWu() || tao.isDayAnWu()) {
        nodes.push(jieri('戊日'));
        nodes.push(jieri('今日戊日，暂不朝真'));
      }
      const fests = tao.getFestivals();
      if (fests.length > 0) {
        fests.forEach((f: any) => nodes.push(jieri(daoFix(f.getName()))));
      }
      if (nodes.length > 0) {
        taoFestList.replaceChildren(document.createTextNode('道教节日：'), ...nodes);
      } else {
        taoFestList.replaceChildren(jieri('今日休息，暂无道教节日'));
      }
    }

    setText('vTaoist', daoFix(`道历${tao.toString()}${timeZhi}时`));
    setText('bigDay', String(cur.d));
    setText('vSolar', `公历 ${cur.y}年${cur.m}月${cur.d}日 星期${sol.getWeekInChinese()} ${sol.getXingZuo()}座`);

    setText('yGZ', `${lun.getYearInGanZhi()}年`);
    setText('ySX', `属${lun.getYearShengXiao()}`);
    setText('yNY', lun.getYearNaYin());
    setText('mGZ', `${lun.getMonthInGanZhi()}月`);
    setText('mSX', `属${lun.getMonthShengXiao()}`);
    setText('mNY', lun.getMonthNaYin());
    setText('dGZ', `${lun.getDayInGanZhi()}日`);
    setText('dSX', `属${lun.getDayShengXiao()}`);
    setText('dNY', lun.getDayNaYin());

    fill('list-yi', lun.getDayYi());
    fill('list-ji', lun.getDayJi());
    fill('list-jishen', lun.getDayJiShen());
    fill('list-xiongsha', lun.getDayXiongSha());

    const p = lun.getPrevJieQi(true);
    const n = lun.getNextJieQi(true);
    setText('pJq', `前节气: ${p.getName()} ${p.getSolar().toYmd()}`);
    setText('nJq', `后节气: ${n.getName()} ${n.getSolar().toYmd()}`);

    setText('pzG', lun.getPengZuGan());
    setText('pzZ', lun.getPengZuZhi());
    setText('vYM', lun.getSeason());
    setText('vYX', lun.getYueXiang());
    setText('vWH', `${lun.getHou()} ${lun.getWuHou()}`);

    setText('pXi', lun.getPositionXiDesc());
    setText('pFu', lun.getPositionFuDesc());
    setText('pCai', lun.getPositionCaiDesc());
    setText('pYa', lun.getPositionYangGuiDesc());
    setText('pYi', lun.getPositionYinGuiDesc());

    setText('kY', lun.getYearXunKong());
    setText('kM', lun.getMonthXunKong());
    setText('kD', lun.getDayXunKong());

    setText('vJX', lun.getDayNineStar().toString());
    setText('vXS', `${lun.getGong()}方${lun.getXiu()}${lun.getZheng()}${lun.getAnimal()}`);
    setText('vZS', lunY.getZhiShui());
    setText('vDJ', lunY.getDeJin());
    setText('vFB', lunY.getFenBing());
    setText('vGT', lunY.getGengTian());

    setText('dChong', `${lun.getDayShengXiao()}日冲${lun.getDayChongDesc()}`);
    setText('dZS', lun.getZhiXing());
    setText('dTS', `${lun.getDayTianShen()}(${lun.getDayTianShenType()})`);
    setText('mTai', lun.getMonthPositionTai());
    setText('dTai', lun.getDayPositionTai());
    setText('dSha', `岁煞${lun.getDaySha()}`);
    setText('vLY', lun.getLiuYao());
    setText('dLu', lun.getDayLu());

    const inY = document.getElementById('inY') as HTMLInputElement | null;
    const inD = document.getElementById('inD') as HTMLInputElement | null;
    if (inY) inY.value = String(cur.y);
    if (seM) seM.value = String(cur.m);
    if (inD) inD.value = String(cur.d);
  }

  function syncAllHeights(): void {
    const ids = ['box-yi', 'box-ji', 'box-jishen', 'box-xiongsha', 'box-grid1', 'box-grid2'];
    ids.forEach((id) => {
      const dom = byId(id);
      if (dom) dom.style.height = 'auto';
    });
    if (window.innerWidth <= 900) return;
    const group1 = ['box-yi', 'box-ji', 'box-grid1'];
    let maxH1 = 0;
    group1.forEach((id) => {
      const dom = byId(id);
      if (dom && dom.scrollHeight > maxH1) maxH1 = dom.scrollHeight;
    });
    group1.forEach((id) => {
      const dom = byId(id);
      if (dom) dom.style.height = `${maxH1}px`;
    });
    const group2 = ['box-jishen', 'box-xiongsha', 'box-grid2'];
    let maxH2 = 0;
    group2.forEach((id) => {
      const dom = byId(id);
      if (dom && dom.scrollHeight > maxH2) maxH2 = dom.scrollHeight;
    });
    group2.forEach((id) => {
      const dom = byId(id);
      if (dom) dom.style.height = `${maxH2}px`;
    });
  }

  const refresh = () => {
    render();
    window.setTimeout(syncAllHeights, 50);
  };

  function moveDay(n: number): void {
    const s = lunar.Solar.fromYmd(cur.y, cur.m, cur.d).next(n);
    cur.y = s.getYear();
    cur.m = s.getMonth();
    cur.d = s.getDay();
    refresh();
  }

  byId('arrowPrev')?.addEventListener('click', () => moveDay(-1), { signal });
  byId('arrowNext')?.addEventListener('click', () => moveDay(1), { signal });

  const inY = document.getElementById('inY') as HTMLInputElement | null;
  const inD = document.getElementById('inD') as HTMLInputElement | null;
  inY?.addEventListener('input', (event) => {
    const val = parseInt((event.target as HTMLInputElement).value);
    if (val) cur.y = val;
    refresh();
  }, { signal });

  seM?.addEventListener('change', (event) => {
    cur.m = parseInt((event.target as HTMLSelectElement).value);
    const maxD = lunar.SolarUtil.getDaysOfMonth(cur.y, cur.m);
    if (cur.d > maxD) cur.d = maxD;
    refresh();
  }, { signal });

  inD?.addEventListener('input', (event) => {
    const val = parseInt((event.target as HTMLInputElement).value);
    if (isNaN(val)) return;
    const maxD = lunar.SolarUtil.getDaysOfMonth(cur.y, cur.m);
    if (val > maxD) moveDay(1);
    else if (val < 1) moveDay(-1);
    else {
      cur.d = val;
      refresh();
    }
  }, { signal });

  window.addEventListener('resize', syncAllHeights, { signal });

  let tries = 0;
  let timer = 0;
  const init = () => {
    try {
      refresh();
    } catch (e) {
      console.error('老黄历渲染失败:', e);
    }
  };
  if (lunar.Solar) {
    init();
  } else {
    timer = window.setInterval(() => {
      if (lunar.Solar) {
        window.clearInterval(timer);
        init();
      } else if (++tries > 50) {
        window.clearInterval(timer);
        console.error('lunar.js 未加载');
      }
    }, 100);
  }

  cleanup = () => {
    window.clearInterval(timer);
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
