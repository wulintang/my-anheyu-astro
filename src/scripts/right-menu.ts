/**
 * 本站自定义右键菜单（对齐官方 RightMenu 的功能分组与开关语义）。
 * 开关：后台 DISABLE_RIGHT_MENU=1 或访客按 I 切到原生（data-custom-context=0）时，
 * 不拦截右键，使用浏览器原生菜单；否则显示本站菜单。
 * DOM 运行时创建，事件 document 委托，绑定一次，SPA 切页无需重绑；
 * 但菜单节点挂在 <body> 上会被 ClientRouter 的页面交换移除，必须按 isConnected 自愈重建。
 */
// 站内跳转走 Astro ClientRouter，避免整页刷新打断 Dock 正在播放的音乐。
import { navigate } from 'astro:transitions/client';

// SPA 切页会替换 <html>/<body>，模块级缓存的节点会失效；每次动态取当前节点。
const docRoot = () => document.documentElement;

interface MenuItem { id: string; icon: string; label: string }
interface Section { items: MenuItem[] }

let menu: HTMLElement | null = null;

function ensureMenu(): HTMLElement {
  // SPA 切页换了 <body>，旧菜单节点已脱离文档。只看引用非空会把菜单显示到
  // 一个不可见的旧节点上，表现为切页后右键彻底消失；这里按 isConnected 自愈。
  if (menu && menu.isConnected) return menu;
  if (!document.getElementById('site-right-menu-style')) {
    const style = document.createElement('style');
    style.id = 'site-right-menu-style';
    style.textContent = '#site-right-menu [data-menu-action]:hover{background:var(--hover)}';
    document.head.appendChild(style);
  }
  menu = document.createElement('div');
  menu.id = 'site-right-menu';
  menu.setAttribute('role', 'menu');
  menu.style.cssText = [
    'position:fixed', 'z-index:9999', 'display:none', 'min-width:10rem',
    'padding:0.35rem', 'border-radius:var(--radius)', 'border:1px solid var(--border)',
    'background:var(--canvas)', 'color:var(--fg)', 'box-shadow:var(--shadow-md)',
    'font-size:var(--step--1)', 'max-width:calc(100vw - 1rem)'
  ].join(';');
  menu.addEventListener('click', (e) => e.stopPropagation());
  document.body.appendChild(menu);
  return menu;
}

function shouldUse(): boolean {
  // 后台 DISABLE_RIGHT_MENU=true 是硬开关，始终用浏览器原生菜单。
  const disabled = docRoot().dataset.disableRightMenu;
  if (disabled === '1' || disabled === 'true') return false;
  // 访客按 I 的选择存 localStorage，跨 SPA 切页/刷新保持；优先于 DOM 属性。
  // 没有个人选择时才回退到 <html> 属性（兼容仅写属性的历史场景）。
  const saved = localStorage.getItem('custom-context');
  const ctx = saved ?? docRoot().getAttribute('data-custom-context');
  if (ctx === '0') return false;
  if (window.innerWidth < 768) return false;
  if (window.location.pathname.startsWith('/doc/')) return false;
  return true;
}

// SPA 切页后把持久化的选择同步回新 <html>，供其它只读属性的脚本保持一致。
document.addEventListener('astro:page-load', () => {
  const saved = localStorage.getItem('custom-context');
  if (saved === '0' || saved === '1') docRoot().setAttribute('data-custom-context', saved);
});

function selectedText(): string {
  const sel = window.getSelection();
  return sel ? sel.toString().trim() : '';
}

function imageTarget(target: EventTarget | null): { src: string; filename: string } | null {
  if (!(target instanceof HTMLElement)) return null;
  const img = target.closest('img') as HTMLImageElement | null;
  if (img) {
    const src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
    if (src) {
      const name = (img.alt || img.title || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim() || 'image';
      return { src, filename: name };
    }
  }
  const link = target.closest('a[href]') as HTMLAnchorElement | null;
  if (link && /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(link.href.split(/[?#]/)[0])) {
    return { src: link.href, filename: 'image' };
  }
  return null;
}

function sections(target: EventTarget | null): Section[] {
  const text = selectedText();
  const img = imageTarget(target);
  const out: Section[] = [{
    items: [
      { id: 'history-back', icon: 'lucide:arrow-left', label: '后退' },
      { id: 'history-forward', icon: 'lucide:arrow-right', label: '前进' },
      { id: 'refresh-page', icon: 'lucide:refresh-cw', label: '刷新' },
      { id: 'scroll-top', icon: 'lucide:arrow-up', label: '回到顶部' }
    ]
  }];
  if (text) {
    out.push({ items: [
      { id: 'copy-selected-text', icon: 'lucide:copy', label: '复制选中文本' },
      { id: 'search-local', icon: 'lucide:search', label: '站内搜索' },
      { id: 'search-baidu', icon: 'lucide:search', label: '百度搜索' }
    ]});
  } else if (img) {
    out.push({ items: [
      { id: 'open-image', icon: 'lucide:external-link', label: '打开图片' },
      { id: 'copy-image-url', icon: 'lucide:link', label: '复制图片地址' },
      { id: 'download-image', icon: 'lucide:download', label: '下载图片' }
    ]});
  } else {
    out.push({ items: [
      { id: 'random-post', icon: 'lucide:shuffle', label: '随便逛逛' },
      { id: 'goto-categories', icon: 'lucide:layout-grid', label: '博客分类' },
      { id: 'goto-tags', icon: 'lucide:tags', label: '文章标签' }
    ]});
  }
  out.push({ items: [
    { id: 'copy-url', icon: 'lucide:link', label: '复制地址' },
    { id: 'toggle-theme', icon: 'lucide:sun-moon', label: docRoot().classList.contains('dark') ? '浅色模式' : '深色模式' }
  ]});
  return out;
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* 忽略 */ }
    ta.remove();
  }
}

let imageCtx: { src: string; filename: string } | null = null;

function run(id: string) {
  const text = selectedText();
  switch (id) {
    case 'history-back': window.history.back(); break;
    case 'history-forward': window.history.forward(); break;
    case 'refresh-page': window.location.reload(); break;
    case 'scroll-top': window.scrollTo({ top: 0, behavior: 'smooth' }); break;
    case 'copy-selected-text': void copy(text); break;
    case 'search-local': void navigate(`/search?q=${encodeURIComponent(text)}`); break;
    case 'search-baidu': window.open(`https://www.baidu.com/s?wd=${encodeURIComponent(text)}`, '_blank', 'noopener'); break;
    case 'open-image': if (imageCtx) window.open(imageCtx.src, '_blank', 'noopener'); break;
    case 'copy-image-url': if (imageCtx) void copy(imageCtx.src); break;
    case 'download-image':
      if (imageCtx) {
        const a = document.createElement('a');
        a.href = imageCtx.src; a.download = imageCtx.filename; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); a.remove();
      }
      break;
    case 'random-post': void navigate('/random-post'); break;
    case 'goto-categories': void navigate('/categories'); break;
    case 'goto-tags': void navigate('/tags'); break;
    case 'copy-url': void copy(window.location.href); break;
    case 'toggle-theme':
      document.querySelector<HTMLElement>(`[data-color-mode="${docRoot().classList.contains('dark') ? 'light' : 'dark'}"]`)?.click();
      break;
  }
}

function hide() {
  if (menu) menu.style.display = 'none';
}

document.addEventListener('contextmenu', (event) => {
  if (!shouldUse()) return;
  event.preventDefault();
  hide();
  imageCtx = imageTarget(event.target);
  const el = ensureMenu();
  el.innerHTML = sections(event.target).map((section, i) =>
    (i ? '<div style="height:1px;background:var(--border);margin:.25rem 0"></div>' : '') +
    section.items.map((item) =>
      `<button type="button" role="menuitem" data-menu-action="${item.id}" style="display:flex;align-items:center;gap:.5rem;width:100%;padding:.35rem .5rem;border:0;border-radius:var(--radius-xs);background:transparent;color:var(--fg);cursor:pointer;text-align:left;font-size:inherit"><iconify-icon icon="${item.icon}" width="15" height="15"></iconify-icon><span>${item.label}</span></button>`
    ).join('')
  ).join('');
  el.querySelectorAll<HTMLElement>('[data-menu-action]').forEach((b) => {
    b.addEventListener('click', () => { const id = b.dataset.menuAction; hide(); if (id) run(id); });
  });
  const x = Math.min(event.clientX, window.innerWidth - el.offsetWidth - 8);
  const y = Math.min(event.clientY, window.innerHeight - el.offsetHeight - 8);
  el.style.left = `${Math.max(4, x)}px`;
  el.style.top = `${Math.max(4, y)}px`;
  el.style.display = 'block';
});

document.addEventListener('click', (event) => {
  if (menu && !menu.contains(event.target as Node)) hide();
});
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
window.addEventListener('scroll', hide, true);
window.addEventListener('resize', hide);
