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
  root.querySelectorAll<HTMLElement>('.hide-block').forEach((block) => {
    const button = block.querySelector<HTMLElement>('.hide-button');
    const content = block.querySelector<HTMLElement>('.hide-content');
    if (!button || !content) return;
    const original = button.getAttribute('data-display') || button.textContent?.trim() || '查看';
    content.style.display = 'none';
    button.addEventListener(
      'click',
      () => {
        const hidden = content.style.display === 'none';
        content.style.display = hidden ? 'block' : 'none';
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
  const faIcon = (name: string, className = '') => {
    const el = document.createElement('iconify-icon');
    el.setAttribute('icon', name);
    if (className) el.className = className;
    return el;
  };
  root.querySelectorAll<HTMLElement>('.anzhiyu-tag-link .tag-Link').forEach((card) => {
    const bottom = card.querySelector<HTMLElement>('.tag-link-bottom');
    if (!bottom) return;
    const left = bottom.querySelector<HTMLElement>('.tag-link-left');
    const right = bottom.querySelector<HTMLElement>('.tag-link-right');

    if (left && !left.querySelector('img, i, iconify-icon')) {
      left.appendChild(faIcon('rivet-icons:link'));
    }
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
      bottom.appendChild(faIcon('fa6-solid:angle-right', 'tag-link-arrow-icon'));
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
