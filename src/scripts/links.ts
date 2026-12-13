import { navigate } from 'astro:transitions/client';
import { apiUrl } from '../lib/auth';

document.addEventListener('astro:page-load', () => {
  const form = document.querySelector<HTMLFormElement>('[data-link-apply]');
  const msg = document.querySelector<HTMLElement>('[data-apply-msg]');
  if (!form || !msg) return;

  const conditions = Array.from(document.querySelectorAll<HTMLInputElement>('[data-condition]'));
  const applyCard = document.querySelector<HTMLElement>('[data-apply-form]');
  let applyType = 'NEW';

  const syncGate = () => {
    if (!applyCard) return;
    applyCard.hidden = conditions.length > 0 && conditions.some((item) => !item.checked);
  };
  conditions.forEach((item) => item.addEventListener('change', syncGate));
  syncGate();

  const updateFields = document.querySelector<HTMLElement>('[data-update-fields]');
  document.querySelectorAll<HTMLButtonElement>('[data-apply-type]').forEach((button) => {
    button.addEventListener('click', () => {
      applyType = button.dataset.applyType || 'NEW';
      document.querySelectorAll<HTMLButtonElement>('[data-apply-type]').forEach((item) => {
        item.classList.toggle('active', item === button);
      });
      if (updateFields) updateFields.hidden = applyType !== 'UPDATE';
    });
  });

  document.querySelector<HTMLButtonElement>('[data-random-visit]')?.addEventListener('click', async () => {
    try {
      const response = await fetch(apiUrl('/public/links/random?num=1'));
      const json = await response.json();
      const link = json?.data?.[0];
      if (link?.url) {
        void navigate(`/external-link-warning?url=${encodeURIComponent(link.url)}`, { history: 'auto' });
      }
    } catch {}
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (conditions.length && conditions.some((item) => !item.checked)) {
      msg.textContent = '请先勾选全部申请条件';
      return;
    }
    const data = new FormData(form);
    const captchaEl = document.getElementById('link-captcha') as any;
    const captcha = captchaEl && typeof captchaEl.verify === 'function'
      ? await captchaEl.verify()
      : captchaEl && typeof captchaEl.getCaptchaParams === 'function'
        ? await captchaEl.getCaptchaParams()
        : {};
    if (captcha === null) return;
    if (applyType === 'UPDATE' && !String(data.get('update_reason') || '').trim()) {
      msg.textContent = '请说明修改原因';
      return;
    }
    const body = {
      name: data.get('name'),
      url: data.get('url'),
      logo: data.get('logo') || undefined,
      siteshot: data.get('siteshot') || undefined,
      description: data.get('description') || undefined,
      email: data.get('email'),
      rss_url: data.get('rss_url') || undefined,
      original_url: applyType === 'UPDATE' ? data.get('original_url') || undefined : undefined,
      update_reason: applyType === 'UPDATE' ? data.get('update_reason') || undefined : undefined,
      type: applyType,
      ...captcha,
    };
    msg.textContent = '提交中…';
    try {
      const response = await fetch(apiUrl('/public/links'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await response.json();
      msg.textContent = json.code === 200
        ? (json.message || '申请已提交，等待审核')
        : (json.message || '提交失败');
    } catch (error: any) {
      msg.textContent = '提交失败：' + error.message;
    }
  });
});
