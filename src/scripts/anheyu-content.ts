const COPY_ICON =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const CHECK_ICON =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
const CHEVRON_ICON =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

const CODE_MAX_LINES = 12; 
const COLLAPSED_HEIGHT = 220;

let cleanup: (() => void) | undefined;

function mount(): void {
  const root = document.querySelector<HTMLElement>('.prose');
  if (!root) return;

  const ac = new AbortController();
  const { signal } = ac;
  const disposers: Array<() => void> = [];

  root.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    if (table.closest('.lijiadao-data, .lijiadao-zipai')) return;
    const heads = [...table.querySelectorAll<HTMLElement>('thead th')];
    const rows = [...table.querySelectorAll<HTMLTableRowElement>('tbody tr')];
    if (!rows.length) return;
    const colCount = heads.length || rows[0].cells.length;
    if (!colCount) return;
    const labels = heads.map((th) => (th.textContent || '').trim());
    const lengths = new Array<number>(colCount).fill(0);
    rows.forEach((row) => {
      for (let i = 0; i < colCount; i++) {
        const cell = row.cells.item(i);
        if (!cell) continue;
        lengths[i] = Math.max(lengths[i], (cell.textContent || '').trim().length);
        if (labels[i]) cell.dataset.label = labels[i];
      }
    });
    if (lengths.some((len) => len > 12)) {
      lengths.forEach((len, i) => {
        if (len <= 8) {
          heads[i]?.classList.add('table-col-nowrap');
          rows.forEach((row) => row.cells.item(i)?.classList.add('table-col-nowrap'));
        }
      });
    }
    if (!table.parentElement?.classList.contains('table-container')) {
      const wrap = document.createElement('div');
      wrap.className = 'table-container';
      table.parentNode?.insertBefore(wrap, table);
      wrap.appendChild(table);
    }
    table.classList.add('table-card');
  });

  root.querySelectorAll<HTMLElement>('details.md-editor-code').forEach((block) => {
    const head = block.querySelector<HTMLElement>('.md-editor-code-head');
    const pre = block.querySelector<HTMLPreElement>('pre');
    if (!head || !pre) return;

    const codeEl = pre.querySelector<HTMLElement>('code');
    const codeBlock = codeEl?.querySelector<HTMLElement>('.md-editor-code-block');
    if (codeEl && codeBlock && !codeEl.querySelector('.code-row')) {
      const text = codeBlock.textContent ?? '';
      const lines = text.split('\n');
      if (lines[lines.length - 1] === '') lines.pop();
      const fragment = document.createDocumentFragment();
      lines.forEach((line) => {
        const row = document.createElement('span');
        row.className = 'code-row';
        const ln = document.createElement('span');
        ln.className = 'code-ln';
        ln.setAttribute('aria-hidden', 'true');
        const txt = document.createElement('span');
        txt.className = 'code-text';
        txt.textContent = line || ' ';
        row.append(ln, txt);
        fragment.appendChild(row);
      });
      codeEl.replaceChildren(fragment);
    }

    if (!head.querySelector('.copy-button')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-button';
      btn.innerHTML = COPY_ICON;
      btn.title = '复制代码';
      btn.setAttribute('aria-label', '复制代码');
      btn.addEventListener(
        'click',
        (event) => {
          event.preventDefault();
          event.stopPropagation();
          const texts = [...pre.querySelectorAll<HTMLElement>('.code-row .code-text')];
          const code = texts.length
            ? texts.map((node) => node.textContent ?? '').join('\n')
            : (pre.querySelector('code')?.textContent ?? pre.textContent ?? '');
          const clip = navigator.clipboard;
          if (!clip) return;
          void clip.writeText(code).then(() => {
            btn.innerHTML = CHECK_ICON;
            window.setTimeout(() => {
              if (btn.isConnected) btn.innerHTML = COPY_ICON;
            }, 1500);
          });
        },
        { signal }
      );
      head.appendChild(btn);
    }

    if (!head.querySelector('.expand')) {
      const expand = document.createElement('span');
      expand.className = 'expand';
      expand.innerHTML = CHEVRON_ICON;
      expand.setAttribute('role', 'button');
      expand.setAttribute('aria-label', '展开或收起代码');
      expand.addEventListener(
        'click',
        (event) => {
          event.preventDefault();
          event.stopPropagation();
          block.open = !block.open;
        },
        { signal }
      );
      head.insertBefore(expand, head.firstChild);
    }

    const saved = block.getAttribute('data-collapsed');
    const codeRows = pre.querySelectorAll<HTMLElement>('.code-row');
    const content = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';
    const lines = codeRows.length || (content.match(/\n/g) || []).length + 1;
    const needsCollapse = saved === 'true' || (saved === null && CODE_MAX_LINES !== -1 && lines > CODE_MAX_LINES);

    if (needsCollapse && !block.classList.contains('is-collapsible')) {
      block.classList.add('is-collapsible');
      block.classList.add('is-collapsed');
      pre.style.height = `${COLLAPSED_HEIGHT}px`;
      pre.style.overflow = 'hidden';
      const more = document.createElement('div');
      more.className = 'code-expand-btn';
      more.innerHTML = `<i>${CHEVRON_ICON}</i>`;
      more.setAttribute('role', 'button');
      more.addEventListener(
        'click',
        () => {
          const collapsed = block.classList.toggle('is-collapsed');
          pre.style.height = collapsed ? `${COLLAPSED_HEIGHT}px` : '';
          pre.style.overflow = collapsed ? 'hidden' : '';
          more.classList.toggle('is-expanded', !collapsed);
          const icon = more.querySelector('i');
          if (icon) icon.style.transform = collapsed ? 'rotate(0deg)' : 'rotate(180deg)';
        },
        { signal }
      );
      block.appendChild(more);
    }
  });

  root.querySelectorAll<HTMLElement>('.tabs').forEach((container) => {
    const tabs = [...container.querySelectorAll<HTMLElement>('.nav-tabs .tab')];
    const panels = [...container.querySelectorAll<HTMLElement>('.tab-contents .tab-item-content')];
    if (!tabs.length) return;

    const activate = (index: number) => {
      tabs.forEach((tab, i) => tab.classList.toggle('active', i === index));
      panels.forEach((panel, i) => panel.classList.toggle('active', i === index));
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', (event) => { event.preventDefault(); activate(index); }, { signal });
    });

    const activeIdx = tabs.findIndex((tab) => tab.classList.contains('active'));
    activate(activeIdx >= 0 ? activeIdx : 0);
  });

  root.querySelectorAll<HTMLElement>('details.folding-tag').forEach((details) => {

    const summary = details.querySelector('summary');
    if (!summary) return;
    summary.addEventListener(
      'click',
      (event) => {

        if ((event.target as Element)?.closest('a')) event.preventDefault();
      },
      { signal }
    );
  });

  root.querySelectorAll<HTMLElement>('.hide-button').forEach((button) => {
    const parent = button.closest<HTMLElement>('.hide-block, .hide-inline');
    if (!parent) return;
    const content = parent.querySelector<HTMLElement>('.hide-content');
    if (!content) return;
    const inline = parent.classList.contains('hide-inline');
    if (!button.getAttribute('data-display')) {
      button.setAttribute('data-display', button.textContent?.trim() || '查看');
    }
    const original = button.getAttribute('data-display') || '查看';
    if (!content.hasAttribute('style')) content.style.display = 'none';
    button.addEventListener(
      'click',
      () => {
        const hidden = content.style.display === 'none' || !content.style.display;
        content.style.display = hidden ? (inline ? 'inline' : 'block') : 'none';
        button.textContent = hidden ? '收起' : original;
      },
      { signal }
    );
  });

  root.querySelectorAll<HTMLElement>('.anzhiyu-tip-wrapper').forEach((wrapper) => {
    const text = wrapper.querySelector<HTMLElement>('.anzhiyu-tip-text');
    const tip = wrapper.querySelector<HTMLElement>('.anzhiyu-tip');
    if (!text || !tip) return;

    const show = () => {
      tip.style.visibility = 'visible';
      tip.style.opacity = '1';
      tip.classList.add('show');
    };
    const hide = () => {
      tip.style.visibility = 'hidden';
      tip.style.opacity = '0';
      tip.classList.remove('show');
    };

    const trigger = tip.getAttribute('data-trigger') || (wrapper.classList.contains('tip-click') ? 'click' : 'hover');
    const delay = parseInt(tip.getAttribute('data-delay') || '0', 10);
    let showTimer = 0;
    let hideTimer = 0;

    if (trigger === 'click') {
      text.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        tip.classList.contains('show') ? hide() : show();
      }, { signal });
      const onDocClick = (event: Event) => { if (!wrapper.contains(event.target as Node)) hide(); };
      document.addEventListener('click', onDocClick, { signal });
    } else {
      text.addEventListener('mouseenter', () => {
        window.clearTimeout(hideTimer);
        showTimer = window.setTimeout(show, delay);
      }, { signal });
      text.addEventListener('mouseleave', () => {
        window.clearTimeout(showTimer);
        hideTimer = window.setTimeout(hide, 100);
      }, { signal });
    }
    disposers.push(() => { window.clearTimeout(showTimer); window.clearTimeout(hideTimer); });
  });

  const attr = (source: string, name: string): string | null => {
    const match = source.match(new RegExp(`(?:^|\\s)${name}=(?:"([^"]*)"|'([^']*)'|([^\\s}]+))`, 'i'));
    return match ? (match[1] ?? match[2] ?? match[3]) : null;
  };
  const normUrl = (value: string) =>
    value.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '').toLowerCase();
  const ICON_PROXY = 'https://url.snsou.cn/';
  const DEFAULT_ICON = '/favicon.ico';
  const CARD_SHIELD_API = 'https://url.dao.js.cn/api/url-card?defaultIcon=1';
  const isUrl = (value: string): boolean => /^https?:\/\//i.test(value);
  const absUrl = (value: string): string => {
    if (!value) return '';
    if (isUrl(value)) return value;
    if (value.startsWith('/')) {
      try { return new URL(value, window.location.origin).href; } catch { return ''; }
    }
    return '';
  };
  const isLocalIcon = (value: string): boolean => /\/api\/upload(?:\?|$)/.test(value);
  let siteDefaultIcon = '';

  const setIcon = (host: HTMLElement, icon: string, defaultIcon: string, internal: boolean): void => {
    let img = host.querySelector<HTMLImageElement>('img.tag-link-icon');
    if (!img) {
      host.querySelectorAll('iconify-icon, i, img').forEach((node) => node.remove());
      img = document.createElement('img');
      img.className = 'tag-link-icon';
      img.alt = '';
      img.loading = 'eager';
      host.appendChild(img);
    }
    const origin = absUrl(icon);
    const def = absUrl(defaultIcon);
    const shield = internal ? '' : absUrl(siteDefaultIcon);
    let src = '';
    let stage = 'none';
    if (origin === window.location.origin + DEFAULT_ICON) {
      src = origin; stage = 'origin';
    } else if (origin && !isLocalIcon(origin)) {
      src = ICON_PROXY + origin; stage = 'proxy';
    } else if (origin) {
      src = origin; stage = 'origin';
    } else if (def) {
      src = def; stage = 'default';
    } else if (shield) {
      src = shield; stage = 'shield';
    }
    img.dataset.anheyuIcon = '1';
    img.dataset.origin = origin;
    img.dataset.default = def;
    img.dataset.shield = shield;
    img.dataset.stage = stage;
    img.dataset.failed = '';
    if (src) {
      if (img.getAttribute('src') !== src) img.src = src;
    } else {
      img.removeAttribute('src');
    }
  };

  document.addEventListener('error', (event) => {
    const t = event.target;
    if (!(t instanceof HTMLImageElement) || t.dataset.anheyuIcon !== '1') return;
    if (t.dataset.failed === '1') return;
    const stage = t.dataset.stage || '';
    const origin = t.dataset.origin || '';
    const def = t.dataset.default || '';
    const shield = t.dataset.shield || '';
    if (stage === 'proxy' && isUrl(origin)) {
      t.dataset.stage = 'origin';
      t.src = origin;
      return;
    }
    if ((stage === 'proxy' || stage === 'origin') && isUrl(def)) {
      t.dataset.stage = 'default';
      t.src = def;
      return;
    }
    if (isUrl(shield) && stage !== 'shield') {
      t.dataset.stage = 'shield';
      t.src = shield;
      return;
    }
    t.dataset.failed = '1';
  }, { capture: true, signal });

  void fetch(CARD_SHIELD_API).then((r) => r.ok ? r.json() : null).then((d) => {
    if (!d || !isUrl(d.defaultIcon)) return;
    siteDefaultIcon = d.defaultIcon;
    root.querySelectorAll<HTMLImageElement>('img.tag-link-icon[data-anheyu-icon="1"]').forEach((img) => {
      const stage = img.dataset.stage || '';
      if (stage === 'shield') return;
      img.dataset.shield = siteDefaultIcon;
      if (stage === 'none') {
        img.dataset.stage = 'shield';
        img.src = siteDefaultIcon;
      }
    });
  }).catch(() => {});

  const linkNodes = [
    ...root.querySelectorAll<HTMLElement>('.anzhiyu-tag-link, .md-editor-code code'),
  ];
  let pendingCards: HTMLElement[] = [];
  for (const node of linkNodes) {
    if (node.classList.contains('anzhiyu-tag-link')) {
      pendingCards.push(node);
      continue;
    }
    const declarations = [...(node.textContent || '').matchAll(/\{linkcard\s+([^}]*)\}/gi)]
      .map((match) => ({ url: attr(match[1], 'url') || '', icon: attr(match[1], 'icon') }))
      .filter((decl) => decl.url);
    if (!declarations.length) continue;

    pendingCards.forEach((card, index) => {
      const href = card.querySelector<HTMLAnchorElement>('.tag-Link')?.getAttribute('href') || '';
      const matched = declarations.filter((decl) => normUrl(decl.url) === normUrl(href));
      const score = (icon: string | null) =>
        icon && isUrl(icon) ? 3 : icon && icon !== DEFAULT_ICON ? 2 : icon ? 0 : 1;
      const declared = matched.sort((a, b) => score(b.icon) - score(a.icon))[0] || declarations[index];
      const declaredIcon = isUrl(declared?.icon || '') ? declared!.icon : '';
      if (!declaredIcon) return;
      const left = card.querySelector<HTMLElement>('.tag-link-left');
      if (!left) return;
      let internal = false;
      try { internal = new URL(href, window.location.href).origin === window.location.origin; } catch { internal = false; }
      setIcon(left, declaredIcon, '', internal);
    });
    pendingCards = [];
  }

  pendingCards.forEach((card) => {
    const href = card.querySelector<HTMLAnchorElement>('.tag-Link')?.getAttribute('href') || '';
    let internal = false;
    try { internal = new URL(href, window.location.href).origin === window.location.origin; } catch { internal = false; }
    if (!internal) return;
    const left = card.querySelector<HTMLElement>('.tag-link-left');
    if (!left) return;
    setIcon(left, '', DEFAULT_ICON, true);
  });

  root.querySelectorAll<HTMLElement>('.anzhiyu-tag-link .tag-Link').forEach((card) => {
    const bottom = card.querySelector<HTMLElement>('.tag-link-bottom');
    if (!bottom) return;
    const right = bottom.querySelector<HTMLElement>('.tag-link-right');
    if (right) {
      const sitename = right.querySelector<HTMLElement>('.tag-link-sitename');
      if (sitename && !(sitename.textContent || '').trim()) {
        const parsed = new URL((card as HTMLAnchorElement).href || window.location.href, window.location.href);
        sitename.textContent = parsed.hostname.replace(/^www\./, '');
      }
      const fullUrl = absUrl((card as HTMLAnchorElement).href);
      if (fullUrl) {
        let urlNode = right.querySelector<HTMLElement>('.tag-link-url');
        if (!urlNode) {
          urlNode = document.createElement('span');
          urlNode.className = 'tag-link-url';
          right.appendChild(urlNode);
        }
        urlNode.textContent = fullUrl;
      }
    }
    const tips = card.querySelector<HTMLElement>('.tag-link-tips');
    if (tips && !(tips.textContent || '').trim()) tips.textContent = '引用站外地址';
    bottom.querySelectorAll('.tag-link-arrow-icon').forEach((node) => node.remove());
    const arrow = document.createElement('iconify-icon');
    arrow.setAttribute('icon', 'fa6-solid:angle-right');
    arrow.className = 'tag-link-arrow-icon';
    bottom.appendChild(arrow);
  });

  root.querySelectorAll<HTMLElement>('[data-inline-password]').forEach((pw) => {
    const toggle = () => pw.classList.toggle('revealed');
    pw.addEventListener('click', toggle, { signal });
    pw.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
    }, { signal });
  });

  root.querySelectorAll<HTMLVideoElement>('.video-gallery-video').forEach((video) => {
    const seek = () => {
      try {
        const duration = video.duration;
        const target = Number.isFinite(duration) && duration > 0
          ? Math.min(0.001, Math.max(0, duration - 0.001))
          : 0.001;
        if (video.currentTime < target) video.currentTime = target;
      } catch {   }
    };
    if (video.readyState >= 1) seek();
    else video.addEventListener('loadedmetadata', seek, { once: true, signal });
  });

  cleanup = () => {
    ac.abort();
    disposers.forEach((fn) => fn());
    disposers.length = 0;
  };
}

document.addEventListener('astro:page-load', () => {
  cleanup?.();
  cleanup = undefined;
  mount();
});
document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = undefined;
});
