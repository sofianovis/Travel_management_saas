import { currentLanguage, tr } from "../i18n/browser";
import { endSessionLocally, getAccessToken, isImpersonating, loginUrl, refreshAccessToken, SELECTED_BRANCH_KEY, stopImpersonation } from "../session";

/**
 * fetch() with the session's access token, and the admin's branch filter on
 * reads. Low level: most code uses the typed `api` client (./client.ts).
 *
 * A 401 on a signed request usually means the 15-minute access token
 * expired: it is renewed from the refresh cookie and the request is sent
 * once more. If that fails too, the sign-in is over (revoked, user disabled,
 * agency suspended): go to the sign-in page, which brings the user back
 * here afterwards. A support session that expires returns to the platform
 * admin's own account instead.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const isBrowser = typeof window !== "undefined";
  const selectedBranch = isBrowser ? localStorage.getItem(SELECTED_BRANCH_KEY) : null;

  let url = input.toString();
  if (selectedBranch && (!init?.method || init.method === "GET")) {
    const separator = url.includes("?") ? "&" : "?";
    url = `${url}${separator}branchId=${encodeURIComponent(selectedBranch)}`;
  }

  const send = (token: string | null) => {
    const headers = new Headers(init?.headers);
    // The API answers in the language of the open page.
    if (isBrowser) headers.set("Accept-Language", currentLanguage());
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(url, { ...init, headers });
  };

  const token = getAccessToken();
  const response = await send(token);
  if (response.status !== 401 || !token || !isBrowser) return response;

  if (isImpersonating()) {
    await stopImpersonation();
    // A full page load on purpose: apiFetch runs outside React, and every
    // page must drop the data of the session that just ended.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/system-admin";
    return response;
  }

  // Another request may already have renewed the token meanwhile.
  const current = getAccessToken();
  let renewed: string | null;
  try {
    renewed = current && current !== token ? current : await refreshAccessToken();
  } catch {
    // The API is unreachable right now: report this request as failed,
    // but keep the sign-in for when it is back.
    return response;
  }
  if (renewed) {
    const retried = await send(renewed);
    if (retried.status !== 401) return retried;
  }

  endSessionLocally();
  window.location.href = loginUrl(window.location.pathname + window.location.search);
  return response;
}

/**
 * The API's own explanation of a refused request (its `message`, in the page's language),
 * or `fallback` when the body has none.
 */
export async function apiErrorMessage(res: Response, fallback = tr("common.errors.failed")): Promise<string> {
  const body = await res.json().catch(() => null);
  const message = body?.message;
  if (typeof message === "string" && message) return message;
  if (Array.isArray(message) && typeof message[0] === "string") return message[0];
  return fallback;
}
