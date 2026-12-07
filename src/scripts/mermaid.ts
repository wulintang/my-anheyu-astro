type ColorMode = 'light' | 'dark';

// 后端 anheyu content_html 里的 mermaid 结构（实测 /posts/vZeI）：
//   <details class="md-editor-code"><summary>...<pre><code class="language-mermaid">
//     <span class="md-editor-code-block">源码</span></code></pre></details>
// 兼容另外两种：div[data-mermaid-code]（属性里存源码）、pre > code.language-mermaid（裸结构）。
type Diagram = { code: string; mount: HTMLElement };

const diagrams: Diagram[] = [];

/*
 * Mermaid 11 的 flowchart.setupToolTips 会给 g.node 绑定 mouseover/mouseout，
 * 回调里调用 d3 selection.transition()。打包后它拿到的 selection 与 d3-transition
 * 不是同一实例，于是悬停节点时抛 `t.transition is not a function`（上游已知问题：
 * docusaurus#12938，11.17.2/12.x 可复现）。这里只在 render 期间拦截这两个 tooltip
 * 监听器，保留图表渲染与其他交互，避免错误事件链。
 */
const nativeAddEventListener = EventTarget.prototype.addEventListener;
let suppressTooltipHandlers = false;

EventTarget.prototype.addEventListener = function (
  this: EventTarget,
  type: string,
  listener: EventListenerOrEventListenerObject | null,
  options?: boolean | AddEventListenerOptions,
) {
  if (
    suppressTooltipHandlers &&
    (type === 'mouseover' || type === 'mouseout') &&
    this instanceof Element &&
    this.tagName.toLowerCase() === 'g' &&
    this.classList.contains('node')
  ) {
    return;
  }
  return nativeAddEventListener.call(this, type, listener, options);
};

let modeListenerBound = false;
let rerender: ((mode: ColorMode) => void) | null = null;

function scanDiagrams() {
  // 1) code.language-mermaid（后端主用）
  document.querySelectorAll<HTMLElement>('code.language-mermaid').forEach((code) => {
    if (code.closest('.mermaid-rendered')) return;
    const block = code.querySelector<HTMLElement>('.md-editor-code-block') ?? code;
    const source = (block.textContent ?? '').trim();
    if (!source) return;
    const mount = code.closest('details') ?? code.parentElement ?? code;
    diagrams.push({ code: source, mount });
  });

  // 2) div[data-mermaid-code]（源码在属性里）
  document.querySelectorAll<HTMLElement>('div[data-mermaid-code]').forEach((div) => {
    if (div.closest('.mermaid-rendered')) return;
    const source = (div.getAttribute('data-mermaid-code') ?? '').trim();
    if (!source) return;
    diagrams.push({ code: source, mount: div });
  });

  // 3) 兜底：主题原生 [data-mermaid="true"]
  document.querySelectorAll<HTMLElement>('[data-mermaid="true"]').forEach((div) => {
    if (div.closest('.mermaid-rendered')) return;
    const source = (div.textContent ?? '').trim();
    if (!source) return;
    diagrams.push({ code: source, mount: div });
  });
}

function boot() {
  scanDiagrams();
  if (diagrams.length === 0) return;
  if (rerender) {
    rerender(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    return;
  }
  import('mermaid').then(({ default: mermaid }) => {
    const createSvgHost = (d: Diagram): HTMLElement => {
      const existing = d.mount.querySelector<HTMLElement>(':scope > .mermaid-rendered');
      if (existing) return existing;
      // 在 details 里插到 </pre> 之后；插入一个承载 SVG 的 div，保留原 code
      const host = document.createElement('div');
      host.className = 'mermaid-rendered';
      d.mount.appendChild(host);
      // 后端 details 默认 open，渲染后把 summary 的 code-lang 保留即可
      return host;
    };

    let pendingMode: ColorMode | null = null;
    let rendering = false;
    let generation = 0;

    const renderDiagrams = async (mode: ColorMode) => {
      pendingMode = mode;
      if (rendering) return;

      rendering = true;
      suppressTooltipHandlers = true;
      try {
        while (pendingMode) {
          const activeMode = pendingMode;
          pendingMode = null;
          const renderGeneration = ++generation;

          mermaid.initialize({
            startOnLoad: false,
            theme: activeMode === 'dark' ? 'dark' : 'default',
            securityLevel: 'strict'
          });

          const results: { svg: string; bindFunctions?: (el: Element) => void }[] = [];
          for (const d of diagrams) {
            try {
              results.push(await mermaid.render(`mermaid-${renderGeneration}-${results.length}`, d.code));
            } catch (err) {
              console.error('[Mermaid] render failed:', err);
              results.push({ svg: '' });
            }
          }

          if (pendingMode) continue;

          results.forEach((result, index) => {
            if (!result.svg) return;
            const host = createSvgHost(diagrams[index]);
            host.innerHTML = result.svg;
            result.bindFunctions?.(host);
          });
        }
      } catch (error) {
        console.error('Failed to render Mermaid diagrams.', error);
      } finally {
        suppressTooltipHandlers = false;
        rendering = false;
        if (pendingMode) void renderDiagrams(pendingMode);
      }
    };

    const currentMode = (): ColorMode =>
      document.documentElement.classList.contains('dark') ? 'dark' : 'light';

    rerender = (mode: ColorMode) => { void renderDiagrams(mode); };

    if (!modeListenerBound) {
      modeListenerBound = true;
      document.addEventListener('astro-narrow:color-mode-change', (event) => {
        const mode = (event as CustomEvent<{ mode?: ColorMode }>).detail?.mode;
        void renderDiagrams(mode === 'dark' || mode === 'light' ? mode : currentMode());
      });
    }

    void renderDiagrams(currentMode());
  });
}

boot();
// SPA 切页后重新扫描新文章的 mermaid 代码块（模块级事件监听只绑定一次，re-render 用 rerender 钩子）
document.addEventListener('astro:page-load', boot);
