const API_URL = 'https://cdn.wulintang.net/steam/';
const SKELETON_MS = 800;

let liveTimer: number | null = null;
let alive = true;

function esc(s: unknown): string {
  const d = document.createElement('div');
  d.textContent = String(s ?? '');
  return d.innerHTML;
}

function escAttr(s: unknown): string {
  return esc(s).replace(/"/g, '&quot;');
}

function fmtDate(t: number): string {
  if (!t) return '';
  const d = new Date(t * 1000);
  return `${d.getFullYear()}-${`0${d.getMonth() + 1}`.slice(-2)}-${`0${d.getDate()}`.slice(-2)}`;
}

function skeletonHTML(n: number): string {
  let s = '<div class="sk-player card"><div class="st-player-left"><div class="st-skel sk-ava"></div><div class="sk-lines"><div class="st-skel sk-line sk-w50"></div><div class="st-skel sk-line sk-w70"></div><div class="st-skel sk-line sk-w40"></div></div></div><div class="st-tabs"><div class="st-skel sk-line sk-w70"></div><div class="st-skel sk-line sk-w70"></div><div class="st-skel sk-line sk-w70"></div></div></div>';
  s += '<div data-steam-games>';
  for (let i = 0; i < n; i++) {
    s += '<div class="st-skel sk-game card"><div class="st-skel sk-pic"></div><div class="sk-ginfo"><div class="st-skel sk-line sk-w70"></div><div class="st-skel sk-line sk-w40"></div><div class="sk-btns"><div class="st-skel sk-btn"></div><div class="st-skel sk-btn"></div></div></div></div>';
  }
  return `${s}</div>`;
}

function achievementsPanel(d: any): string {
  const achGames = (d.games || []).filter((g: any) => g.achievements && g.achievements.length);
  if (!achGames.length) return '<div class="st-empty">暂无成就数据</div>';
  let html = '';
  achGames.forEach((g: any) => {
    const got = g.achievements.filter((a: any) => a.achieved);
    if (!got.length) return;
    html += `<div class="st-ach-game card" data-appid="${escAttr(String(g.appid))}">`;
    html += `<div class="st-ach-head st-ach-toggle"><span class="st-ach-game-name">${esc(g.name)}</span><span class="st-ach-right"><span class="st-ach-count">${got.length} / ${g.achievements.length} 已解锁</span><button class="st-ach-refresh" type="button" data-appid="${escAttr(String(g.appid))}" title="刷新图标" aria-label="刷新图标"><iconify-icon icon="lucide:refresh-cw" width="0.875em" height="0.875em" aria-hidden="true"></iconify-icon></button><span class="st-ach-caret">▸</span></span></div>`;
    html += '<div class="st-ach-body" data-done="0" style="display:none"></div>';
    html += '</div>';
  });
  return html;
}

function buildAchGrid(g: any): string {
  const got = (g.achievements || []).filter((a: any) => a.achieved);
  let html = '<div class="st-ach-grid">';
  got.forEach((a: any) => {
    const tip = `<div class="st-ach-tip"><b>${esc(a.name)}</b>${a.desc ? esc(a.desc) : ''}</div>`;
    html += `<div class="st-ach-item st-ach-unlocked"><div class="st-ach-ico"><img data-url="${escAttr(a.icon || '')}" alt=""></div><div class="st-ach-name">${esc(a.name)}</div>${tip}</div>`;
  });
  return `${html}</div>`;
}

function realHTML(d: any): string {
  const p = d.profile;
  let html = '';
  const totalUnl = (d.games || []).reduce((sum: number, g: any) => sum + (g.achievements ? g.achievements.filter((a: any) => a.achieved).length : 0), 0);
  if (p) {
    html += '<div class="st-player card"><div class="st-player-left">';
    html += `<div class="st-player-avatar"><img data-url="${escAttr(p.avatar || '')}" alt=""></div>`;
    html += '<div class="st-player-info">';
    html += `<div class="st-player-name">${esc(p.name)}${p.level != null ? ` <span class="st-level">Lv.${esc(p.level)}</span>` : ''}</div>`;
    html += `<div class="st-player-status"><span class="st-dot ${p.online ? 'on' : 'off'}"></span> ${p.online ? (p.game ? `游戏中：${esc(p.game)}` : '在线') : '离线'}</div>`;
    const yrs = p.created ? ((Date.now() / 1000 - p.created) / 31557600).toFixed(1) : '';
    const meta: string[] = [];
    if (p.created) meta.push(`<span title="加入 Steam ${yrs} 年">注册于 ${fmtDate(p.created)}</span>`);
    if (p.country) meta.push(`地区 ${esc(p.country)}`);
    if (meta.length) html += `<div class="st-player-meta">${meta.join(' · ')}</div>`;
    html += '</div></div>';
    const gameCount = (d.games || []).length;
    const friendsCount = d.friends_count || 0;
    html += '<div class="st-tabs">';
    html += `<button class="st-tab active" data-tab="games">游戏 <b>${esc(gameCount)}</b></button>`;
    html += `<button class="st-tab" data-tab="friends">好友 <b>${esc(friendsCount)}</b></button>`;
    html += `<button class="st-tab" data-tab="achievements">成就 <b>${esc(totalUnl)}</b></button>`;
    html += '</div></div>';
  }
  html += '<div class="st-panels">';
  html += '<div class="st-panel active" data-panel="games"><div data-steam-games>';
  (d.games || []).forEach((g: any) => {
    html += '<div class="steam-game-item card"><div class="steam-game-picture">';
    if (g.price) {
      const pr = g.price;
      const prTxt = pr.free ? '免费' : pr.final || '';
      const prOld = !pr.free && pr.initial ? `<span class="old">${esc(pr.initial)}</span>` : '';
      html += `<div class="st-price-ribbon">${esc(prTxt)}${prOld}</div>`;
    }
    html += `<img data-url="${escAttr(g.img || '')}" alt=""></div>`;
    html += '<div class="steam-game-info">';
    html += `<div class="steam-game-title"><a href="https://store.steampowered.com/app/${escAttr(String(g.appid))}" rel="nofollow">${esc(g.name)}</a></div>`;
    html += `<div class="steam-game-meta"><span>总时数<em>${esc(g.hours)}</em>小时</span></div>`;
    html += '<div class="steam-game-link">';
    html += `<a class="steam-game-button" href="https://store.steampowered.com/app/${escAttr(String(g.appid))}" rel="nofollow">商店页面</a>`;
    html += `<a class="steam-game-button" href="https://steamcommunity.com/app/${escAttr(String(g.appid))}/discussions" rel="nofollow">社区交流</a>`;
    html += `<a class="steam-game-button" href="https://steamcommunity.com/search/groups/?text=${encodeURIComponent(g.name)}" rel="nofollow">查找社组</a>`;
    html += `<a class="steam-game-button" href="https://store.steampowered.com/news/?appids=${escAttr(String(g.appid))}" rel="nofollow">相关新闻</a>`;
    html += '</div></div></div>';
  });
  html += '</div></div>';
  html += '<div class="st-panel" data-panel="friends">';
  if (!(d.friends || []).length) {
    html += '<div class="st-empty">好友列表未公开</div>';
  } else {
    html += '<div class="st-grid">';
    (d.friends || []).forEach((f: any) => {
      html += `<div class="st-friend-item card"><div class="st-friend-ava"><img data-url="${escAttr(f.avatar || '')}" alt=""></div><div class="st-friend-name" title="${esc(f.name || '')}">${esc(f.name || f.steamid)}</div><div class="st-friend-since">${f.since ? `加友 ${fmtDate(f.since)}` : ''}</div></div>`;
    });
    html += '</div>';
  }
  html += '</div>';
  html += `<div class="st-panel" data-panel="achievements">${achievementsPanel(d)}</div>`;
  html += '</div>';
  return html;
}

function fetchJSON(url: string, tries = 3): Promise<any> {
  return fetch(url, { cache: 'no-store' }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text().then((txt) => {
      try {
        return JSON.parse(txt);
      } catch {
        if (tries > 1) return fetchJSON(url, tries - 1);
        throw new Error('返回内容不是 JSON');
      }
    });
  });
}

function loadImages(root: HTMLElement): void {
  const imgs = Array.from(root.querySelectorAll<HTMLImageElement>('img[data-url]'));
  if (!imgs.length) return;
  if (!('caches' in window)) {
    imgs.forEach((img) => {
      const u = img.getAttribute('data-url');
      if (u) {
        img.src = u;
        img.removeAttribute('data-url');
      }
    });
    return;
  }
  const CACHE = 'steam-imgs-v1';
  imgs.forEach((img) => {
    const url = img.getAttribute('data-url');
    if (!url) return;
    const loadOne = (u: string, attempt: number): void => {
      if (!alive) return;
      caches.open(CACHE).then((c) => c.match(u)).then((hit) => {
        if (hit) return hit.blob().then((b) => ({ blob: b, cached: true }));
        return fetch(u, { cache: 'no-store' }).then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.blob().then((b) => ({ blob: b, cached: false }));
        });
      }).then((res) => {
        const objUrl = URL.createObjectURL(res.blob);
        return new Promise<string>((resolve, reject) => {
          const test = new Image();
          test.onload = () => resolve(objUrl);
          test.onerror = () => {
            URL.revokeObjectURL(objUrl);
            reject(new Error('not image'));
          };
          test.src = objUrl;
        }).then((validUrl) => {
          if (!alive) return;
          img.src = validUrl;
          img.removeAttribute('data-url');
          if (!res.cached) {
            caches.open(CACHE).then((c) => c.put(u, new Response(res.blob, { headers: { 'Content-Type': 'image/webp' } })));
          }
        });
      }).catch(() => {
        if (attempt > 1) setTimeout(() => loadOne(u, attempt - 1), 600 * (4 - attempt));
      });
    };
    loadOne(url, 6);
  });
}

function bindTabs(wrap: HTMLElement): void {
  wrap.querySelectorAll<HTMLButtonElement>('.st-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.getAttribute('data-tab');
      wrap.querySelectorAll('.st-tab').forEach((b) => b.classList.toggle('active', b === btn));
      wrap.querySelectorAll('.st-panel').forEach((p) => p.classList.toggle('active', p.getAttribute('data-panel') === t));
    });
  });
}

function bindAchievements(wrap: HTMLElement, d: any): void {
  const panel = wrap.querySelector<HTMLElement>('.st-panel[data-panel="achievements"]');
  if (!panel) return;
  panel.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const rf = target.closest<HTMLElement>('.st-ach-refresh');
    if (rf) {
      const appid = rf.getAttribute('data-appid');
      const g = (d.games || []).filter((x: any) => String(x.appid) === String(appid))[0];
      const body = rf.closest<HTMLElement>('.st-ach-game')?.querySelector<HTMLElement>('.st-ach-body');
      if (g && body) {
        body.innerHTML = buildAchGrid(g);
        loadImages(body);
      }
      return;
    }
    const head = target.closest<HTMLElement>('.st-ach-toggle');
    if (!head) return;
    const game = head.parentElement as HTMLElement;
    const body = game.querySelector<HTMLElement>('.st-ach-body');
    if (!body) return;
    if (body.style.display === 'none') {
      panel.querySelectorAll<HTMLElement>('.st-ach-body').forEach((b) => {
        if (b !== body && b.style.display !== 'none') {
          b.style.display = 'none';
          b.parentElement?.querySelector('.st-ach-toggle')?.classList.remove('open');
        }
      });
      if (body.getAttribute('data-done') === '0') {
        const appid = game.getAttribute('data-appid');
        const g = (d.games || []).filter((x: any) => String(x.appid) === String(appid))[0];
        if (g) {
          body.innerHTML = buildAchGrid(g);
          loadImages(body);
        }
        body.setAttribute('data-done', '1');
      }
      body.style.display = 'block';
      head.classList.add('open');
    } else {
      body.style.display = 'none';
      head.classList.remove('open');
    }
  });
}

function setStatus(wrap: HTMLElement, online: boolean, game: string): void {
  const st = wrap.querySelector<HTMLElement>('.st-player-status');
  if (!st) return;
  const label = online ? (game ? `游戏中：${esc(game)}` : '在线') : '离线';
  st.innerHTML = `<span class="st-dot ${online ? 'on' : 'off'}"></span> ${label}`;
}

function refreshLive(wrap: HTMLElement, retry: boolean): void {
  fetchJSON(`${API_URL}?live=1`).then((l) => {
    if (!l || !l.ok) {
      if (!retry) setTimeout(() => refreshLive(wrap, true), 2000);
      return;
    }
    setStatus(wrap, l.online, l.game);
  }).catch(() => {
    if (!retry) setTimeout(() => refreshLive(wrap, true), 2000);
  });
}

function startLivePolling(wrap: HTMLElement): void {
  if (liveTimer != null) return;
  liveTimer = window.setInterval(() => {
    if (!alive || !document.body.contains(wrap)) {
      if (liveTimer != null) clearInterval(liveTimer);
      liveTimer = null;
      return;
    }
    refreshLive(wrap);
  }, 120000);
}

function render(wrap: HTMLElement, real: HTMLElement): void {
  const start = Date.now();
  fetchJSON(API_URL).then((d) => {
    if (!alive) return;
    if (d && (d.ok || (d.games && d.games.length))) {
      real.innerHTML = realHTML(d);
      const wait = Math.max(0, SKELETON_MS - (Date.now() - start));
      setTimeout(() => {
        if (!alive) return;
        wrap.classList.add('loaded');
        bindTabs(wrap);
        bindAchievements(wrap, d);
        loadImages(wrap);
        refreshLive(wrap, false);
        startLivePolling(wrap);
      }, wait);
    } else {
      real.innerHTML = '<div class="st-error">Steam 数据暂不可用，请稍后刷新。</div>';
      wrap.classList.add('loaded');
    }
  }).catch((err) => {
    if (!alive) return;
    real.innerHTML = `<div class="st-error">Steam 数据加载失败：${esc(err.message)}<br><button class="st-retry" type="button">点击重试</button></div>`;
    wrap.classList.add('loaded');
    real.querySelector('.st-retry')?.addEventListener('click', () => {
      wrap.innerHTML = `<div data-steam-skeleton>${skeletonHTML(6)}</div><div data-steam-real></div>`;
      const next = wrap.querySelector<HTMLElement>('[data-steam-real]');
      wrap.classList.remove('loaded');
      if (next) render(wrap, next);
    });
  });
}

function mount(): void {
  const wrap = document.querySelector<HTMLElement>('[data-steam-mount]');
  if (!wrap || wrap.dataset.ready === '1') return;
  wrap.dataset.ready = '1';
  alive = true;
  wrap.innerHTML = `<div data-steam-skeleton>${skeletonHTML(6)}</div><div data-steam-real></div>`;
  const real = wrap.querySelector<HTMLElement>('[data-steam-real]');
  if (!real) return;
  render(wrap, real);
}

function destroy(): void {
  alive = false;
  if (liveTimer != null) {
    clearInterval(liveTimer);
    liveTimer = null;
  }
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', destroy);
