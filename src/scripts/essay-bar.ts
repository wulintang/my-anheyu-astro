import { apiUrl } from '../lib/auth';

let essayBarTimer: number | undefined;

function mountEssayBar() {
  clearTimeout(essayBarTimer);
  const bar = document.querySelector<HTMLElement>('[data-essay-bar]');
  if (!bar) return;
  const textEl = bar.querySelector<HTMLElement>('[data-essay-bar-text]');
  if (!textEl) return;

  const limit = Math.max(1, Number(bar.dataset.limit || 5));

  const plain = (html: string): string => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    return (tpl.content.textContent || '').trim();
  };

  const load = async () => {
    try {
      const r = await fetch(apiUrl(`/pro/essays?page=1&page_size=${limit}`));
      if (!r.ok) throw new Error(`essay bar http ${r.status}`);
      const json = await r.json();
      const data = json?.data ?? {};
      const raw = Array.isArray(data) ? data : (data.list ?? []);
      const texts = (Array.isArray(raw) ? raw : [])
        .filter((x: any) => x && typeof x === 'object')
        .map((x: any) => plain(String(x.content ?? '')))
        .filter(Boolean);
      if (texts.length === 0) return;

      let index = 0;
      textEl.textContent = texts[0];
      if (texts.length > 1) {
        essayBarTimer = window.setInterval(() => {
          index = (index + 1) % texts.length;
          textEl.textContent = texts[index];
        }, 4000);
      }
    } catch {
      textEl.textContent = '';
    }
  };

  load();
}

document.addEventListener('astro:page-load', mountEssayBar);
document.addEventListener('astro:before-swap', () => {
  clearTimeout(essayBarTimer);
  essayBarTimer = undefined;
});
