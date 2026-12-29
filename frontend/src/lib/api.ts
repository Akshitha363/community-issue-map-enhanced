import { API_BASE_URL } from './constants';
import { PaginationMeta } from '@/types';

const TOKEN_STORAGE_KEY = 'cim_access_token';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: { field: string; message: string }[];

  constructor(
    status: number,
    message: string,
    code = 'ERROR',
    details?: { field: string; message: string }[]
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  isFormData?: boolean;
  query?: Record<string, string | number | boolean | undefined | null>;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<{ data: T; message?: string; meta?: { pagination?: PaginationMeta } }> {
  const url = new URL(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = {};
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let body: BodyInit | undefined;
  if (options.isFormData && options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const response = await fetch(url.toString(), {
    method: options.method || 'GET',
    headers,
    body,
    credentials: 'include',
    cache: 'no-store'
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || payload?.success === false) {
    throw new ApiClientError(
      response.status,
      payload?.error?.message || `Request failed with status ${response.status}`,
      payload?.error?.code || 'ERROR',
      payload?.error?.details
    );
  }

  return payload;
}

/**
 * Fetches an authorized image resource (like a private report photo) with Bearer token
 * and returns a temporary object URL so <img> tags can render it securely.
 */
export async function fetchAuthorizedBlobUrl(relativePath: string): Promise<string> {
  const base = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  const fullUrl = relativePath.startsWith('http') ? relativePath : `${base}${relativePath}`;
  const token = getStoredToken();
  const res = await fetch(fullUrl, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!res.ok) {
    throw new Error('Failed to load protected image');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
