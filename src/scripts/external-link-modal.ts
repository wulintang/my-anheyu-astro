const PROXY_BASE = 'https://link.dao.js.cn/responsive.php';

let currentTarget = '';
let isOpen = false;
let prevOverflow = '';
let timer = 0;
let lastTrigger: HTMLElement | null = null;

function getModalParts() {
  const overlay = document.querySelector<HTMLElement>('[data-ext-link-overlay]');
  const modal = document.querySelector<HTMLElement>('[data-ext-link-modal]');
  return {
    overlay,
    modal,
    frame: modal?.querySelector<HTMLIFrameElement>('[data-ext-link-frame]'),
    titleEl: modal?.querySelector<HTMLElement>('[data-ext-link-title]'),
    warningEl: modal?.querySelector<HTMLElement>('[data-ext-link-warning]'),
    urlEl: modal?.querySelector<HTMLElement>('[data-ext-link-url]'),
    countEl: modal?.querySelector<HTMLElement>('[data-ext-link-countdown]'),
    noticeEl: modal?.querySelector<HTMLElement>('[data-ext-link-notice]'),
    hostEl: modal?.querySelector<HTMLElement>('[data-ext-link-host]'),
    newTabBtn: modal?.querySelector<HTMLButtonElement>('[data-ext-link-newtab]')
  };
}

function displayHost(url: string): string {
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const slash = rest.indexOf('/');
  return slash >= 0 ? rest.slice(0, slash) : rest;
}

function clearTimer(): void {
  window.clearInterval(timer);
  timer = 0;
}

export function closeExternalLink(): void {
  const { overlay, modal, frame, noticeEl, hostEl, newTabBtn } = getModalParts();
  if (!overlay || !modal) return;
  clearTimer();
  isOpen = false;
  const active = document.activeElement;
  if (lastTrigger && !modal.contains(lastTrigger)) {
    lastTrigger.focus();
    lastTrigger = null;
  } else if (active instanceof HTMLElement && modal.contains(active)) {
    active.blur();
  }
  overlay.dataset.open = 'false';
  modal.dataset.open = 'false';
  modal.setAttribute('aria-hidden', 'true');
  modal.setAttribute('inert', '');
  frame?.remove();
  if (noticeEl) noticeEl.hidden = true;
  if (hostEl) hostEl.textContent = '';
  currentTarget = '';
  if (newTabBtn) newTabBtn.hidden = true;
  document.body.style.overflow = prevOverflow;
}

function startLoading(): void {
  const { modal, frame } = getModalParts();
  if (!frame || !currentTarget) return;
  const proxyKey = (document.documentElement.dataset.extProxyKey || '').trim();
  const width = modal && modal.clientWidth > 0 ? Math.round(modal.clientWidth) : 0;
  frame.src = proxyKey
    ? PROXY_BASE + '?key=' + encodeURIComponent(proxyKey) + '&url=' + encodeURIComponent(currentTarget) + '&proxy=1' + (width > 0 ? '&w=' + width : '')
    : currentTarget;
}

function loadTarget(): void {
  const { frame, warningEl, noticeEl, hostEl, newTabBtn } = getModalParts();
  if (!frame) return;
  clearTimer();
  if (warningEl) warningEl.hidden = true;
  frame.hidden = false;
  if (noticeEl) noticeEl.hidden = false;
  if (hostEl) hostEl.textContent = '「' + displayHost(currentTarget) + '」';
  if (newTabBtn) newTabBtn.hidden = false;
}

export function openExternalLink(url: string): void {
  if (!url) return;
  closeExternalLink();
  let { overlay, modal, frame, titleEl, warningEl, urlEl, countEl, noticeEl, hostEl, newTabBtn } = getModalParts();
  if (!overlay || !modal) return;
  const active = document.activeElement;
  lastTrigger = active instanceof HTMLElement && !modal.contains(active) ? active : null;
  if (!frame) {
    frame = document.createElement('iframe');
    frame.dataset.extLinkFrame = '';
    frame.title = modal.getAttribute('aria-label') || '';
    frame.allow = "autoplay 'none'";
    frame.hidden = true;
    if (noticeEl) modal.insertBefore(frame, noticeEl);
    else modal.append(frame);
  }
  currentTarget = url;
  if (titleEl) titleEl.textContent = url;
  if (urlEl) urlEl.textContent = url;
  if (warningEl) warningEl.hidden = false;
  if (noticeEl) noticeEl.hidden = true;
  if (hostEl) hostEl.textContent = '';
  frame.hidden = true;
  frame.removeAttribute('src');
  if (newTabBtn) newTabBtn.hidden = true;
  prevOverflow = document.body.style.overflow;
  isOpen = true;
  overlay.dataset.open = 'true';
  modal.dataset.open = 'true';
  modal.setAttribute('aria-hidden', 'false');
  modal.removeAttribute('inert');
  document.body.style.overflow = 'hidden';
  startLoading();

  let left = 5;
  const render = () => { if (countEl) countEl.textContent = left + ' 秒后自动跳转'; };
  render();
  timer = window.setInterval(() => {
    left -= 1;
    if (left <= 0) { loadTarget(); return; }
    render();
  }, 1000);
}

document.addEventListener('click', (event) => {
  const target = event.target as Element | null;
  if (!target) return;
  if (target.closest('[data-ext-link-newtab]')) {
    if (currentTarget) window.open(currentTarget, '_blank', 'noopener,noreferrer');
    return;
  }
  if (target.closest('[data-ext-link-close]') || target.closest('[data-ext-link-overlay]')) closeExternalLink();
});
document.addEventListener('keydown', (event) => {
  if (isOpen && event.key === 'Escape') closeExternalLink();
});
document.addEventListener('astro:page-load', closeExternalLink);
document.addEventListener('astro:before-swap', closeExternalLink);
