const API_BASE = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000/api').replace(/\/+$/, '');
const ACCESS_KEY = 'beautyos_access';
const REFRESH_KEY = 'beautyos_refresh';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getAccessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_KEY);
  } catch {
    return null;
  }
}

export function setTokens(access: string, refresh?: string) {
  try {
    localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  } catch {
    // storage may be disabled
  }
}

export function clearTokens() {
  try {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  } catch {
    // ignore
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    let refresh: string | null = null;
    try {
      refresh = localStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
    if (!refresh) return null;
    try {
      const res = await fetch(`${API_BASE}/auth/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) {
        clearTokens();
        return null;
      }
      const data = await res.json();
      setTokens(data.access, data.refresh);
      return data.access as string;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

function parseErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const rec = body as Record<string, unknown>;
  if (typeof rec.detail === 'string') return rec.detail;
  const firstKey = Object.keys(rec)[0];
  if (firstKey) {
    const val = rec[firstKey];
    if (typeof val === 'string') return `${firstKey}: ${val}`;
    if (Array.isArray(val) && typeof val[0] === 'string') return `${firstKey}: ${val[0]}`;
  }
  return fallback;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { auth?: boolean; retry?: boolean } = {}
): Promise<T> {
  const { auth = true, retry = true, headers: extraHeaders, ...rest } = options;
  const headers = new Headers(extraHeaders);
  if (!(rest.body instanceof FormData) && rest.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    ...rest,
    headers,
  });

  if (res.status === 401 && auth && retry) {
    const nextToken = await tryRefresh();
    if (nextToken) {
      return apiFetch<T>(path, { ...options, retry: false });
    }
    window.dispatchEvent(new Event('beautyos:session-expired'));
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    throw new ApiError(parseErrorMessage(json, `Request failed (${res.status})`), res.status);
  }
  return json as T;
}

export const api = {
  get: <T>(path: string, opts?: { auth?: boolean }) => apiFetch<T>(path, { method: 'GET', ...opts }),
  post: <T>(path: string, body?: unknown, opts?: { auth?: boolean }) =>
    apiFetch<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined, ...opts }),
  patch: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),
  upload: <T>(path: string, formData: FormData) =>
    apiFetch<T>(path, { method: 'POST', body: formData }),
  del: <T = void>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};
