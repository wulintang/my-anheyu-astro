import { openExternalLink } from './external-link-modal';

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
  if (document.documentElement.dataset.enableExternalWarning !== '1') return;
  const mouse = event as MouseEvent;
  if (mouse.ctrlKey || mouse.metaKey || mouse.shiftKey || mouse.altKey) return;

  let node = event.target as HTMLElement | null;
  while (node && node.tagName !== 'A') {
    node = node.parentElement;
    if (!node || node === document.body) return;
  }
  const link = node as HTMLAnchorElement | null;
  if (!link || !link.href || link.download) return;
  if (link.closest('[data-ext-link-modal], [data-zuji-link-modal]')) return;
  if (!isExternal(link.href)) return;

  event.preventDefault();
  event.stopPropagation();
  openExternalLink(link.href);
}, true);
