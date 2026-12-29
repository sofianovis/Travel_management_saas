import { API_URL } from "../config";
import { tr } from "../i18n/browser";
import { apiFetch } from "./fetch";

/**
 * Typed API client. Every call resolves to the parsed JSON body, or throws
 * an ApiError carrying the API's message, in the page's language. Callers never see a raw
 * error body where they expected data (an error object used to reach
 * `.map()` and crash the page).
 */

/**
 * A refused or failed API call. `status` is 0 when the server could not be
 * reached. `unsure`: something was being changed, and nobody knows whether it was.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: unknown,
    readonly unsure = false,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const failed = () => tr("common.errors.failed");
const unreachable = () => tr("common.errors.unreachable");

/** The API's message from an error body (`message` is a string, or a list for validation errors). */
function messageOf(body: unknown, fallback: string): string {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === "string" && message) return message;
  if (Array.isArray(message) && typeof message[0] === "string") return message[0];
  return fallback;
}

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  /** Query string parameters; null and undefined are left out. */
  query?: Query;
  /** Message when the API gives none. */
  fallback?: string;
  signal?: AbortSignal;
  /** The same key again is the same save: recorded once (lib/saving/save.ts). */
  key?: string;
  /** Milliseconds; then it counts as unanswered. */
  timeout?: number;
}

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${path}${path.includes("?") ? "&" : "?"}${qs}` : path;
}

async function request<T>(method: string, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = options.key ? { "Idempotency-Key": options.key } : {};
  const signal = options.signal ?? (options.timeout ? AbortSignal.timeout(options.timeout) : undefined);
  const init: RequestInit = { method, signal, headers, cache: "no-store" };
  if (body instanceof FormData) {
    init.body = body; // the browser sets multipart/form-data with its boundary
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    headers["Content-Type"] = "application/json";
  }

  const changes = method !== "GET";
  let res: Response;
  let text: string;
  try {
    res = await apiFetch(`${API_URL}${withQuery(path, options.query)}`, init);
    // The connection can also drop while the answer is coming in.
    text = await res.text();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, unreachable(), undefined, changes);
  }

  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!res.ok) {
    // A 5xx without the API's JSON message comes from the /api proxy: the
    // backend is down or unreachable.
    const fallback = res.status >= 500 && typeof parsed !== "object" ? unreachable() : (options.fallback ?? failed());
    // An API that failed may have failed after recording.
    throw new ApiError(res.status, messageOf(parsed, fallback), parsed, changes && res.status >= 500);
  }
  return parsed as T;
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) => request<T>("GET", path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>("POST", path, body ?? {}, options),
  patch: <T>(path: string, body: unknown, options?: RequestOptions) => request<T>("PATCH", path, body, options),
  del: <T = void>(path: string, options?: RequestOptions) => request<T>("DELETE", path, undefined, options),
};

/** A message to show for any thrown value. */
export function errorMessage(error: unknown, fallback = failed()): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
