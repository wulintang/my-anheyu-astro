import { apiUrl } from '../lib/auth';

interface Application {
  id: string | number;
  name: string;
  description?: string;
  status: string;
  type?: string;
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已拒绝',
  INVALID: '已失效',
};

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string)
  );
}

document.addEventListener('astro:page-load', () => {
  const form = document.querySelector<HTMLFormElement>('[data-link-apply]');
  const msg = document.querySelector<HTMLElement>('[data-apply-msg]');
  if (!form || !msg) return;

  const conditions = Array.from(document.querySelectorAll<HTMLInputElement>('[data-condition]'));
  let applyType = 'NEW';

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
      if (link?.url) window.open(link.url, '_blank', 'noopener,noreferrer');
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

  const listBody = document.querySelector<HTMLElement>('[data-apps-body]');
  const count = document.querySelector<HTMLElement>('[data-apps-count]');
  const statusSelect = document.querySelector<HTMLSelectElement>('[data-apps-status]');
  const searchInput = document.querySelector<HTMLInputElement>('[data-apps-search]');
  const pager = document.querySelector<HTMLElement>('[data-apps-pager]');
  if (listBody && count && statusSelect && searchInput && pager) {
    const PAGE_SIZE = 20;
    let page = 1;
    let status = '';
    let name = '';
    let generation = 0;
    let timer: number | undefined;

    document.addEventListener('astro:before-swap', () => {
      generation++;
      if (timer) window.clearTimeout(timer);
    });

    const render = (items: Application[]) => {
      if (items.length === 0) {
        listBody.innerHTML = '<p class="apps-empty">暂无申请记录</p>';
        return;
      }
      listBody.innerHTML = items.map((item) => {
        const statusLabel = STATUS_LABEL[item.status] || item.status || '';
        const typeLabel = item.type === 'UPDATE' ? '修改' : '新增';
        return `<div class="app-item">
          <div class="app-item-head">
            <span class="app-name" title="${esc(item.name)}">${esc(item.name)}</span>
            <span class="app-tags">
              ${statusLabel ? `<span class="app-tag" data-status="${esc(item.status)}">${esc(statusLabel)}</span>` : ''}
              <span class="app-tag" data-type>${typeLabel}</span>
            </span>
          </div>
          <div class="app-desc" title="${esc(item.description || '')}">${esc(item.description || '暂无描述')}</div>
        </div>`;
      }).join('');
    };

    const renderPager = (total: number) => {
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const button = (label: string, target: number, disabled: boolean) =>
        `<button type="button" class="apps-page-btn" data-apps-page="${target}"${disabled ? ' disabled' : ''}>${label}</button>`;
      pager.innerHTML =
        button('上一页', page - 1, page <= 1) +
        `<span class="apps-page-info">${page} / ${totalPages}</span>` +
        button('下一页', page + 1, page >= totalPages);
      pager.querySelectorAll<HTMLButtonElement>('[data-apps-page]').forEach((item) => {
        item.addEventListener('click', () => {
          const target = Number(item.dataset.appsPage);
          if (Number.isFinite(target) && target !== page) {
            page = target;
            void load();
          }
        });
      });
    };

    const load = async () => {
      const current = ++generation;
      listBody.innerHTML = '<p class="apps-empty">加载中…</p>';
      const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (status) query.set('status', status);
      if (name) query.set('name', name);
      try {
        const response = await fetch(apiUrl(`/public/links/applications?${query.toString()}`));
        const json = await response.json();
        if (current !== generation) return;
        if (json.code !== 200) throw new Error(json.message || '加载失败');
        const data = json.data || {};
        const list: Application[] = Array.isArray(data.list) ? data.list : [];
        const total = Number(data.total || 0);
        count.textContent = `（共 ${total} 条）`;
        render(list);
        renderPager(total);
      } catch {
        if (current !== generation) return;
        count.textContent = '（共 0 条）';
        listBody.innerHTML = '<p class="apps-empty">申请列表加载失败</p>';
        pager.innerHTML = '';
      }
    };

    statusSelect.addEventListener('change', () => {
      status = statusSelect.value;
      page = 1;
      void load();
    });

    searchInput.addEventListener('input', () => {
      name = searchInput.value.trim();
      page = 1;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => void load(), 300);
    });

    void load();
  }
});
