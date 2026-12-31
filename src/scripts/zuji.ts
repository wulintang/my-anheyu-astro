const EMBED_URL = 'https://ji.dao.js.cn/assets/embed.js';

let linkAbort: AbortController | null = null;

function closeLinkModal(): void {
  const modal = document.querySelector<HTMLElement>('[data-zuji-link-modal]');
  const overlay = document.querySelector<HTMLElement>('[data-zuji-link-overlay]');
  const frame = modal?.querySelector<HTMLIFrameElement>('[data-zuji-link-frame]');
  modal?.classList.add('pointer-events-none', 'opacity-0', 'scale-95');
  modal?.classList.remove('opacity-100', 'scale-100');
  modal?.setAttribute('aria-hidden', 'true');
  modal?.setAttribute('inert', '');
  overlay?.classList.add('pointer-events-none', 'opacity-0');
  overlay?.classList.remove('opacity-100');
  document.body.style.overflow = '';
  if (frame) frame.removeAttribute('src');
}

document.addEventListener('click', (event) => {
  const link = (event.target as HTMLElement | null)?.closest?.('a.footprint-popup__link') as HTMLAnchorElement | null;
  if (!link || !link.href) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const modal = document.querySelector<HTMLElement>('[data-zuji-link-modal]');
  const overlay = document.querySelector<HTMLElement>('[data-zuji-link-overlay]');
  const frame = modal?.querySelector<HTMLIFrameElement>('[data-zuji-link-frame]');
  if (!modal || !overlay || !frame) return;
  const preview = new URL(link.href, location.href);
  if (preview.origin === location.origin) preview.searchParams.set('__zuji_embed', '1');
  frame.src = preview.href;
  modal.classList.remove('pointer-events-none', 'opacity-0', 'scale-95');
  modal.classList.add('opacity-100', 'scale-100');
  modal.setAttribute('aria-hidden', 'false');
  modal.removeAttribute('inert');
  overlay.classList.remove('pointer-events-none', 'opacity-0');
  overlay.classList.add('opacity-100');
  document.body.style.overflow = 'hidden';
}, true);

document.addEventListener('astro:page-load', () => {
  linkAbort?.abort();
  const ctrl = new AbortController();
  linkAbort = ctrl;
  const signal = ctrl.signal;
  const closeBtn = document.querySelector<HTMLElement>('[data-zuji-link-close]');
  const overlay = document.querySelector<HTMLElement>('[data-zuji-link-overlay]');
  closeBtn?.addEventListener('click', closeLinkModal, { signal });
  overlay?.addEventListener('click', closeLinkModal, { signal });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLinkModal();
  }, { signal });
});

document.addEventListener('astro:before-swap', () => {
  closeLinkModal();
  linkAbort?.abort();
  linkAbort = null;
});

declare global {
  interface Window {
    FootprintMap?: { render: () => void };
  }
}

let mounted = false;
let loadPromise: Promise<void> | null = null;

function loadEmbed(): Promise<void> {
  if (window.FootprintMap && typeof window.FootprintMap.render === 'function') {
    return Promise.resolve();
  }
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<void>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-zuji-embed]`);
    if (existing) {
      const done = () => resolve();
      existing.addEventListener('load', done, { once: true });
      existing.addEventListener('error', done, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = EMBED_URL;
    script.defer = true;
    script.dataset.zujiEmbed = '1';
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => resolve(), { once: true });
    document.head.appendChild(script);
  });
  return loadPromise;
}

function failIfEmpty(root: HTMLElement): void {
  setTimeout(() => {
    const box = root.querySelector<HTMLElement>('.footprint-map');
    if (!box) return;
    if (box.querySelector('.footprint-map__canvas') || box.querySelector('.footprint-map__error')) return;
    box.innerHTML = '<div class="zuji-timeout">地图加载超时，请刷新页面重试</div>';
  }, 8000);
}

function mount(): void {
  if (mounted) return;
  const root = document.querySelector<HTMLElement>('[data-zuji-root]');
  if (!root) return;
  mounted = true;

  const render = () => {
    if (window.FootprintMap && typeof window.FootprintMap.render === 'function') {
      window.FootprintMap.render();
    }
  };

  loadEmbed().then(render);
  failIfEmpty(root);
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  mounted = false;
});
