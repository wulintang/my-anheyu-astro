/**
 * 全局外链出站提醒（对齐官方 external-link-interceptor + external-link 工具）。
 * 开关由 BaseLayout 写在 <html data-enable-external-warning> 上。
 * 事件用 document 捕获委托，只绑定一次，SPA 切页无需重绑。
 */
const root = document.documentElement;
const SKIP_KEY = 'skip-external-link-warning';

function isExternal(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('#') || url.startsWith('?')) return false;
  if (url.startsWith('mailto:') || url.startsWith('tel:') || url.startsWith('sms:')) return false;
  try {
    const u = new URL(url, window.location.origin);
    if (['javascript:', 'data:', 'blob:'].includes(u.protocol)) return false;
    return u.host !== window.location.host;
  } catch {
    return false;
  }
}

document.addEventListener('click', (event) => {
  if (root.dataset.enableExternalWarning !== '1') return;
  if (sessionStorage.getItem(SKIP_KEY) === 'true') return;
  const mouse = event as MouseEvent;
  if (mouse.ctrlKey || mouse.metaKey || mouse.shiftKey || mouse.altKey) return;

  let node = event.target as HTMLElement | null;
  while (node && node.tagName !== 'A') {
    node = node.parentElement;
    if (!node || node === document.body) return;
  }
  const link = node as HTMLAnchorElement | null;
  if (!link || !link.href || link.target === '_blank' || link.download) return;
  if (!isExternal(link.href)) return;

  event.preventDefault();
  event.stopPropagation();
  window.location.href = `/external-link-warning?url=${encodeURIComponent(link.href)}`;
}, true);
