const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('lc_access_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && localStorage.getItem('lc_refresh_token') && !path.includes('/auth/')) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: localStorage.getItem('lc_refresh_token') }),
    });
    if (refreshRes.ok) {
      const data = await refreshRes.json();
      localStorage.setItem('lc_access_token', data.access_token);
      localStorage.setItem('lc_refresh_token', data.refresh_token);
      headers['Authorization'] = `Bearer ${data.access_token}`;
      const retry = await fetch(`${API_BASE}${path}`, { ...options, headers });
      if (!retry.ok) {
        const err = await retry.json().catch(() => ({ detail: 'Request failed' }));
        throw new ApiError(err.detail || 'Request failed', retry.status);
      }
      return retry.json();
    } else {
      localStorage.removeItem('lc_access_token');
      localStorage.removeItem('lc_refresh_token');
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }));
    throw new ApiError(typeof err.detail === 'string' ? err.detail : 'Validation or server error', res.status);
  }
  return res.json();
}
