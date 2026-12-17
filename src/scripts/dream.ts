const API = 'https://cdn.wulintang.net/api/meng.php';
const CACHE_PREFIX = 'meng_cache_';
const CACHE_TTL = 24 * 60 * 60 * 1000;

let cleanup: (() => void) | undefined;

function hash(str: string): string {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h) + str.charCodeAt(i);
    h = h & h;
  }
  return 'm' + Math.abs(h).toString(36);
}

function getCache(word: string): any {
  const key = CACHE_PREFIX + hash(word);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (Date.now() - obj.time > CACHE_TTL) {
      localStorage.removeItem(key);
      return null;
    }
    return obj.data;
  } catch {
    return null;
  }
}

function setCache(word: string, data: any): void {
  const key = CACHE_PREFIX + hash(word);
  try {
    localStorage.setItem(key, JSON.stringify({ time: Date.now(), data }));
  } catch { }
}

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ));
}

function mount(): void {
  cleanup?.();
  cleanup = undefined;

  const root = document.getElementById('meng-generated');
  if (!root) return;

  const ac = new AbortController();
  const { signal } = ac;
  const byId = (id: string) => root.querySelector<HTMLElement>(`#${id}`);
  const input = byId('mengInput') as HTMLInputElement | null;
  const btn = byId('mengBtn');
  const resultBox = byId('mengResult');
  if (!input || !btn || !resultBox) return;

  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;

  function fetchDream(word: string): Promise<any> {
    if (!nativeFetch) return Promise.reject(new Error('fetch not available'));
    const url = `${API}?word=${encodeURIComponent(word)}`;
    const options: RequestInit = { signal };
    return nativeFetch(url, options).then((r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then((text) => {
      try {
        return JSON.parse(text);
      } catch {
        throw new Error('返回数据格式异常');
      }
    });
  }

  function renderResult(data: any): void {
    if (data.code === 200 && data.data && data.data.length > 0) {
      let html = '';
      data.data.forEach((item: any) => {
        html += '<div class="meng-item">';
        html += '<h3 class="meng-item-title">' + escapeHtml(item.title || '梦境解析') + '</h3>';
        html += '<div class="meng-item-content text-body">';
        if (item.res) {
          String(item.res).split('|').forEach((line) => {
            line = line.trim();
            if (line) html += '<p>' + escapeHtml(line) + '</p>';
          });
        }
        html += '</div></div>';
      });
      resultBox.innerHTML = html;
    } else {
      resultBox.innerHTML = '<p class="meng-error">' + escapeHtml(data.msg || '未找到相关解梦内容') + '</p>';
    }
  }

  function doSearch(word: string): void {
    if (!word) {
      resultBox.innerHTML = '<p class="meng-error">请输入梦境关键词</p>';
      return;
    }

    const cached = getCache(word);
    if (cached) {
      renderResult(cached);
      return;
    }

    fetchDream(word).then((data) => {
      setCache(word, data);
      renderResult(data);
    }).catch((err) => {
      if (err && err.name === 'AbortError') return;
      resultBox.innerHTML = '<p class="meng-error">查询失败：' + escapeHtml(err?.message || '') + '</p>';
    });
  }

  btn.addEventListener('click', () => doSearch(input.value.trim()), { signal });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doSearch(input.value.trim());
    }
  }, { signal });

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
