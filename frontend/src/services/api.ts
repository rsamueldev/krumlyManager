export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

const TOKEN_KEY = 'krumly_token';
const REFRESH_TOKEN_KEY = 'krumly_refresh_token';
const USER_KEY = 'krumly_user';

let refreshPromise: Promise<string | null> | null = null;

export function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY);
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function handleUnauthorized(res: Response) {
  if (res.status === 401) {
    clearAuthSession();
    window.dispatchEvent(new Event('krumly:auth-expired'));
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
}

async function performTokenRefresh(): Promise<string | null> {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) return null;

    const data = await res.json();
    const newAccessToken = data.accessToken || data.token;
    const newRefreshToken = data.refreshToken;
    const usuario = data.usuario || data.user;

    if (!newAccessToken) return null;

    localStorage.setItem(TOKEN_KEY, newAccessToken);
    if (newRefreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, newRefreshToken);
    }
    if (usuario) {
      localStorage.setItem(USER_KEY, JSON.stringify(usuario));
    }

    window.dispatchEvent(
      new CustomEvent('krumly:token-refreshed', {
        detail: { accessToken: newAccessToken, usuario },
      }),
    );

    return newAccessToken;
  } catch {
    return null;
  }
}

async function getRefreshedAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = performTokenRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const mergedHeaders = {
    ...getAuthHeaders(),
    ...(init.headers as Record<string, string> | undefined),
  };

  let res = await fetch(input, { ...init, headers: mergedHeaders });

  if (res.status === 401) {
    const newToken = await getRefreshedAccessToken();
    if (newToken) {
      res = await fetch(input, {
        ...init,
        headers: {
          ...mergedHeaders,
          Authorization: `Bearer ${newToken}`,
        },
      });
    }

    if (res.status === 401) {
      handleUnauthorized(res);
    }
  }

  return res;
}
