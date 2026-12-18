type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount?: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  meta?: PaginationMeta;
  error?: ApiErrorPayload;
}

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRedirect?: boolean;
}

const PUBLIC_AUTH_PATHS = [
  '/login',
  '/signup',
  '/activate',
  '/forgot-password',
  '/reset-password',
];

async function requestRaw<T>(
  url: string,
  options: ApiRequestOptions = {}
): Promise<{ data: T; meta?: PaginationMeta }> {
  const { body, headers, skipAuthRedirect, ...rest } = options;

  const res = await fetch(url, {
    ...rest,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let parsed: ApiEnvelope<T> | null = null;
  try {
    parsed = (await res.json()) as ApiEnvelope<T>;
  } catch {
    parsed = null;
  }

  if (res.status === 401 && !skipAuthRedirect) {
    if (unauthorizedHandler) {
      unauthorizedHandler();
    } else if (typeof window !== 'undefined') {
      const currentPath = window.location.pathname;
      if (!PUBLIC_AUTH_PATHS.some((p) => currentPath.startsWith(p))) {
        window.location.assign('/login');
      }
    }
  }

  if (!res.ok || !parsed?.success) {
    throw new ApiError(
      parsed?.error?.code ?? 'REQUEST_FAILED',
      parsed?.error?.message ?? `Request failed with status ${res.status}`,
      res.status,
      parsed?.error?.details
    );
  }

  return { data: parsed.data as T, meta: parsed.meta };
}

async function request<T>(url: string, options: ApiRequestOptions = {}): Promise<T> {
  const { data } = await requestRaw<T>(url, options);
  return data;
}

export const apiClient = {
  get: <T>(url: string, options?: ApiRequestOptions) =>
    request<T>(url, { ...options, method: 'GET' }),
  getWithMeta: <T>(url: string, options?: ApiRequestOptions) =>
    requestRaw<T>(url, { ...options, method: 'GET' }),
  post: <T>(url: string, body?: unknown, options?: ApiRequestOptions) =>
    request<T>(url, { ...options, method: 'POST', body }),
  patch: <T>(url: string, body?: unknown, options?: ApiRequestOptions) =>
    request<T>(url, { ...options, method: 'PATCH', body }),
  put: <T>(url: string, body?: unknown, options?: ApiRequestOptions) =>
    request<T>(url, { ...options, method: 'PUT', body }),
  delete: <T>(url: string, options?: ApiRequestOptions) =>
    request<T>(url, { ...options, method: 'DELETE' }),
};
