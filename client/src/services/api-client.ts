/**
 * Typed HTTP client for the OFW Shield & Connect API.
 *
 * - Injects the access token from the auth store on every request.
 * - On a 401 with `refreshable: true`, transparently calls `/api/auth/refresh`
 *   with the stored refresh token and replays the original request once.
 * - Surfaces server error envelopes ({ success:false, error:{ code, message } })
 *   as typed `ApiError` instances the UI can branch on.
 */

import { useAuthStore } from '@/store/auth';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Array<{ field: string; message: string }>;
  refreshable?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Array<{ field: string; message: string }>;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message || `Request failed (${status})`);
    this.status = status;
    this.code = body.code;
    this.details = body.details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  // Set to true to skip the auth header (e.g. login/register/refresh themselves)
  skipAuth?: boolean;
  signal?: AbortSignal;
}

let refreshInFlight: Promise<boolean> | null = null;

async function attemptRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  const store = useAuthStore.getState();
  if (!store.refreshToken) return false;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: store.refreshToken }),
      });
      if (!res.ok) {
        store.clearTokens();
        return false;
      }
      const json = (await res.json()) as {
        success: boolean;
        data?: { tokens?: { accessToken: string; refreshToken: string } };
      };
      const tokens = json.data?.tokens;
      if (!json.success || !tokens) {
        store.clearTokens();
        return false;
      }
      store.setTokens(tokens.accessToken, tokens.refreshToken);
      return true;
    } catch {
      store.clearTokens();
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(
    path.startsWith('http') ? path : `${API_BASE_URL}${path.startsWith('/') ? path : '/' + path}`,
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
  );
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  // Preserve API_BASE_URL when it's a relative path
  if (!path.startsWith('http') && !API_BASE_URL.startsWith('http')) {
    return url.pathname + url.search;
  }
  return url.toString();
}

async function rawRequest<T>(
  path: string,
  options: RequestOptions = {},
  attemptedRefresh = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!options.skipAuth) {
    const token = useAuthStore.getState().accessToken;
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(buildUrl(path, options.query), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  let json: { success?: boolean; data?: T; error?: ApiErrorBody } | undefined;
  // 204 No Content has no body
  if (res.status !== 204) {
    try {
      json = (await res.json()) as typeof json;
    } catch {
      // Non-JSON body — surface as generic error
      if (!res.ok) {
        throw new ApiError(res.status, {
          code: 'NETWORK_ERROR',
          message: `Request failed (${res.status})`,
        });
      }
    }
  }

  if (!res.ok) {
    const error = json?.error ?? {
      code: 'UNKNOWN_ERROR',
      message: `Request failed (${res.status})`,
    };

    // Transparent token refresh on first 401 with refresh hint.
    if (
      res.status === 401 &&
      !attemptedRefresh &&
      !options.skipAuth &&
      error.refreshable !== false
    ) {
      const refreshed = await attemptRefresh();
      if (refreshed) return rawRequest<T>(path, options, true);
    }

    throw new ApiError(res.status, error);
  }

  return (json?.data ?? (undefined as unknown)) as T;
}

export const apiClient = {
  get: <T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) =>
    rawRequest<T>(path, { method: 'GET', query, signal }),
  post: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    rawRequest<T>(path, { method: 'POST', body, signal }),
  put: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    rawRequest<T>(path, { method: 'PUT', body, signal }),
  delete: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    rawRequest<T>(path, { method: 'DELETE', body, signal }),
};

export default apiClient;
