export {};

/*
 * The table of contents lives in the Dock: one panel, opened from the dock
 * control, positioned by the dock's own placement (above the bottom capsule,
 * left of the side capsule). This script owns its open state, the active
 * heading, and the pin toggle.
 *
 * ClientRouter swaps the page DOM without re-running bundled scripts, and the
 * Dock is persisted, so top-level node references go stale. Re-resolve the
 * panel/toggle on every astro:page-load and tear down the previous listeners
 * with an AbortController so they never stack up.
 */

let teardown: (() => void) | undefined;

function setupToc(
  panel: HTMLElement,
  toggle: HTMLElement,
  options: { hasItems: boolean; sidebarInput: HTMLInputElement | null }
) {
  const root = document.documentElement;
  const { hasItems, sidebarInput } = options;
  // close/pin buttons live inside the panel; query from it so a persisted
  // Dock can never leave us holding a detached node.
  const closeButton = panel.querySelector<HTMLElement>('[data-toc-close]');
  const pinButton = panel.querySelector<HTMLButtonElement>('[data-toc-pin-toggle]');
  const links = [...panel.querySelectorAll<HTMLAnchorElement>('[data-toc-link]')];
  const scroller = panel.querySelector<HTMLElement>('[data-toc-scroll]');

  const ctl = new AbortController();
  const signal = ctl.signal;

  const isPinned = () => root.dataset.tocPin === 'true';
  // 文章页目录默认钉住；功能开关关闭或本页无标题时不显示目录。
  const sidebarOff = () => Boolean(sidebarInput && !sidebarInput.checked);
  const unavailable = () => sidebarOff() || !hasItems;
  const staysOpen = () => isPinned() && !unavailable();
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
    // The list has to be laid out before the scroller can measure it.
    requestAnimationFrame(revealActive);
  }

  function close() {
    panel.classList.add('hidden');
    toggle.setAttribute('aria-expanded', 'false');
  }

  toggle.addEventListener('click', () => (isOpen() ? close() : open()), { signal });
  closeButton?.addEventListener('click', close, { signal });

  // Clicking anywhere outside the panel dismisses it, unless it is pinned.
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
      if (event.key === 'Escape' && isOpen()) close();
    },
    { signal }
  );

  // Following a heading keeps the panel open only when pinned; otherwise the
  // reader is done with it.
  for (const link of links) {
    link.addEventListener(
      'click',
      () => {
        if (!staysOpen()) close();
      },
      { signal }
    );
  }

  // Pin: a page-wide preference (the theme script restores it before paint).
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
      if (isPinned()) {
        delete root.dataset.tocPin;
        // Written, not removed: with a pinned site default, an absent key would
        // read as "pinned" again on the next page.
        localStorage.setItem('toc-pin', 'false');
      } else {
        root.dataset.tocPin = 'true';
        localStorage.setItem('toc-pin', 'true');
      }
      syncPin();
    },
    { signal }
  );

  syncPin();

  // 文章页目录默认钉住展开；用户手动取消钉住后才恢复“点击展开”。
  function syncPinnedPanel() {
    if (unavailable()) return;
    if (isPinned()) open();
    else close();
  }

  // “文章侧边栏”开关直接控制目录入口与面板；关闭时一并收起。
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

  // Active heading: the last one to pass the upper third of the viewport.
  // A scroll comparison rather than an IntersectionObserver band, because short
  // sections can leave the band empty between two headings.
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
    // A final short section never reaches the line: at the page end it wins.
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

  // Dock 是 persist 节点：SPA 切页后用当前页模板重建目录内容。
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
