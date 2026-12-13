type WhoisJson = Record<string, any>;

const API = 'https://cdn.wulintang.net/whois/whois.php?domain=';
const RECENT_API = 'https://cdn.wulintang.net/whois/recent.php';

const TRANSLATE: Record<string, string> = {
  'Domain Name': '域名',
  'Registry Domain ID': '注册号',
  'Domain ID': '注册号',
  ROID: '注册号',
  'Registrant Name': '注册人',
  'Registrant Organization': '注册人',
  Registrant: '注册人',
  'Registrant Phone': '注册人联系方式',
  'Registrant Email': '注册人联系方式',
  'Registrant Contact': '注册人联系方式',
  Registrar: '注册商',
  'Sponsoring Registrar': '注册商',
  'Registrar Name': '注册商',
  'Domain Status': '域名状态',
  Status: '域名状态',
  'Name Server': '域名服务器',
  Nameservers: '域名服务器',
  'Name Servers': '域名服务器',
  'Creation Date': '注册时间',
  'Registered On': '注册时间',
  'Created On': '注册时间',
  'Domain Registration Date': '注册时间',
  'Registry Expiry Date': '到期时间',
  'Expiration Date': '到期时间',
  'Expiration Time': '到期时间',
  'Expires On': '到期时间',
  DNSSEC: 'DNSSEC',
  'DNSSEC Status': 'DNSSEC'
};

const MULTI_TLD = [
  'ac.cn', 'ac.uk', 'ah.cn', 'bj.cn', 'co.jp', 'co.nz', 'co.uk', 'com.ai', 'com.au', 'com.br',
  'com.cn', 'cq.cn', 'edu.cn', 'fj.cn', 'gd.cn', 'gov.cn', 'gov.uk', 'gs.cn', 'gx.cn', 'gz.cn',
  'ha.cn', 'hb.cn', 'he.cn', 'hi.cn', 'hl.cn', 'hk.cn', 'hn.cn', 'jl.cn', 'js.cn', 'jx.cn',
  'ln.cn', 'mil.cn', 'mo.cn', 'net.cn', 'nm.cn', 'nx.cn', 'org.cn', 'org.uk', 'qh.cn', 'sc.cn',
  'sd.cn', 'sh.cn', 'sn.cn', 'sx.cn', 'tj.cn', 'tw.cn', 'xj.cn', 'xz.cn', 'yn.cn', 'zj.cn'
];

let cleanup: (() => void) | undefined;
let recentAbort: AbortController | null = null;

function mount(): void {
  const root = document.getElementById('whois-generated');
  if (!root) return;

  const ac = new AbortController();
  const { signal } = ac;

  function esc(s: any): string {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);
  }

  function showInit(): void {
    const finalEl = document.getElementById('whoisPhaseFinal');
    if (finalEl) finalEl.innerHTML = '';
    setLoading(false);
  }

  function setLoading(on: boolean): void {
    const loading = document.getElementById('whoisLoading');
    if (loading) loading.classList.toggle('show', on);
  }

  function _pc_base(cp: number): number {
    if (cp - 48 < 10) return cp - 22;
    if (cp - 65 < 26) return cp - 65;
    if (cp - 97 < 26) return cp - 97;
    return 36;
  }

  function _pc_adapt(delta: number, numpoints: number, firsttime: boolean): number {
    let d = firsttime ? delta / 700 : delta >> 1;
    d += d / numpoints;
    let k = 0;
    for (; d > (36 * (26 - 1)) >> 1; k += 36) {
      d /= 36 - 1;
    }
    return Math.floor(k + (36 - 1 + 1) * d / (d + 38));
  }

  function _pc_decode(input: string): string | null {
    let n = 128;
    let i = 0;
    let bias = 72;
    const output: number[] = [];
    let idx = 0;
    while (idx < input.length) {
      const oldi = i;
      let w = 1;
      let k = 36;
      while (true) {
        if (idx >= input.length) return null;
        const digit = _pc_base(input.charCodeAt(idx++));
        if (digit >= 36) return null;
        i += digit * w;
        const t = k <= bias ? 1 : (k >= bias + 26 ? 26 : k - bias);
        if (digit < t) break;
        w *= 36 - t;
        k += 36;
      }
      const out = output.length + 1;
      bias = _pc_adapt(i - oldi, out, oldi === 0);
      n += Math.floor(i / out);
      i %= out;
      output.splice(i, 0, n);
      i++;
    }
    try {
      return String.fromCharCode.apply(null, output);
    } catch (e) {
      let s = '';
      for (let j = 0; j < output.length; j++) s += String.fromCharCode(output[j]);
      return s;
    }
  }

  function punycodeToUnicode(d: any): any {
    if (!d || typeof d !== 'string') return d;
    const parts = d.split('.');
    let changed = false;
    const out = parts.map((p) => {
      if (p.indexOf('xn--') !== 0) return p;
      const dec = _pc_decode(p.slice(4));
      if (dec && dec !== p) {
        changed = true;
        return dec;
      }
      return p;
    });
    return changed ? out.join('.') : d;
  }

  function displayNameOf(it: WhoisJson): string {
    if (it.domain_unicode && it.domain_unicode.indexOf('xn--') !== 0) return it.domain_unicode;
    const decoded = punycodeToUnicode(it.domain);
    if (decoded && decoded !== it.domain) return decoded;
    return it.domain;
  }

  let recentPage = 1;
  let recentPages = 1;

  function renderRecent(list: WhoisJson[]): void {
    const el = document.getElementById('whoisRecentList');
    if (!el) return;
    if (!list || !list.length) {
      el.innerHTML = '<div class="whois-recent-empty">暂无查询记录</div>';
      return;
    }
    let html = '';
    list.forEach((it) => {
      const region = it.region ? esc(it.region) : '未知地区';
      const shown = displayNameOf(it);
      const d = esc(shown);
      const link = location.origin + '/whois?domain=' + encodeURIComponent(shown);
      const time = it.time ? esc(it.time) : '';
      const ip = it.ip ? esc(it.ip) : '';
      const title = ip ? 'IP: ' + ip : '未知 IP';
      html += '<div class="whois-recent-item"><span class="r-text">来自&nbsp;<code title="' + title + '">' + region + '</code>&nbsp;的道友，查询了&nbsp;<a href="' + link + '">' + d + '</a>。</span>' + (time ? '<span class="whois-recent-time">' + time + '</span>' : '') + '</div>';
    });
    el.innerHTML = html;
  }

  function renderPager(j: WhoisJson): void {
    const pg = document.getElementById('whoisRecentPager');
    if (!pg) return;
    const page = j.page || recentPage;
    const totalPages = j.totalPages || 1;
    let html = '';
    if (totalPages > 1) {
      html += '<button type="button" data-pg="prev" ' + (page <= 1 ? 'disabled' : '') + '>上一页</button>';
      if (totalPages <= 5) {
        for (let i = 1; i <= totalPages; i++) {
          html += '<button type="button" data-pg="' + i + '" class="' + (i === page ? 'active' : '') + '">' + i + '</button>';
        }
      } else {
        html += '<button type="button" data-pg="1" class="' + (page === 1 ? 'active' : '') + '">1</button>';
        html += '<span class="pg-ellipsis">…</span>';
        html += '<button type="button" data-pg="' + totalPages + '" class="' + (page === totalPages ? 'active' : '') + '">' + totalPages + '</button>';
      }
      html += '<button type="button" data-pg="next" ' + (page >= totalPages ? 'disabled' : '') + '>下一页</button>';
      html += '<span class="pg-jump">第 <input type="number" min="1" max="' + totalPages + '" value="' + page + '" id="whoisPageJump"> 页</span>';
    }
    pg.innerHTML = html;
    bindPageJump();
  }

  function bindPageJump(): void {
    const inp = document.getElementById('whoisPageJump') as HTMLInputElement | null;
    if (!inp) return;
    function go() {
      let n = parseInt(inp ? inp.value : '', 10);
      if (isNaN(n) || n < 1) n = 1;
      if (n > recentPages) n = recentPages;
      loadRecent(n);
    }
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        go();
      }
    }, { signal });
    inp.addEventListener('blur', go, { signal });
  }

  function loadRecent(page?: number): void {
    if (typeof page === 'number') recentPage = page;
    const list = document.getElementById('whoisRecentList');
    if (list) list.innerHTML = '<div class="whois-recent-empty">加载中…</div>';
    recentAbort?.abort();
    recentAbort = new AbortController();
    fetch(RECENT_API + '?page=' + recentPage + '&pagesize=10&_=' + Date.now(), { cache: 'no-store', signal: recentAbort.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j && j.list) {
          renderRecent(j.list);
          if (typeof j.totalPages === 'number') recentPages = j.totalPages;
          renderPager(j);
        } else {
          renderRecent([]);
          renderPager({ total: 0, page: 1, totalPages: 1 });
        }
      })
      .catch((e) => {
        if (e && e.name === 'AbortError') return;
        renderRecent([]);
        renderPager({ total: 0, page: 1, totalPages: 1 });
      });
  }

  function addRecent(domain: string): void {
    try {
      fetch(RECENT_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: domain }),
        cache: 'no-store'
      }).catch(() => {});
    } catch (e) {}
  }

  function fmtExpiry(field: string, val: any): string {
    if (field !== '到期时间') return '';
    const m = String(val).match(/(\d{4})-(\d{2})-(\d{2})(?:\s+\d{2}:\d{2}:\d{2})?/);
    if (!m) return '';
    const d = new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T00:00:00Z').getTime();
    if (isNaN(d)) return '';
    const now = Date.now();
    const diff = d - now;
    if (diff < 0) return '<span class="whois-expiry expired">已过期</span>';
    const day = Math.floor(diff / 86400000);
    if (day <= 30) return '<span class="whois-expiry soon">' + day + ' 天后到期</span>';
    return '<span class="whois-expiry ok">' + day + ' 天后到期</span>';
  }

  function parseRows(html: string): Record<string, string[]> {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const groups: Record<string, string[]> = {};
    Array.from(tmp.querySelectorAll('tr')).forEach((tr) => {
      const tds = tr.querySelectorAll('td');
      if (tds.length < 2) return;
      const k = (tds[0].textContent || '').trim();
      if (!k) return;
      const cn = TRANSLATE[k] || k;
      if (!groups[cn]) groups[cn] = [];
      const valCell = tds[1];
      const pNodes = valCell.querySelectorAll('p');
      if (pNodes.length) {
        Array.from(pNodes).forEach((p) => {
          const t = (p.textContent || '').trim();
          if (t) groups[cn].push(t);
        });
      } else {
        const t = (valCell.textContent || '').trim();
        if (t) groups[cn].push(t);
      }
    });
    return groups;
  }

  function renderFields(html: string): string {
    const groups = parseRows(html);
    const keys = Object.keys(groups);
    if (keys.length === 0) return '';
    let rows = '';
    keys.forEach((cn) => {
      const vals = groups[cn];
      const joined = vals.map((v) => {
        let cell = esc(v);
        const badge = fmtExpiry(cn, v);
        if (badge) cell += ' ' + badge;
        return '<p>' + cell + '</p>';
      }).join('');
      rows += '<tr><td>' + esc(cn) + '</td><td>' + joined + '</td></tr>';
    });
    return '<table class="whois-tbl"><tbody>' + rows + '</tbody></table>';
  }

  function parseKind(html: string): string {
    if (!html) return 'unknown';
    if (/依照法律法规/.test(html)) return 'blocked';
    if (/该域名为注册局保留域名/.test(html)) return 'reserved';
    if (/该域名未注册/.test(html)) return 'nomatch';
    if (/无法获取该域名信息/.test(html)) return 'failed';
    const groups = parseRows(html);
    const keys = Object.keys(groups);
    if (keys.length < 1) return 'terms';
    const KEY = ['域名', 'Domain Name', '注册商', 'Registrar', '注册时间', 'Creation Date', '到期时间', 'Registry Expiry Date', 'Name Server', 'DNSSEC'];
    const hit = keys.filter((k) => KEY.some((p) => k.toLowerCase().indexOf(p.toLowerCase()) !== -1)).length;
    if (hit >= 2) return 'data';
    if (/Terms of Use|terms of use/i.test(html)) return 'terms';
    return 'unknown';
  }

  function renderFinal(html: string, mode: string, errMsg: string, unsupported: boolean): void {
    const container = document.getElementById('whoisPhaseFinal');
    if (!container) return;
    if (mode === 'err') {
      container.innerHTML = '<div class="whois-msg err">' + esc(errMsg || '接口请求失败') + '</div>';
      return;
    }
    if (unsupported) {
      container.innerHTML = '<div class="whois-msg info">' + html + '</div>';
      return;
    }
    if (!html) {
      container.innerHTML = '<div class="whois-msg err">接口未返回数据，请稍后重试。</div>';
      return;
    }
    const kind = parseKind(html);
    if (kind === 'blocked') {
      container.innerHTML = '<div class="whois-msg info">' + html + '</div>';
    } else if (kind === 'reserved') {
      container.innerHTML = '<div class="whois-msg info">' + html + '</div>';
    } else if (kind === 'nomatch') {
      container.innerHTML = '<div class="whois-msg ok">该域名未注册。</div>';
    } else if (kind === 'terms') {
      container.innerHTML = '<div class="whois-msg ok">该域名仅返回注册局条款，未包含公开注册字段。</div>';
    } else if (kind === 'failed') {
      container.innerHTML = '<div class="whois-msg err">后端查询失败，请稍后重试。</div>';
    } else if (kind === 'unknown') {
      container.innerHTML = '<div class="whois-msg info">接口返回了非标准格式，未识别到注册数据。</div>';
    } else {
      container.innerHTML = renderFields(html);
    }
  }

  function syncUrl(d: string): void {
    const url = new URL(window.location.href);
    url.searchParams.set('domain', d);
    const next = url.pathname + url.search;
    if (next !== window.location.pathname + window.location.search) {
      window.history.replaceState(window.history.state, '', next);
    }
  }

  function readDomain(): string {
    const p = new URLSearchParams(window.location.search);
    const d = p.get('domain');
    return d ? d.trim() : '';
  }

  function sanitizeDomain(raw: any): { ok: boolean; msg: string; domain: string } {
    let s = (raw || '').trim();
    if (!s) return { ok: false, msg: '请输入域名后再查询。', domain: '' };
    s = s.replace(/^[a-zA-Z][a-zA-Z0-9+\-.]*:\/\//, '');
    s = s.replace(/^\/+/, '').replace(/\/+$/, '');
    const cut = Math.min(
      s.indexOf('/') >= 0 ? s.indexOf('/') : s.length,
      s.indexOf('?') >= 0 ? s.indexOf('?') : s.length,
      s.indexOf('#') >= 0 ? s.indexOf('#') : s.length,
      s.indexOf(':') >= 0 ? s.indexOf(':') : s.length
    );
    if (cut < s.length) s = s.substring(0, cut);
    if (!s) return { ok: false, msg: '请输入域名后再查询。', domain: '' };
    const lower = s.toLowerCase();
    let parts = lower.split('.');
    const last2 = parts.slice(-2).join('.');
    const keep = MULTI_TLD.indexOf(last2) >= 0 ? 3 : 2;
    if (parts.length > keep) parts = parts.slice(-keep);
    return { ok: true, msg: '', domain: parts.join('.') };
  }

  function run(domain: string): void {
    let clean = domain;
    const r = sanitizeDomain(domain);
    if (r.ok) clean = r.domain;
    const input = document.getElementById('whoisInput') as HTMLInputElement | null;
    if (input) input.value = clean;
    syncUrl(clean);
    const submit = document.getElementById('whoisSubmit') as HTMLButtonElement | null;
    if (submit) submit.disabled = true;
    setLoading(true);
    fetch(API + encodeURIComponent(clean), { cache: 'no-store', signal })
      .then((res) => res.json())
      .then((j) => {
        if (j.domain) {
          clean = j.domain_unicode || j.domain;
          if (input) input.value = clean;
          syncUrl(j.domain_unicode || j.domain);
        }
        if (j.result && j.result.trim()) return { html: j.result, mode: 'real', err: '', unsupported: !!j.unsupported };
        throw new Error(j.error || '接口未返回数据');
      })
      .catch((e) => ({ html: '', mode: 'err', err: '接口请求失败：' + e.message, unsupported: false }))
      .then((res) => {
        setLoading(false);
        renderFinal(res.html, res.mode, res.err, res.unsupported);
        if (submit) submit.disabled = false;
        if (res.mode === 'real') {
          addRecent(clean);
          setTimeout(() => loadRecent(1), 1200);
        }
      });
  }

  const form = document.getElementById('whoisForm') as HTMLFormElement | null;
  const onSubmit = (e: Event) => {
    e.preventDefault();
    const input = document.getElementById('whoisInput') as HTMLInputElement | null;
    const r = sanitizeDomain(input ? input.value : '');
    if (!r.ok) {
      const c = document.getElementById('whoisPhaseFinal');
      if (c) c.innerHTML = '<div class="whois-msg err">' + esc(r.msg) + '</div>';
      return;
    }
    if (input) input.value = r.domain;
    run(r.domain);
  };
  form?.addEventListener('submit', onSubmit, { signal });
  const early = (window as any).__earlyNav;
  if (early) {
    early.submitReady = true;
    if (early.submitPending) {
      early.submitPending = false;
      form?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
  }

  document.getElementById('whoisRecentPager')?.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const btn = t.closest('button[data-pg]') as HTMLButtonElement | null;
    if (!btn) return;
    const pg = btn.getAttribute('data-pg');
    if (pg === 'prev') {
      if (recentPage > 1) loadRecent(recentPage - 1);
    } else if (pg === 'next') {
      if (recentPage < recentPages) loadRecent(recentPage + 1);
    } else {
      const n = parseInt(pg || '', 10);
      if (n >= 1) loadRecent(n);
    }
  }, { signal });

  const initR = sanitizeDomain(readDomain());
  const initD = initR.ok ? initR.domain : '';
  if (initD) {
    const input = document.getElementById('whoisInput') as HTMLInputElement | null;
    if (input) input.value = initD;
    run(initD);
  } else {
    showInit();
  }
  loadRecent(1);

  cleanup = () => {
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
