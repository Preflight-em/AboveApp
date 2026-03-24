/**
 * Lightweight Supabase-compatible REST client built on native fetch.
 *
 * Does NOT require @supabase/supabase-js to be installed.
 * Reads credentials from Expo public env vars at runtime.
 *
 * TODO: When @supabase/supabase-js is added, replace the fetch logic in
 *       _request() with the Supabase client while keeping the ApiResponse
 *       shape and the api.get/post/put/delete interface identical.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ApiResponse<T = unknown> {
  data: T | null;
  error: ApiError | null;
  status: number;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// ─── Config ───────────────────────────────────────────────────────────────────

function getConfig(): { baseUrl: string; anonKey: string } | null {
  const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (__DEV__) {
    console.log(
      '[ApiClient] getConfig check:',
      '\n  EXPO_PUBLIC_SUPABASE_URL  =', baseUrl   ? `"${baseUrl}"` : '❌ EMPTY / MISSING',
      '\n  EXPO_PUBLIC_SUPABASE_ANON_KEY =', anonKey ? '(set, not shown)' : '❌ EMPTY / MISSING',
    );
  }

  if (!baseUrl || !anonKey) {
    if (__DEV__) {
      console.warn(
        '[ApiClient] ❌ Config missing — ALL API calls will return {data:null, status:0}.\n' +
        '  Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your .env.local file.\n' +
        '  Then STOP the Metro bundler, run `npx expo start --clear`, and re-install the build.',
      );
    }
    return null;
  }

  return { baseUrl: baseUrl.replace(/\/$/, ''), anonKey };
}

// ─── Core request ─────────────────────────────────────────────────────────────

async function _request<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
): Promise<ApiResponse<T>> {
  const config = getConfig();

  if (!config) {
    // Not configured yet — return a safe empty result so the app compiles and
    // renders without crashing. Components guard against null/empty data.
    return { data: null, error: null, status: 0 };
  }

  const url = `${config.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

  const headers: Record<string, string> = {
    'apikey': config.anonKey,
    'Authorization': `Bearer ${config.anonKey}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  if (__DEV__) {
    console.log(`[ApiClient] ▶ ${method} ${url}`);
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();

    if (__DEV__) {
      console.log(
        `[ApiClient] ◀ ${method} ${url}`,
        '\n  status:', response.status,
        '\n  body  :', text.length > 500 ? text.slice(0, 500) + '…' : text,
      );
    }

    const parsed: unknown = text.length > 0 ? JSON.parse(text) : null;

    if (!response.ok) {
      const errorMessage =
        typeof parsed === 'object' && parsed !== null && 'message' in parsed
          ? String((parsed as Record<string, unknown>).message)
          : `HTTP ${response.status}`;

      if (__DEV__) {
        console.warn(`[ApiClient] ❌ ${method} ${url} → ${response.status}: ${errorMessage}`);
      }

      return {
        data: null,
        error: new ApiError(response.status, errorMessage, parsed),
        status: response.status,
      };
    }

    return { data: parsed as T, error: null, status: response.status };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error';
    if (__DEV__) {
      console.error(`[ApiClient] 💥 ${method} ${url} → network error:`, message);
    }
    return {
      data: null,
      error: new ApiError(0, message, err),
      status: 0,
    };
  }
}

// ─── Public client ────────────────────────────────────────────────────────────

const apiClient = {
  get<T = unknown>(path: string): Promise<ApiResponse<T>> {
    return _request<T>('GET', path);
  },

  post<T = unknown>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return _request<T>('POST', path, body);
  },

  put<T = unknown>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return _request<T>('PUT', path, body);
  },

  patch<T = unknown>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return _request<T>('PATCH', path, body);
  },

  delete<T = unknown>(path: string): Promise<ApiResponse<T>> {
    return _request<T>('DELETE', path);
  },
};

export default apiClient;
