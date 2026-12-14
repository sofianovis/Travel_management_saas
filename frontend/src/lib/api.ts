import { clearSession, getToken, isImpersonating, loginUrl, SELECTED_BRANCH_KEY, stopImpersonation } from "./session";

/**
 * fetch() with the session token, and the admin's branch filter on reads.
 * A 401 means the session is over (expired, user disabled, agency
 * suspended): sign out and go to the sign-in page, which brings the user
 * back here afterwards. A support session that expires returns to the
 * platform admin's own account instead.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const isBrowser = typeof window !== "undefined";
  const token = getToken();
  const selectedBranch = isBrowser ? localStorage.getItem(SELECTED_BRANCH_KEY) : null;

  const headers = new Headers(init?.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let finalUrl = input.toString();
  if (selectedBranch && (!init?.method || init?.method === "GET")) {
    const separator = finalUrl.includes("?") ? "&" : "?";
    finalUrl = `${finalUrl}${separator}branchId=${encodeURIComponent(selectedBranch)}`;
  }

  const response = await fetch(finalUrl, {
    ...init,
    headers,
  });

  if (response.status === 401 && token && isBrowser) {
    if (isImpersonating()) {
      stopImpersonation();
      // A full page load on purpose: apiFetch runs outside React, and every
      // page must drop the data of the session that just ended.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/system-admin";
    } else {
      clearSession();
      window.location.href = loginUrl(window.location.pathname + window.location.search);
    }
  }

  return response;
}

/**
 * The API's own explanation of a refused request (its `message`, in Arabic),
 * or `fallback` when the body has none. Use it after `!res.ok` so a 404/409
 * is shown to the user instead of looking like a silent success.
 */
export async function apiErrorMessage(res: Response, fallback = "تعذر تنفيذ العملية"): Promise<string> {
  const body = await res.json().catch(() => null);
  const message = body?.message;
  if (typeof message === "string" && message) return message;
  if (Array.isArray(message) && typeof message[0] === "string") return message[0];
  return fallback;
}
