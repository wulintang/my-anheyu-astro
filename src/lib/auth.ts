// 浏览器端认证工具：token 存 localStorage，同源 /api 反代带 Authorization。
export interface AuthUser {
  id: string;
  nickname: string;
  avatar: string;
  email: string;
  username?: string;
  /** 后端角色列表；含 1 表示管理员（对齐线上 useAuthStore.isAdmin） */
  roles?: (string | number)[];
  /** 后端用户组 ID；1 表示管理员（线上 isAdmin = userGroupID===1 || roles.includes('1')） */
  userGroupID?: string | number;
}

export interface AuthState {
  accessToken: string;
  refreshToken: string;
  expires: string;
  userInfo: AuthUser;
  /** 后端登录响应顶层 roles = [String(userGroupID)]，线上 isAdmin 依赖它 */
  roles?: (string | number)[];
}

const KEY = 'anheyu_auth';

/**
 * 交互 API 一律走本站同源 /api/*，由服务端反代到 anheyu 后端（见 pages/api/[...path].ts）。
 * 浏览器只打本站域名，不直连后端源站，避免跨域 CORS（后端预检不放开 Authorization）。
 * 所有带 token 的读写请求都经此函数，反代会透传 Authorization 等请求头。
 */
export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `/api${p}`;
}

export function getAuth(): AuthState | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AuthState;
    if (!s.accessToken) return null;
    return s;
  } catch {
    return null;
  }
}

export function setAuth(s: AuthState): void {
  localStorage.setItem(KEY, JSON.stringify(s));
  window.dispatchEvent(new CustomEvent('anheyu:auth'));
}

export function clearAuth(): void {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent('anheyu:auth'));
}

/** 返回带 Authorization 的 headers；未登录返回空对象 */
export function authHeaders(): Record<string, string> {
  const a = getAuth();
  return a ? { Authorization: `Bearer ${a.accessToken}` } : {};
}

/**
 * 公开读接口：一律不带 Authorization。
 * 后端对公开接口也会校验 Bearer token，localStorage 里只要留着失效 token，
 * 带上它就会让本该公开的读取返回 401。读评论/站点配置/资料这类请求统一走这里。
 */
export function publicFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(path), init);
}

/** token 失效（401）时统一清除，避免用户带着死 token 反复失败。 */
export function clearExpiredAuth(): void {
  clearAuth();
  window.dispatchEvent(new CustomEvent('anheyu:auth-expired'));
}

/**
 * 需要登录的写接口：带 Authorization；收到 401 自动清除失效 token 并抛出可读错误。
 * 调用方据此提示用户重新登录，而不是静默失败。
 */
export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const a = getAuth();
  if (a) headers.set('Authorization', `Bearer ${a.accessToken}`);
  const response = await fetch(apiUrl(path), { ...init, headers });
  if (response.status === 401) {
    clearExpiredAuth();
    throw new Error('登录已失效，请重新登录');
  }
  return response;
}
