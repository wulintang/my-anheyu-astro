interface WechatView {
  qr: string;
  tips: string;
  name: string;
  description: string;
  buttonText: string;
  avatar: string;
}

interface WechatConfig {
  official: WechatView;
  personal: WechatView;
}

let cleanup: (() => void) | undefined;

function mount(): void {
  const root = document.querySelector<HTMLElement>('[data-wechat-page]');
  if (!root) return;

  const raw = root.dataset.wechatConfig;
  if (!raw) return;

  let config: WechatConfig;
  try {
    config = JSON.parse(raw) as WechatConfig;
  } catch {
    return;
  }

  const ac = new AbortController();
  const qr = root.querySelector<HTMLImageElement>('[data-wechat-qr]');
  const tips = root.querySelector<HTMLElement>('[data-wechat-tips]');
  const name = root.querySelector<HTMLElement>('[data-wechat-name]');
  const description = root.querySelector<HTMLElement>('[data-wechat-description]');
  const avatar = root.querySelector<HTMLImageElement>('[data-wechat-avatar]');
  const button = root.querySelector<HTMLButtonElement>('[data-wechat-toggle]');

  const apply = (view: WechatView) => {
    if (qr && qr.getAttribute('src') !== view.qr) qr.src = view.qr;
    if (qr) qr.alt = view.tips;
    if (tips) tips.textContent = view.tips;
    if (name) name.textContent = view.name;
    if (description) description.textContent = view.description;
    if (avatar && avatar.getAttribute('src') !== view.avatar) avatar.src = view.avatar;
    if (button) button.textContent = view.buttonText;
  };

  let personal = false;
  button?.addEventListener('click', () => {
    personal = !personal;
    apply(personal ? config.personal : config.official);
  }, { signal: ac.signal });

  const preload = new Image();
  preload.src = config.personal.qr;

  cleanup = () => ac.abort();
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
