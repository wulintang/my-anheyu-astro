const API_BASE = 'https://cdn.wulintang.net/api/weather_api.php';
const BLOG_LAT = 32.124452;
const BLOG_LNG = 120.932663;

interface WelcomeConfig {
  hitokoto: boolean;
  hitokotoApi: string;
  typingEffect: boolean;
  typingSpeed: number;
}

interface VisitorInfo {
  ip: string;
  address: string;
  latitude: number | string;
  longitude: number | string;
  isp?: string;
}

let cleanup: (() => void) | undefined;

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function calcDistance(lat: number | string, lng: number | string): string {
  const la = Number(lat);
  const ln = Number(lng);
  if (!la || !ln || isNaN(la) || isNaN(ln)) return '未知';
  const R = 6371;
  const dLat = (la - BLOG_LAT) * Math.PI / 180;
  const dLng = (ln - BLOG_LNG) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(BLOG_LAT * Math.PI / 180) * Math.cos(la * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '凌晨好🌙，夜深了注意休息~';
  if (h < 9) return '早上好🌤️，一日之计在于晨';
  if (h < 12) return '上午好☀️，工作顺利~';
  if (h < 14) return '中午好🍱，记得午休喔~';
  if (h < 17) return '下午好🕞，饮茶先啦！';
  if (h < 19) return '傍晚好🌇，记得按时吃饭~';
  if (h < 22) return '晚上好🌙，夜生活嗨起来！';
  return '夜深了🌛，早点休息吧~';
}

function getRegionGreeting(country: string, province: string, city: string): string {
  if (!country) return '神秘的访客，欢迎来到我的小站~';

  const foreignGreetings: Record<string, string> = {
    '日本': 'よろしく，一起去看樱花吗',
    '美国': 'Let us live in peace!',
    '英国': '想同你一起夜乘伦敦眼',
    '俄罗斯': '干了这瓶伏特加！',
    '法国': "C'est La Vie",
    '德国': 'Die Zeit verging im Fluge.',
    '澳大利亚': '一起去大堡礁吧！',
    '加拿大': '拾起一片枫叶赠予你',
    '韩国': '안녕하세요，一起去首尔塔吧',
    '新加坡': '花园城市欢迎你~',
    '泰国': '萨瓦迪卡，泰国欢迎你~'
  };

  if (foreignGreetings[country]) return foreignGreetings[country];
  if (country !== '中国') return '带我去你的国家逛逛吧~';

  const directGreetings: Record<string, string> = {
    '北京': '北——京——欢迎你~~~',
    '上海': '走在外滩，感受历史与现代的交融。',
    '天津': '来天津，尝尝狗不理包子~',
    '重庆': '山城重庆，火锅与夜景都很美！',
    '香港': '购物天堂香港，买买买！',
    '澳门': '澳门，东方蒙特卡洛~',
    '台湾': '宝岛台湾，夜市小吃超赞！'
  };

  if (directGreetings[province]) return directGreetings[province];

  const provinceGreetings: Record<string, Record<string, string>> = {
    '广东': {
      '广州': '看小蛮腰，喝早茶了嘛~',
      '深圳': '来深圳，感受科技与活力！',
      '珠海': '浪漫之城珠海，海风轻拂。',
      '东莞': '东莞，制造业之都，经济活跃。',
      '佛山': '佛山，武术之乡，陶瓷文化深厚。',
      '湛江': '湛江，南海之滨，海鲜美味。',
      '_default': '带你感受广东的热情与美食！'
    },
    '浙江': {
      '杭州': '西湖美景，三月天~',
      '宁波': '来宁波，感受大海的气息。',
      '温州': '温州人杰地灵，商贸繁荣。',
      '绍兴': '绍兴，酒乡文化，古韵悠长。',
      '湖州': '湖州，太湖之滨，风景如画。',
      '_default': '这里是浙江，充满江南的韵味！'
    },
    '四川': {
      '成都': '宽窄巷子，成都慢生活。',
      '绵阳': '享受科技城的宁静与创新。',
      '自贡': '自贡的盐文化与灯会，独具魅力。',
      '德阳': '德阳，历史悠久，文化底蕴深厚。',
      '乐山': '乐山大佛，世界文化遗产。',
      '_default': '来四川，品麻辣火锅，赏壮丽山河。'
    },
    '江苏': {
      '南京': '天下文枢，博爱南京',
      '无锡': '太湖明珠，江南盛地',
      '徐州': '快哉徐州，国潮汉风',
      '常州': '常州，教我如何不想她',
      '苏州': '人间天堂，福气苏州',
      '连云港': '大圣故里，西游胜境',
      '淮安': '运河三千里，醉美是淮安',
      '盐城': '盐城，一个让人打开心扉的地方',
      '扬州': '来扬州，行大运',
      '镇江': '镇江，一个美得让您吃醋的地方',
      '泰州': '泰州太美，顺风顺水',
      '宿迁': '项王故里，中国酒都，水润之城',
      '南通': '江海有情，南通有请',
      '_default': '水韵江苏，等你来发现！'
    }
  };

  const prov = province.replace(/省$|自治区$|回族自治区$|维吾尔自治区$|壮族自治区$/g, '');
  if (provinceGreetings[prov]) {
    const cityMap = provinceGreetings[prov];
    if (city && cityMap[city]) return cityMap[city];
    if (city) {
      const cityName = city.replace(/市$/, '');
      if (cityMap[cityName]) return cityMap[cityName];
    }
    return cityMap['_default'] || '带我去你的城市逛逛吧！';
  }

  return '带我去你的城市逛逛吧！';
}

function maskIp(ip: string): string {
  const s = String(ip || '');
  if (!s) return '未知';
  if (s.indexOf(':') >= 0) {
    const parts = s.split(':');
    if (parts.length <= 2) return s;
    return parts.map((p, i) => (i === 0 || i === parts.length - 1) ? p : '*').join(':');
  }
  const parts4 = s.split('.');
  if (parts4.length !== 4) return s;
  return `${parts4[0]}.*.*.${parts4[3]}`;
}

function parseAddress(address: string): { country: string; province: string; city: string } {
  const s = String(address || '').trim();
  const country = s.startsWith('中国') ? '中国' : s.split(/[\s省市]/)[0] || '';
  const rest = s.startsWith('中国') ? s.slice(2) : s;
  const provinces = ['北京', '上海', '天津', '重庆', '香港', '澳门', '台湾', '河北', '山西', '辽宁', '吉林', '黑龙江', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '海南', '四川', '贵州', '云南', '陕西', '甘肃', '青海', '内蒙古', '广西', '西藏', '宁夏', '新疆'];
  let province = '';
  let city = '';
  for (const p of provinces) {
    const idx = rest.indexOf(p);
    if (idx < 0) continue;
    province = p;
    const tail = rest.slice(idx + p.length).replace(/^(省|自治区|回族自治区|维吾尔自治区|壮族自治区|市)/, '');
    const match = tail.match(/^([\u4e00-\u9fa5]{2,12}?)(市|地区|自治州|县|区)/);
    if (match) city = match[1];
    break;
  }
  return { country, province, city };
}

function renderDynamic(root: HTMLElement, visitor: VisitorInfo): void {
  const target = root.querySelector<HTMLElement>('[data-welcome-dynamic]');
  if (!target) return;

  const parsed = parseAddress(visitor.address);
  const location = parsed.province
    ? [parsed.province, parsed.city].filter(Boolean).join(' ')
    : (visitor.address || '神秘地区');
  const dist = calcDistance(visitor.latitude, visitor.longitude);
  const address = visitor.address || '--';
  const ipRaw = visitor.ip || '未知';
  const ipDisplay = escapeHtml(maskIp(ipRaw));
  const ipFullEsc = escapeHtml(ipRaw);
  const isp = escapeHtml(visitor.isp || '未知');

  target.innerHTML =
    '<div class="welcome-info-greeting">' +
      '<p>欢迎你~ 来自 <span class="welcome-info-highlight">' + escapeHtml(location) + '</span> 的小伙伴，你好呀!</p>' +
      '<p>你目前距博主约 <span class="welcome-info-highlight">' + escapeHtml(dist) + ' 公里</span></p>' +
      '<p>' + getTimeGreeting() + '</p>' +
      '<p class="welcome-info-tip">Tip：<span class="welcome-info-highlight">' + escapeHtml(getRegionGreeting(parsed.country, parsed.province, parsed.city)) + '</span> 🍂</p>' +
    '</div>' +
    '<div class="welcome-info-detail">' +
      '<div class="welcome-info-detail-panel" data-welcome-panel hidden>' +
        '<div class="welcome-info-detail-row"><span class="welcome-info-detail-label">IP</span><span class="welcome-info-detail-value" title="' + ipFullEsc + '">' + ipDisplay + '</span></div>' +
        '<div class="welcome-info-detail-row"><span class="welcome-info-detail-label">地址</span><span class="welcome-info-detail-value">' + escapeHtml(address) + '</span></div>' +
        '<div class="welcome-info-detail-row"><span class="welcome-info-detail-label">运营商</span><span class="welcome-info-detail-value">' + isp + '</span></div>' +
      '</div>' +
      '<button type="button" class="welcome-info-toggle" data-welcome-toggle>' +
        '<span class="welcome-info-toggle-icon" aria-hidden="true">▼</span><span data-welcome-toggle-text>展开来访详情</span>' +
      '</button>' +
    '</div>';

  const btn = target.querySelector<HTMLButtonElement>('[data-welcome-toggle]');
  const panel = target.querySelector<HTMLElement>('[data-welcome-panel]');
  const text = target.querySelector<HTMLElement>('[data-welcome-toggle-text]');
  if (btn && panel) {
    btn.addEventListener('click', () => {
      const isOpen = !panel.hidden;
      panel.hidden = isOpen;
      btn.classList.toggle('expanded', !isOpen);
      if (text) text.textContent = isOpen ? '展开来访详情' : '收起来访详情';
    });
  }
}

async function fetchVisitor(ac: AbortController): Promise<VisitorInfo> {
  try {
    const res = await fetch(`${API_BASE}?action=visitor_info`, { signal: ac.signal });
    const result = await res.json();
    if (result?.code === '200' && result.data) {
      return {
        ip: result.data.ip || '未知',
        address: result.data.address || '',
        latitude: result.data.latitude || '',
        longitude: result.data.longitude || '',
        isp: result.data.isp || ''
      };
    }
  } catch {
    if (ac.signal.aborted) throw new Error('aborted');
  }

  try {
    const res = await fetch('/api/public/weather/ip-location', { signal: ac.signal });
    const result = await res.json();
    const info = result?.data;
    if (result?.code === 200 && info?.longitude && info?.latitude) {
      return { ip: '未知', address: '', latitude: info.latitude, longitude: info.longitude };
    }
  } catch {
    if (ac.signal.aborted) throw new Error('aborted');
  }

  return { ip: '未知', address: '', latitude: '', longitude: '' };
}

function mount(): void {
  const root = document.querySelector<HTMLElement>('[data-welcome-info]');
  if (!root) return;

  let raw = '{}';
  try {
    raw = root.dataset.welcomeInfo || '{}';
  } catch {
    raw = '{}';
  }
  let cfg: WelcomeConfig = { hitokoto: false, hitokotoApi: '', typingEffect: false, typingSpeed: 100 };
  try {
    cfg = { ...cfg, ...JSON.parse(raw) };
  } catch {
    cfg = { hitokoto: false, hitokotoApi: '', typingEffect: false, typingSpeed: 100 };
  }

  const ac = new AbortController();
  const timers: number[] = [];

  renderDynamic(root, { ip: '未知', address: '', latitude: '', longitude: '' });

  fetchVisitor(ac).then((visitor) => {
    if (!ac.signal.aborted) renderDynamic(root, visitor);
  }).catch(() => {});

  const hitokotoEl = root.querySelector<HTMLElement>('[data-welcome-hitokoto]');
  if (cfg.hitokoto && cfg.hitokotoApi && hitokotoEl) {
    fetch(cfg.hitokotoApi, { signal: ac.signal })
      .then((r) => r.json())
      .then((data) => {
        const text = String(data?.hitokoto || '');
        if (!text || ac.signal.aborted) return;
        hitokotoEl.hidden = false;
        if (!cfg.typingEffect) {
          hitokotoEl.textContent = text;
          return;
        }
        const chars = Array.from(text);
        let index = 0;
        hitokotoEl.textContent = '';
        const speed = Math.max(10, Number(cfg.typingSpeed) || 100);
        const timer = window.setInterval(() => {
          if (ac.signal.aborted || index >= chars.length) {
            window.clearInterval(timer);
            return;
          }
          hitokotoEl.textContent += chars[index];
          index += 1;
        }, speed);
        timers.push(timer);
      })
      .catch(() => {});
  }

  cleanup = () => {
    ac.abort();
    timers.forEach((id) => window.clearInterval(id));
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
