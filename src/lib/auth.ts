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
 * 交互 API 一律走完整后端 URL（不是本站 /api 反代）。
 * 后端源站由服务端注入到 <html data-backend-origin>，来自部署环境变量；
 * 前端不硬编码域名，也不写假兜底。缺失时给出明确错误，避免悄悄打错域名。
 */
export function apiUrl(path: string): string {
  const origin = (document.documentElement.getAttribute('data-backend-origin') || '').replace(/\/$/, '');
  if (!origin) throw new Error('后端地址未配置：请在部署环境设置 PUBLIC_ANHEYU_ORIGIN');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${origin}/api${p}`;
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
