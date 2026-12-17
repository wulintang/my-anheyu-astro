const EMBED_URL = 'https://ji.dao.js.cn/assets/embed.js';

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
