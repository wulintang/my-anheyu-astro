type ColorMode = 'light' | 'dark';





type Diagram = { code: string; mount: HTMLElement };

const diagrams: Diagram[] = [];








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
  
  document.querySelectorAll<HTMLElement>('code.language-mermaid').forEach((code) => {
    if (code.closest('.mermaid-rendered')) return;
    const block = code.querySelector<HTMLElement>('.md-editor-code-block') ?? code;
    const source = (block.textContent ?? '').trim();
    if (!source) return;
    const mount = code.closest('details') ?? code.parentElement ?? code;
    diagrams.push({ code: source, mount });
  });

  
  document.querySelectorAll<HTMLElement>('div[data-mermaid-code]').forEach((div) => {
    if (div.closest('.mermaid-rendered')) return;
    const source = (div.getAttribute('data-mermaid-code') ?? '').trim();
    if (!source) return;
    diagrams.push({ code: source, mount: div });
  });

  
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
      
      const host = document.createElement('div');
      host.className = 'mermaid-rendered';
      d.mount.appendChild(host);
      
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


document.addEventListener('astro:page-load', boot);
boot();
