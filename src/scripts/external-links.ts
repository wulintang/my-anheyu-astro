/**
 * 全局外链出站提醒（对齐官方 external-link-interceptor + external-link 工具）。
 * 开关由 BaseLayout 写在 <html data-enable-external-warning> 上。
 * 事件用 document 捕获委托，只绑定一次，SPA 切页无需重绑。
 */
const root = document.documentElement;
const SKIP_KEY = 'skip-external-link-warning';

// 本站白名单：只认 ASTRO_SITE（前端域名）与 PUBLIC_ANHEYU_ORIGIN（后端源站）。
// 两个都由 BaseLayout 写在 <html> 上；其余域名一律算外链，包括当前访问 host
// 与白名单不一致的情况（例如经反代域名访问）。
function ownHosts(): string[] {
  const out: string[] = [];
  for (const raw of [root.dataset.siteOrigin, root.dataset.backendOrigin]) {
    if (!raw) continue;
    try { out.push(new URL(raw).host); } catch { /* 非绝对 URL 忽略 */ }
  }
  return out;
}

function isExternal(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('#') || url.startsWith('?')) return false;
  if (url.startsWith('mailto:') || url.startsWith('tel:') || url.startsWith('sms:')) return false;
  try {
    const u = new URL(url, window.location.origin);
    if (['javascript:', 'data:', 'blob:'].includes(u.protocol)) return false;
    return !ownHosts().includes(u.host);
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
  // 正文外链普遍带 target="_blank"，不再跳过；只要是外站链接就走提醒页。
  // 保留 download（下载属性）与上面的修饰键跳过，避免误伤显式下载/新标签意图。
  if (!link || !link.href || link.download) return;
  if (!isExternal(link.href)) return;

  event.preventDefault();
  event.stopPropagation();
  window.location.href = `/external-link-warning?url=${encodeURIComponent(link.href)}`;
}, true);
