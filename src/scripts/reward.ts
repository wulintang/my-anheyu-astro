const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[c] as string));

function bind(): void {
  const card = document.getElementById('reward-card') as HTMLElement | null;
  const dialog = document.querySelector<HTMLElement>('[data-reward-dialog]');
  if (!card || !dialog) return;

  const qrs = dialog.querySelector<HTMLElement>('[data-reward-qrs]');
  const titleEl = dialog.querySelector<HTMLElement>('[data-reward-title]');
  const openers = card.querySelectorAll<HTMLElement>('[data-reward-open]');
  const closers = dialog.querySelectorAll<HTMLElement>('[data-reward-close]');

  const wechat = card.dataset.wechatQr || '';
  const alipay = card.dataset.alipayQr || '';
  if (titleEl) titleEl.textContent = card.dataset.rewardTitle || '打赏支持';
  if (qrs) {
    const parts: string[] = [];
    if (wechat) parts.push(`<div class="reward-qr-item"><img src="${esc(wechat)}" alt="微信打赏" /><span class="reward-qr-label">微信</span></div>`);
    if (alipay) parts.push(`<div class="reward-qr-item"><img src="${esc(alipay)}" alt="支付宝打赏" /><span class="reward-qr-label">支付宝</span></div>`);
    qrs.innerHTML = parts.join('') || '<p class="text-step--1 text-fg-muted">暂未配置打赏二维码</p>';
  }

  const open = () => { dialog.hidden = false; };
  const close = () => { dialog.hidden = true; };

  openers.forEach((el) => {
    if ((el as any)._rewardBound) return;
    (el as any)._rewardBound = true;
    el.addEventListener('click', open);
  });
  closers.forEach((el) => {
    if ((el as any)._rewardBound) return;
    (el as any)._rewardBound = true;
    el.addEventListener('click', close);
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const d = document.querySelector<HTMLElement>('[data-reward-dialog]');
  if (d && !d.hidden) d.hidden = true;
});

let tipsTimer = 0;

function bindTips(): void {
  window.clearInterval(tipsTimer);
  const wordEl = document.querySelector<HTMLElement>('[data-tips-word]');
  const wordsEl = document.querySelector<HTMLElement>('[data-tips-words]');
  if (!wordEl || !wordsEl) return;
  let words: string[] = [];
  try { words = JSON.parse(wordsEl.textContent || '[]'); } catch { words = []; }
  if (words.length < 2) return;
  let i = words.length - 1;
  tipsTimer = window.setInterval(() => {
    wordEl.setAttribute('data-switching', '');
    window.setTimeout(() => {
      i = (i + 1) % words.length;
      wordEl.textContent = words[i];
      wordEl.removeAttribute('data-switching');
    }, 200);
  }, 2000);
}

function mount(): void {
  bind();
  bindTips();
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  window.clearInterval(tipsTimer);
});
