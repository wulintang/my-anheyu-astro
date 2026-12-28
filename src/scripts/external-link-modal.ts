const overlay = document.querySelector<HTMLElement>('[data-ext-link-overlay]');
const modal = document.querySelector<HTMLElement>('[data-ext-link-modal]');
const frame = modal?.querySelector<HTMLIFrameElement>('[data-ext-link-frame]');
const titleEl = modal?.querySelector<HTMLElement>('[data-ext-link-title]');
const newTabBtn = modal?.querySelector<HTMLButtonElement>('[data-ext-link-newtab]');
const closeBtn = modal?.querySelector<HTMLButtonElement>('[data-ext-link-close]');

let currentTarget = '';
let isOpen = false;
let prevOverflow = '';

function warningHref(url: string): string {
  return `/external-link-warning?url=${encodeURIComponent(url)}&__ext_embed=1`;
}

export function openExternalLink(url: string): void {
  if (!overlay || !modal || !frame || !url) return;
  currentTarget = url;
  if (titleEl) titleEl.textContent = url;
  if (newTabBtn) newTabBtn.hidden = true;
  if (!isOpen) prevOverflow = document.body.style.overflow;
  frame.src = warningHref(url);
  isOpen = true;
  overlay.dataset.open = 'true';
  modal.dataset.open = 'true';
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  window.dispatchEvent(new CustomEvent('external-link-modal:open'));
  document.querySelectorAll('video').forEach((video) => video.pause());
}

export function closeExternalLink(): void {
  if (!overlay || !modal || !frame) return;
  isOpen = false;
  overlay.dataset.open = 'false';
  modal.dataset.open = 'false';
  modal.setAttribute('aria-hidden', 'true');
  frame.removeAttribute('src');
  frame.src = 'about:blank';
  currentTarget = '';
  if (newTabBtn) newTabBtn.hidden = true;
  document.body.style.overflow = prevOverflow;
}

function loadTarget(): void {
  if (!frame || !currentTarget) return;
  frame.src = currentTarget;
  if (newTabBtn) newTabBtn.hidden = false;
}

window.addEventListener('message', (event) => {
  if (!isOpen || !frame || event.source !== frame.contentWindow) return;
  if (event.origin !== window.location.origin) return;
  const type = (event.data as { type?: string } | null)?.type;
  if (type === 'external-link-warning:continue') loadTarget();
  if (type === 'external-link-warning:close') closeExternalLink();
});

newTabBtn?.addEventListener('click', () => {
  if (currentTarget) window.open(currentTarget, '_blank', 'noopener,noreferrer');
});
closeBtn?.addEventListener('click', closeExternalLink);
overlay?.addEventListener('click', closeExternalLink);
document.addEventListener('keydown', (event) => {
  if (isOpen && event.key === 'Escape') closeExternalLink();
});
document.addEventListener('astro:before-swap', closeExternalLink);
