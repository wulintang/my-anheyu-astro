import { qrToDataUrl } from './qrcode';

let mounted = false;
let currentAbort: AbortController | null = null;

function mount(): void {
  if (mounted) return;
  const root = document.querySelector<HTMLElement>('[data-lianxiwo-root]');
  if (!root) return;
  mounted = true;

  const ac = new AbortController();
  currentAbort = ac;

  const tabs = [...root.querySelectorAll<HTMLElement>('[data-tab]')];
  const panels = [...root.querySelectorAll<HTMLElement>('[data-panel]')];
  const main = root.querySelector<HTMLElement>('[data-lianxiwo-main]');
  const qrImg = root.querySelector<HTMLImageElement>('[data-lianxiwo-qr]');
  const watermarkIcon = root.querySelector<HTMLElement>('[data-watermark-icon]');
  const watermark = root.querySelector<HTMLElement>('.lianxiwo-watermark');

  const syncWatermarkSize = (): void => {
    if (!watermarkIcon || !watermark) return;
    const size = getComputedStyle(watermark).getPropertyValue('--wm-size').trim().replace('px', '');
    if (size) {
      watermarkIcon.setAttribute('width', size);
      watermarkIcon.setAttribute('height', size);
    }
  };

  const renderQr = (target: string): void => {
    if (!qrImg) return;
    try {
      qrImg.src = qrToDataUrl(target, 180);
      qrImg.alt = '二维码';
    } catch {
      qrImg.alt = '二维码生成失败';
    }
  };

  const activate = (index: number): void => {
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute('aria-selected', String(active));
      tab.classList.toggle('is-active', active);
    });
    panels.forEach((panel, i) => {
      panel.classList.toggle('hidden', i !== index);
    });
    const tab = tabs[index];
    const color = tab?.dataset.color || '';
    if (main && color) main.style.setProperty('--lxw-color', color);
    const icon = tab?.dataset.icon;
    if (watermarkIcon && icon) watermarkIcon.setAttribute('icon', icon);
    const target = tabs[index]?.dataset.qrTarget || '';
    if (target) renderQr(target);
  };

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => activate(i), { signal: ac.signal });
  });

  syncWatermarkSize();
  window.addEventListener('resize', syncWatermarkSize, { signal: ac.signal });
  activate(0);
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  currentAbort?.abort();
  currentAbort = null;
  mounted = false;
});
