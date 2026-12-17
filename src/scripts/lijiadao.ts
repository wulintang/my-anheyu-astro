let mounted = false;
let currentAbort: AbortController | null = null;

function mount(): void {
  if (mounted) return;
  const root = document.querySelector<HTMLElement>('[data-lijiadao-root]');
  const tip = document.getElementById('lijiadao-tip');
  if (!root || !tip) return;
  mounted = true;

  const ac = new AbortController();
  currentAbort = ac;

  let active = false;

  document.addEventListener('mousemove', (e) => {
    const target = e.target as HTMLElement;
    const highlight = target.closest<HTMLElement>('.lijiadao-highlight');
    if (highlight && root.contains(highlight)) {
      const text = highlight.dataset.tipDesc;
      if (text) {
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
        tip.style.left = left + 'px';
        tip.style.top = top + 'px';
        return;
      }
    }
    if (active) {
      tip.style.display = 'none';
      tip.setAttribute('aria-hidden', 'true');
      active = false;
    }
  }, { signal: ac.signal });

  document.addEventListener('mouseout', () => {
    tip.style.display = 'none';
    tip.setAttribute('aria-hidden', 'true');
    active = false;
  }, { signal: ac.signal });
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  currentAbort?.abort();
  currentAbort = null;
  mounted = false;
});
