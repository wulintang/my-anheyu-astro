let cleanup: (() => void) | undefined;

function mount(): void {
  const tip = document.querySelector<HTMLElement>('[data-site-tooltip]');
  if (!tip) return;

  const ac = new AbortController();
  const { signal } = ac;
  let active = false;

  const hide = () => {
    if (!active) return;
    tip.style.display = 'none';
    tip.setAttribute('aria-hidden', 'true');
    active = false;
  };

  document.addEventListener('mousemove', (e) => {
    const target = e.target as HTMLElement;
    const host = target.closest<HTMLElement>('[data-tip-desc]');
    const text = host?.dataset.tipDesc;
    if (!host || !text) {
      hide();
      return;
    }
    tip.textContent = text;
    tip.style.display = 'block';
    tip.setAttribute('aria-hidden', 'false');
    active = true;
    const rect = tip.getBoundingClientRect();
    let left = e.clientX - rect.width / 2;
    let top = e.clientY - rect.height - 12;
    if (left < 5) left = 5;
    if (left + rect.width > window.innerWidth - 5) left = window.innerWidth - rect.width - 5;
    if (top < 5) top = e.clientY + 20;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }, { signal });

  document.addEventListener('mouseout', (e) => {
    const related = (e as MouseEvent).relatedTarget as Element | null;
    const nextHost = related?.closest?.('[data-tip-desc]') ?? null;
    const currentHost = (e.target as HTMLElement).closest?.('[data-tip-desc]') ?? null;
    if (nextHost && nextHost === currentHost) return;
    hide();
  }, { signal });

  cleanup = () => {
    ac.abort();
    hide();
  };
}

document.addEventListener('astro:page-load', () => {
  cleanup?.();
  mount();
});
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = undefined;
});
