export {};













let teardown: (() => void) | undefined;

function setupToc(
  panel: HTMLElement,
  toggle: HTMLElement,
  options: { hasItems: boolean; sidebarInput: HTMLInputElement | null }
) {
  const root = document.documentElement;
  const dock = document.querySelector<HTMLElement>('[data-dock]');
  const { hasItems, sidebarInput } = options;
  
  
  const closeButton = panel.querySelector<HTMLElement>('[data-toc-close]');
  const pinButton = panel.querySelector<HTMLButtonElement>('[data-toc-pin-toggle]');
  const links = [...panel.querySelectorAll<HTMLAnchorElement>('[data-toc-link]')];
  const scroller = panel.querySelector<HTMLElement>('[data-toc-scroll]');

  const ctl = new AbortController();
  const signal = ctl.signal;

  const isPinned = () => root.dataset.tocPin === 'true';
  const isSide = () => dock?.dataset.placement === 'side';
  
  const sidebarOff = () => Boolean(sidebarInput && !sidebarInput.checked);
  const unavailable = () => sidebarOff() || !hasItems;
  const staysOpen = () => isSide() && isPinned() && !unavailable();
  const isOpen = () => !panel.classList.contains('hidden');

  function revealActive() {
    if (!scroller) return;
    const active = scroller.querySelector<HTMLElement>('.toc-active');
    if (!active || scroller.scrollHeight <= scroller.clientHeight) return;
    const box = scroller.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    if (rect.top < box.top) scroller.scrollTop -= box.top - rect.top + 8;
    else if (rect.bottom > box.bottom) scroller.scrollTop += rect.bottom - box.bottom + 8;
  }

  function open() {
    panel.classList.remove('hidden');
    toggle.setAttribute('aria-expanded', 'true');
    
    requestAnimationFrame(revealActive);
  }

  function close() {
    panel.classList.add('hidden');
    toggle.setAttribute('aria-expanded', 'false');
  }

  
  toggle.addEventListener('click', () => {
    if (staysOpen()) return;
    isOpen() ? close() : open();
  }, { signal });
  closeButton?.addEventListener('click', () => {
    if (!staysOpen()) close();
  }, { signal });

  
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as Node;
      if (!isOpen() || staysOpen() || panel.contains(target) || toggle.contains(target)) return;
      close();
    },
    { signal }
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && isOpen() && !staysOpen()) close();
    },
    { signal }
  );

  
  
  for (const link of links) {
    link.addEventListener(
      'click',
      () => {
        if (!staysOpen()) close();
      },
      { signal }
    );
  }

  
  
  function syncPin() {
    if (!pinButton) return;
    const pinned = isPinned();
    const label = (pinned ? pinButton.dataset.labelUnpin : pinButton.dataset.labelPin) ?? '';
    pinButton.setAttribute('aria-pressed', String(pinned));
    pinButton.setAttribute('aria-label', label);
    pinButton.title = label;
  }

  pinButton?.addEventListener(
    'click',
    () => {
      if (isPinned()) delete root.dataset.tocPin;
      else root.dataset.tocPin = 'true';
      syncPin();
      syncPinnedPanel();
    },
    { signal }
  );

  syncPin();

  
  function syncPinnedPanel() {
    if (unavailable()) return;
    if (isSide() && isPinned()) open();
    else close();
  }

  
  function applyVisibility() {
    if (unavailable()) {
      close();
      toggle.hidden = true;
    } else {
      toggle.hidden = false;
      syncPinnedPanel();
    }
  }
  applyVisibility();
  document.addEventListener('dock:sidebar', applyVisibility, { signal });
  document.addEventListener('dock:placement', syncPinnedPanel, { signal });

  
  
  
  const headingElements = [
    ...new Set(
      links
        .map((link) => decodeURIComponent(link.hash.slice(1)))
        .filter(Boolean)
        .map((id) => document.getElementById(id))
    )
  ].filter(Boolean) as HTMLElement[];

  function setActive(id: string) {
    for (const link of links) {
      link.classList.toggle('toc-active', decodeURIComponent(link.hash.slice(1)) === id);
    }
    if (isOpen()) revealActive();
  }

  function updateActive() {
    if (headingElements.length === 0) return;
    const reference = window.innerHeight * 0.3;
    let current: HTMLElement | undefined;
    for (const heading of headingElements) {
      if (heading.getBoundingClientRect().top > reference) break;
      current = heading;
    }
    
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    if (atEnd) current = headingElements[headingElements.length - 1];
    setActive(current?.id ?? '');
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      updateActive();
    });
  }

  updateActive();
  window.addEventListener('scroll', onScroll, { passive: true, signal });
  window.addEventListener('resize', onScroll, { signal });

  return () => ctl.abort();
}

function mountToc() {
  teardown?.();
  teardown = undefined;
  const panel = document.querySelector<HTMLElement>('[data-toc-panel]');
  const toggle = document.querySelector<HTMLElement>('[data-toc-toggle]');
  if (!panel || !toggle) return;

  
  const template = document.querySelector<HTMLTemplateElement>('[data-toc-template]');
  const scroller = panel.querySelector<HTMLElement>('[data-toc-scroll]');
  if (template && scroller) scroller.innerHTML = template.innerHTML;
  const hasItems = template ? template.dataset.hasToc === 'true' : true;
  const sidebarInput = document.querySelector<HTMLInputElement>('[data-feature="sidebar"]');
  teardown = setupToc(panel, toggle, { hasItems, sidebarInput });
}

document.addEventListener('astro:before-swap', () => {
  teardown?.();
  teardown = undefined;
});
document.addEventListener('astro:page-load', mountToc);
mountToc();
