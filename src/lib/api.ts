/**
 * Typed fetch wrapper for the ERP API.
 *
 * - Same-origin requests (Next.js rewrites /api/* to the Spring Boot API), so the HttpOnly session
 *   cookie is sent automatically and never touched by JavaScript.
 * - CSRF double-submit: reads the non-HttpOnly XSRF-TOKEN cookie and echoes it in X-XSRF-TOKEN.
 * - Active company is sent as X-Company-Id; the backend verifies membership on every request.
 */

export type FieldError = { field: string; code: string; message: string };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors: FieldError[];
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: string, message: string, errors: FieldError[] = [], details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.details = details;
  }
}

let activeCompanyId: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setActiveCompany(id: string | null) {
  activeCompanyId = id;
}

export function getActiveCompany() {
  return activeCompanyId;
}

export function onUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(name + "="));
  return match ? decodeURIComponent(match.substring(name.length + 1)) : null;
}

let csrfPromise: Promise<void> | null = null;

async function ensureCsrfToken(): Promise<string | null> {
  let token = readCookie("XSRF-TOKEN");
  if (!token) {
    csrfPromise ??= fetch("/api/v1/auth/csrf", { credentials: "same-origin" }).then(() => undefined);
    await csrfPromise;
    csrfPromise = null;
    token = readCookie("XSRF-TOKEN");
  }
  return token;
}

type RequestOptions = {
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  /** Do not attach X-Company-Id even if a company is active. */
  noCompany?: boolean;
  signal?: AbortSignal;
};

function buildUrl(path: string, query?: RequestOptions["query"]) {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  // the browser sets the multipart boundary itself
  const payload = opts.body === undefined || opts.body instanceof FormData ? opts.body : JSON.stringify(opts.body);
  if (typeof payload === "string") headers["Content-Type"] = "application/json";
  if (!opts.noCompany && activeCompanyId) headers["X-Company-Id"] = activeCompanyId;
  if (method !== "GET") {
    const token = await ensureCsrfToken();
    if (token) headers["X-XSRF-TOKEN"] = token;
  }

  let res = await fetch(buildUrl(path, opts.query), {
    method,
    headers,
    credentials: "same-origin",
    body: payload,
    signal: opts.signal,
  });

  // CSRF token rotated (e.g. after login): refresh once and retry.
  if (res.status === 403 && method !== "GET") {
    const peek = await res.clone().json().catch(() => null);
    if (peek?.code === "CSRF_OR_ACCESS_DENIED") {
      document.cookie = "XSRF-TOKEN=; Max-Age=0; path=/";
      const token = await ensureCsrfToken();
      if (token) headers["X-XSRF-TOKEN"] = token;
      res = await fetch(buildUrl(path, opts.query), {
        method,
        headers,
        credentials: "same-origin",
        body: payload,
        signal: opts.signal,
      });
    }
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? safeJson(text) : undefined;
  if (!res.ok) {
    const problem = (data ?? {}) as {
      code?: string;
      detail?: string;
      errors?: FieldError[];
      details?: Record<string, unknown>;
    };
    const err = new ApiError(res.status, problem.code ?? `HTTP_${res.status}`, problem.detail ?? res.statusText,
      problem.errors ?? [], problem.details);
    if (res.status === 401 && unauthorizedHandler && !path.startsWith("/api/v1/auth/")) unauthorizedHandler();
    throw err;
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("POST", path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PUT", path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PATCH", path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, opts),
  /** Downloads a file (e.g. CSV export) with the session and company headers. */
  async download(path: string, query: RequestOptions["query"], filename: string) {
    const headers: Record<string, string> = {};
    if (activeCompanyId) headers["X-Company-Id"] = activeCompanyId;
    const res = await fetch(buildUrl(path, query), { headers, credentials: "same-origin" });
    if (!res.ok) {
      const problem = safeJson(await res.text()) as { code?: string; detail?: string } | undefined;
      throw new ApiError(res.status, problem?.code ?? `HTTP_${res.status}`, problem?.detail ?? res.statusText);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
};
