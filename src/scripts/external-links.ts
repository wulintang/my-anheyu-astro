import { navigate } from 'astro:transitions/client';

const root = document.documentElement;

function ownHosts(): string[] {
  const out: string[] = [];
  for (const raw of [root.dataset.siteOrigin, root.dataset.backendOrigin]) {
    if (!raw) continue;
    try { out.push(new URL(raw).host); } catch { }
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

function goWarning(url: string): void {
  void navigate(`/external-link-warning?url=${encodeURIComponent(url)}`, { history: 'auto' });
}

document.addEventListener('click', (event) => {
  if (root.dataset.enableExternalWarning !== '1') return;
  const mouse = event as MouseEvent;
  if (mouse.ctrlKey || mouse.metaKey || mouse.shiftKey || mouse.altKey) return;

  let node = event.target as HTMLElement | null;
  while (node && node.tagName !== 'A') {
    node = node.parentElement;
    if (!node || node === document.body) return;
  }
  const link = node as HTMLAnchorElement | null;
  if (!link || !link.href || link.download) return;
  if (link.target && link.target !== '_self') return;
  if (!isExternal(link.href)) return;

  event.preventDefault();
  event.stopPropagation();
  goWarning(link.href);
}, true);

const state = window.__earlyNav;
if (state) {
  const pending = state.externalPending;
  state.externalPending = null;
  if (pending) goWarning(pending);
}
