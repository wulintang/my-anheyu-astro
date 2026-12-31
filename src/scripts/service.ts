let mounted = false;
let currentAbort: AbortController | null = null;

function getModal(): HTMLElement | null {
  return document.getElementById('service-modal');
}

function getOverlay(): HTMLElement | null {
  return document.getElementById('service-overlay');
}

function openModal(): void {
  const modal = getModal();
  const overlay = getOverlay();
  modal?.classList.remove('pointer-events-none', 'opacity-0', 'scale-95');
  modal?.classList.add('opacity-100', 'scale-100');
  modal?.setAttribute('aria-hidden', 'false');
  modal?.removeAttribute('inert');
  overlay?.classList.remove('pointer-events-none', 'opacity-0');
  overlay?.classList.add('opacity-100');
}

function closeModal(): void {
  const modal = getModal();
  const overlay = getOverlay();
  modal?.classList.add('pointer-events-none', 'opacity-0', 'scale-95');
  modal?.classList.remove('opacity-100', 'scale-100');
  modal?.setAttribute('aria-hidden', 'true');
  modal?.setAttribute('inert', '');
  overlay?.classList.add('pointer-events-none', 'opacity-0');
  overlay?.classList.remove('opacity-100');
}

function mount(): void {
  if (mounted) return;
  const root = document.querySelector<HTMLElement>('[data-service-root]');
  if (!root) return;
  mounted = true;

  const ac = new AbortController();
  currentAbort = ac;

  root.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const tab = target.closest<HTMLElement>('[data-tab]');
    if (tab) {
      const id = tab.dataset.tab;
      root.querySelectorAll<HTMLElement>('[data-tab]').forEach((t) => {
        const active = t === tab;
        t.setAttribute('aria-selected', String(active));
        t.classList.toggle('bg-accent', active);
        t.classList.toggle('text-accent-contrast', active);
        t.classList.toggle('border-accent', active);
        t.classList.toggle('bg-canvas', !active);
        t.classList.toggle('text-fg-muted', !active);
        t.classList.toggle('border-border', !active);
      });
      root.querySelectorAll<HTMLElement>('[data-grid]').forEach((g) => {
        g.classList.toggle('hidden', g.dataset.grid !== id);
      });
      closeModal();
      return;
    }

    const btn = target.closest<HTMLElement>('[data-service]');
    if (btn) {
      const key = btn.dataset.service;
      const modal = getModal();
      if (!modal) return;
      const titleEl = document.getElementById('service-modal-title');
      const panels = modal.querySelectorAll<HTMLElement>('[data-detail-panel]');
      let found = false;
      panels.forEach((panel) => {
        const show = panel.dataset.detailPanel === key;
        panel.classList.toggle('hidden', !show);
        if (show) {
          if (titleEl) titleEl.textContent = panel.dataset.detailTitle || '';
          found = true;
        }
      });
      if (found) openModal();
    }
  }, { signal: ac.signal });

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('#service-modal-close, #service-overlay')) {
      closeModal();
      return;
    }
    if (target.id === 'service-modal') closeModal();
  }, { signal: ac.signal });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  }, { signal: ac.signal });
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  currentAbort?.abort();
  currentAbort = null;
  mounted = false;
});
