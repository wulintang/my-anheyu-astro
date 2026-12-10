let essayBarTimer: number | undefined;

function mountEssayBar() {
  clearTimeout(essayBarTimer);
  const bar = document.querySelector<HTMLElement>('[data-essay-bar]');
  if (!bar) return;
  const textEl = bar.querySelector<HTMLElement>('[data-essay-bar-text]');
  const imgEl = bar.querySelector<HTMLImageElement>('[data-essay-bar-image]');
  if (!textEl || !imgEl) return;

  const limit = Math.max(1, Number(bar.dataset.limit || 5));

  const plain = (html: string): string => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    return (tpl.content.textContent || '').trim();
  };

  const firstImage = (item: any): string => {
    const field = item?.image ?? item?.images ?? item?.image_list ?? [];
    const list = Array.isArray(field) ? field : [field];
    for (const entry of list) {
      if (typeof entry === 'string' && entry) return entry;
      if (entry && typeof entry === 'object') {
        const url = entry.url || entry.src || entry.image || '';
        if (url) return String(url);
      }
    }
    return '';
  };

  const load = async () => {
    try {
      const r = await fetch(`/api/pro/essays?page=1&page_size=${limit}`);
      if (!r.ok) throw new Error(`essay bar http ${r.status}`);
      const json = await r.json();
      const data = json?.data ?? {};
      const raw = Array.isArray(data) ? data : (data.list ?? []);
      const items = (Array.isArray(raw) ? raw : [])
        .filter((x: any) => x && typeof x === 'object')
        .map((x: any) => ({ text: plain(String(x.content ?? '')), image: firstImage(x) }))
        .filter((x: any) => x.text || x.image);
      if (items.length === 0) return;

      const show = (item: { text: string; image: string }) => {
        textEl.textContent = item.text;
        if (item.image) {
          imgEl.src = item.image;
          imgEl.hidden = false;
        } else {
          imgEl.removeAttribute('src');
          imgEl.hidden = true;
        }
      };

      let index = 0;
      show(items[0]);
      if (items.length > 1) {
        essayBarTimer = window.setInterval(() => {
          index = (index + 1) % items.length;
          show(items[index]);
        }, 4000);
      }
    } catch {
      textEl.textContent = '';
      imgEl.removeAttribute('src');
      imgEl.hidden = true;
    }
  };

  load();
}

document.addEventListener('astro:page-load', mountEssayBar);
document.addEventListener('astro:before-swap', () => {
  clearTimeout(essayBarTimer);
  essayBarTimer = undefined;
});
