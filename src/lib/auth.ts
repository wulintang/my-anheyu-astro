
export interface AuthUser {
  id: string;
  nickname: string;
  avatar: string;
  email: string;
  username?: string;
   
  roles?: (string | number)[];
   
  userGroupID?: string | number;
}

export interface AuthState {
  accessToken: string;
  refreshToken: string;
  expires: string;
  userInfo: AuthUser;
   
  roles?: (string | number)[];
}

const KEY = 'anheyu_auth';






function backendOrigin(): string {
  if (typeof document !== 'undefined') {
    const fromDom = document.body?.dataset.backendOrigin || '';
    if (fromDom) return fromDom.replace(/\/+$/, '');
  }
  return String(
    import.meta.env.PUBLIC_ANHEYU_ORIGIN || import.meta.env.PUBLIC_ANHEYU_API_BASE || ''
  ).replace(/\/api\/?$/, '').replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  const origin = backendOrigin();
  if (origin) return `${origin}/api${p}`;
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

 
export function authHeaders(): Record<string, string> {
  const a = getAuth();
  return a ? { Authorization: `Bearer ${a.accessToken}` } : {};
}






export function publicFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(path), init);
}

 
export function clearExpiredAuth(): void {
  clearAuth();
  window.dispatchEvent(new CustomEvent('anheyu:auth-expired'));
}






export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const send = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(apiUrl(path), { ...init, headers });
  };

  const current = getAuth();
  if (!current) {
    
    return fetch(apiUrl(path), init);
  }

  let response = await send(current.accessToken);
  if (response.status !== 401) return response;

  
  if (current.refreshToken) {
    try {
      const rr = await fetch(apiUrl('/auth/refresh-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      if (rr.ok) {
        const j: any = await rr.json();
        if (j?.code === 200 && j?.data?.accessToken) {
          const next: AuthState = {
            ...current,
            accessToken: j.data.accessToken,
            expires: j.data.expires || current.expires,
          };
          setAuth(next);
          response = await send(next.accessToken);
          if (response.status !== 401) return response;
        }
      }
    } catch {
      
    }
  }

  clearExpiredAuth();
  throw new Error('登录已失效，请重新登录');
}
