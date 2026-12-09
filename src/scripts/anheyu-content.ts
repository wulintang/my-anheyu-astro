/**
 * 后端编辑器（anheyu-app）content_html 的交互对齐层。
 *
 * 后端正文由 PostContent/index.tsx 在客户端补全大量交互（代码块折叠/复制、
 * tabs 切换、折叠框、隐藏块、Tip 气泡、LinkCard 图标、视频首帧）。本站 SSR
 * 直接 set:html 输出 content_html，这些交互不会自带。这里按后端同样的 class
 * 与行为逐项补齐，走 astro:page-load 重绑、astro:before-swap 清理，保证 SPA
 * 切篇后仍生效。
 *
 * 视觉配色一律沿用本站语义 token（见 prose.css），不引入后端 --anzhiyu-* 变量。
 */

const COPY_ICON =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const CHECK_ICON =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
const CHEVRON_ICON =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

const CODE_MAX_LINES = 12; // 超过此行数默认折叠（后端 codeMaxLines 语义）
const COLLAPSED_HEIGHT = 220;

let cleanup: (() => void) | undefined;

function mount(): void {
  const root = document.querySelector<HTMLElement>('.prose');
  if (!root) return;

  const ac = new AbortController();
  const { signal } = ac;
  const disposers: Array<() => void> = [];

  /* ---------------------------------------------------- 代码块 ------------- */
  root.querySelectorAll<HTMLElement>('details.md-editor-code').forEach((block) => {
    const head = block.querySelector<HTMLElement>('.md-editor-code-head');
    const pre = block.querySelector<HTMLPreElement>('pre');
    if (!head || !pre) return;

    // 复制按钮（用真实 button，避免点 summary 内元素切换 details.open）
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
          const code = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';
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

    // 展开/收起箭头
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

    // 按行数折叠（尊重后端写好的 data-collapsed）
    const saved = block.getAttribute('data-collapsed');
    const content = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';
    const lines = (content.match(/\n/g) || []).length + 1;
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

  /* ---------------------------------------------------- tabs 分栏 ---------- */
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

  /* ---------------------------------------------------- 折叠框 ------------- */
  root.querySelectorAll<HTMLElement>('details.folding-tag').forEach((details) => {
    // 后端正文里这类块默认不带 open；若带了则尊重原文。这里只补交互，不改 open 状态。
    const summary = details.querySelector('summary');
    if (!summary) return;
    summary.addEventListener(
      'click',
      (event) => {
        // 浏览器原生已处理 details 开合，这里只阻止 summary 内链接误跳。
        if ((event.target as Element)?.closest('a')) event.preventDefault();
      },
      { signal }
    );
  });

  /* ---------------------------------------------------- 隐藏块 ------------- */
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

  /* ---------------------------------------------------- Tip 气泡 ----------- */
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

  /* ---------------------------------------------------- LinkCard 图标 ------ */
  // 后端生成 content_html 时把作者写的 icon= 丢了，并把默认图标写成冒号格式
  // （api.iconify.design/rivet-icons:link.svg，404）。源码块紧跟在卡片组后面，
  // 这里按 url 把作者声明的 icon 回填：http(s) 直接用，prefix:name 转正确格式。
  const attr = (source: string, name: string): string | null => {
    const match = source.match(new RegExp(`(?:^|\\s)${name}=(?:"([^"]*)"|'([^']*)'|([^\\s}]+))`, 'i'));
    return match ? (match[1] ?? match[2] ?? match[3]) : null;
  };
  const normUrl = (value: string) =>
    value.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '').toLowerCase();
  const iconSrc = (icon: string | null): string => {
    if (icon && /^https?:\/\//i.test(icon)) return icon;
    const [prefix, ...rest] = (icon || 'rivet-icons:link').split(':');
    return prefix && rest.length
      ? `https://api.iconify.design/${prefix}/${rest.join(':')}.svg?color=currentColor`
      : '';
  };
  const makeIconImg = (src: string, className = ''): HTMLImageElement => {
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    img.loading = 'eager';
    if (className) img.className = className;
    return img;
  };

  const linkNodes = [
    ...root.querySelectorAll<HTMLElement>('.anzhiyu-tag-link, .md-editor-code .md-editor-code-block'),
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
      // 同一源码块里既有渲染后的声明（icon 已被后端换成默认），也有围栏内作者原始写法。
      // 优先级：http(s) 自定义图标 > 非默认的 prefix:name > 无 icon（用默认）> 被替换的默认值。
      const matched = declarations.filter((decl) => normUrl(decl.url) === normUrl(href));
      const score = (icon: string | null) =>
        icon && /^https?:\/\//i.test(icon) ? 3 : icon && icon !== 'rivet-icons:link' ? 2 : icon ? 0 : 1;
      const declared = matched.sort((a, b) => score(b.icon) - score(a.icon))[0] || declarations[index];
      const left = card.querySelector<HTMLElement>('.tag-link-left');
      if (!left) return;
      const src = iconSrc(declared?.icon ?? null);
      if (!src) return;
      const img = left.querySelector<HTMLImageElement>('img');
      if (img) {
        if (img.getAttribute('src') !== src) img.src = src;
      } else if (!left.querySelector('i, iconify-icon')) {
        left.appendChild(makeIconImg(src));
      }
    });
    pendingCards = [];
  }
  // 没有源码块可对照的卡片（或组尾多余卡片）用默认图标
  pendingCards.forEach((card) => {
    const left = card.querySelector<HTMLElement>('.tag-link-left');
    if (!left) return;
    const src = iconSrc(null);
    const img = left.querySelector<HTMLImageElement>('img');
    if (img && img.getAttribute('src') !== src) img.src = src;
    else if (!img && !left.querySelector('i, iconify-icon')) left.appendChild(makeIconImg(src));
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
    }
    const tips = card.querySelector<HTMLElement>('.tag-link-tips');
    if (tips && !(tips.textContent || '').trim()) tips.textContent = '引用站外地址';
    if (!bottom.querySelector('.tag-link-arrow-icon')) {
      bottom.appendChild(makeIconImg(iconSrc('fa6-solid:angle-right'), 'tag-link-arrow-icon'));
    }
  });

  /* ---------------------------------------------------- 行内密码显隐 ------- */
  root.querySelectorAll<HTMLElement>('[data-inline-password]').forEach((pw) => {
    const toggle = () => pw.classList.toggle('revealed');
    pw.addEventListener('click', toggle, { signal });
    pw.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
    }, { signal });
  });

  /* ---------------------------------------------------- 视频首帧 ----------- */
  root.querySelectorAll<HTMLVideoElement>('.video-gallery-video').forEach((video) => {
    const seek = () => {
      try {
        const duration = video.duration;
        const target = Number.isFinite(duration) && duration > 0
          ? Math.min(0.001, Math.max(0, duration - 0.001))
          : 0.001;
        if (video.currentTime < target) video.currentTime = target;
      } catch { /* 移动端可能拒绝过早 seek */ }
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
