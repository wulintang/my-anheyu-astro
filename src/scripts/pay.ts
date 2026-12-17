import { qrToDataUrl } from './qrcode';

let mounted = false;
let currentAbort: AbortController | null = null;

function mount(): void {
  if (mounted) return;
  const root = document.querySelector<HTMLElement>('[data-pay-root]');
  if (!root) return;
  mounted = true;

  const ac = new AbortController();
  currentAbort = ac;

  const payDisplay = root.querySelector<HTMLElement>('[data-pay-display]');
  const payTitle = root.querySelector<HTMLElement>('[data-pay-title]');
  const payDesc = root.querySelector<HTMLElement>('[data-pay-desc]');
  const payFooter = root.querySelector<HTMLElement>('[data-pay-footer]');
  const payQr = root.querySelector<HTMLImageElement>('[data-pay-qr]');
  const payMethods = root.querySelector<HTMLElement>('[data-pay-methods]');
  const methodBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-pay-method]')];

  const bankCard = root.querySelector<HTMLElement>('[data-bank-card]');
  const bankTabs = [...root.querySelectorAll<HTMLButtonElement>('[data-bank-tab]')];
  const cardDisplay = root.querySelector<HTMLElement>('[data-card-display]');
  const bankName = root.querySelector<HTMLElement>('[data-bank-name]');
  const cardHolder = root.querySelector<HTMLElement>('[data-card-holder]');
  const cardNumber = root.querySelector<HTMLElement>('[data-card-number]');
  const copyBtn = root.querySelector<HTMLButtonElement>('[data-copy-btn]');
  const bankQr = root.querySelector<HTMLImageElement>('[data-bank-qr]');
  const bankStatus = root.querySelector<HTMLElement>('[data-bank-status]');

  let payType = 'all';
  let cardIndex = 0;

  const drawQr = (img: HTMLImageElement | null, text: string, size: number): void => {
    if (!img) return;
    try {
      img.src = qrToDataUrl(text, size);
      img.alt = '二维码';
    } catch {
      img.alt = '二维码生成失败';
    }
  };

  const setActiveMethod = (type: string): void => {
    methodBtns.forEach((btn) => {
      const active = btn.dataset.type === type;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });
  };

  const updatePayDisplay = (): void => {
    if (!payDisplay) return;
    payDisplay.setAttribute('data-type', payType);
    const showMethods = payType === 'all';
    if (payMethods) payMethods.classList.toggle('hidden', !showMethods);

    if (payType === 'all') {
      if (payTitle) payTitle.textContent = '扫码获取账户信息';
      if (payDesc) payDesc.textContent = '以下为本人收款账户信息，扫码可获取';
      if (payFooter) payFooter.textContent = '扫码可获取本人账户信息';
      drawQr(payQr, window.location.href, 216);
      return;
    }

    const btn = methodBtns.find((b) => b.dataset.type === payType);
    if (!btn) return;
    if (payTitle) payTitle.textContent = btn.dataset.title || '';
    if (payDesc) payDesc.textContent = btn.dataset.desc || '';
    if (payFooter) payFooter.textContent = btn.dataset.footer || '';
    const imgSrc = btn.dataset.qrSrc || '';
    const qrTarget = btn.dataset.qrTarget || '';
    if (payQr) {
      if (imgSrc) {
        payQr.src = imgSrc;
        payQr.alt = '收款码';
      } else if (qrTarget) {
        drawQr(payQr, qrTarget, 216);
      }
    }
  };

  const formatNumber = (n: string): string => n.replace(/(\d{4})/g, '$1 ').trim();

  const updateCardDisplay = (): void => {
    const tab = bankTabs[cardIndex];
    if (!tab) return;
    const name = tab.dataset.name || '';
    const holder = tab.dataset.holder || '';
    const number = tab.dataset.number || '';
    const color = tab.dataset.color || '';
    if (bankName) bankName.textContent = name;
    if (cardHolder) cardHolder.textContent = holder;
    if (cardNumber) cardNumber.textContent = formatNumber(number);
    if (cardDisplay && color) cardDisplay.style.setProperty('--pay-bank-color', color);
    if (bankStatus) bankStatus.textContent = `已显示${name}卡片`;

    bankTabs.forEach((t, i) => {
      t.setAttribute('aria-selected', String(i === cardIndex));
      t.classList.toggle('is-active', i === cardIndex);
    });

    drawQr(bankQr, `银行:${name}\n卡号:${number}\n持卡人:${holder}`, 156);
  };

  methodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      payType = btn.dataset.type || 'all';
      setActiveMethod(payType);
      updatePayDisplay();
    }, { signal: ac.signal });
  });

  bankTabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      cardIndex = i;
      updateCardDisplay();
    }, { signal: ac.signal });
  });

  copyBtn?.addEventListener('click', () => {
    const number = bankTabs[cardIndex]?.dataset.number || '';
    if (!number) return;
    const done = () => {
      if (!copyBtn) return;
      copyBtn.textContent = '已复制';
      setTimeout(() => { copyBtn.textContent = '复制'; }, 1500);
    };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(number).then(done).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = number;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    }
  }, { signal: ac.signal });

  let startX = 0;
  bankCard?.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
  }, { passive: true, signal: ac.signal });
  bankCard?.addEventListener('touchend', (e) => {
    const diff = e.changedTouches[0].clientX - startX;
    if (Math.abs(diff) <= 50) return;
    if (diff < 0 && cardIndex < bankTabs.length - 1) cardIndex++;
    else if (diff > 0 && cardIndex > 0) cardIndex--;
    updateCardDisplay();
  }, { passive: true, signal: ac.signal });

  const ua = navigator.userAgent.toLowerCase();
  if (/alipay|alipayclient/.test(ua)) payType = 'alipay';
  else if (/micromessenger/.test(ua)) payType = 'wechat';
  else if (/qq/.test(ua)) payType = 'qq';
  else payType = 'all';

  setActiveMethod(payType);
  updatePayDisplay();
  updateCardDisplay();
}

document.addEventListener('astro:page-load', mount);
document.addEventListener('astro:before-swap', () => {
  currentAbort?.abort();
  currentAbort = null;
  mounted = false;
});
