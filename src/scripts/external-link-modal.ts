const overlay = document.querySelector<HTMLElement>('[data-ext-link-overlay]');
const modal = document.querySelector<HTMLElement>('[data-ext-link-modal]');
const titleEl = modal?.querySelector<HTMLElement>('[data-ext-link-title]');
const urlEl = modal?.querySelector<HTMLElement>('[data-ext-link-url]');
const continueBtn = modal?.querySelector<HTMLButtonElement>('[data-ext-link-continue]');
const newTabBtn = modal?.querySelector<HTMLButtonElement>('[data-ext-link-newtab]');
const closeBtn = modal?.querySelector<HTMLButtonElement>('[data-ext-link-close]');

let currentTarget = '';
let isOpen = false;
let prevOverflow = '';

export function openExternalLink(url: string): void {
  if (!overlay || !modal || !url) return;
  currentTarget = url;
  if (titleEl) titleEl.textContent = url;
  if (urlEl) urlEl.textContent = url;
  if (newTabBtn) newTabBtn.hidden = false;
  if (!isOpen) prevOverflow = document.body.style.overflow;
  isOpen = true;
  overlay.dataset.open = 'true';
  modal.dataset.open = 'true';
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  window.dispatchEvent(new CustomEvent('external-link-modal:open'));
  document.querySelectorAll('video').forEach((video) => video.pause());
}

export function closeExternalLink(): void {
  if (!overlay || !modal) return;
  isOpen = false;
  overlay.dataset.open = 'false';
  modal.dataset.open = 'false';
  modal.setAttribute('aria-hidden', 'true');
  currentTarget = '';
  if (newTabBtn) newTabBtn.hidden = true;
  document.body.style.overflow = prevOverflow;
}

function openTarget(): void {
  if (!currentTarget) return;
  window.open(currentTarget, '_blank', 'noopener,noreferrer');
  closeExternalLink();
}

continueBtn?.addEventListener('click', openTarget);
newTabBtn?.addEventListener('click', openTarget);
closeBtn?.addEventListener('click', closeExternalLink);
overlay?.addEventListener('click', closeExternalLink);
document.addEventListener('keydown', (event) => {
  if (isOpen && event.key === 'Escape') closeExternalLink();
});
document.addEventListener('astro:before-swap', closeExternalLink);
