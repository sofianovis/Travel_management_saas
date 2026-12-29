/**
 * The browser session (roadmap step 12).
 *
 * - The access token (15 minutes) lives only in this module's memory: page
 *   scripts, extensions reading storage, or an injected script cannot lift
 *   it from localStorage any more.
 * - The refresh token lives in an httpOnly cookie that scripts cannot read
 *   at all. On page load, and whenever the access token expires,
 *   POST /api/auth/refresh exchanges it for a new access token.
 * - A platform admin's support session (impersonation, 1 hour) is kept in
 *   sessionStorage: it must survive a reload of that tab but no other tab,
 *   and it carries no refresh token, so it simply ends after an hour.
 *
 * Every read and write of the session goes through this module.
 * Security note: these checks only shape the UI. The API checks the token,
 * role and branch on every request.
 */
import type { SessionResponse, SessionUser } from "./api/types";

export type { Role, SessionUser } from "./api/types";

/** Branch filter chosen by an agency admin in the navbar (not secret). */
const SELECTED_BRANCH_KEY = "selectedBranchId";
/** Season last chosen on the Umrah page, when it is not the current one (lib/umrah/use-season.ts). */
export const UMRAH_SEASON_KEY = "umrahSeason";
/**
 * Agency data cached by the pages (name, RC/NIF numbers for printed
 * documents). Dropped whenever the account changes, so the next account on
 * a shared computer never prints with the previous agency's details.
 */
const AGENCY_CACHE_KEYS = ["elnouzalaa_settings"];
/** Before step 12 the token sat in localStorage: removed on sight. */
const LEGACY_KEYS = ["token", "user", "original_token", "original_user"];
const SUPPORT_TOKEN_KEY = "support_token";
const SUPPORT_USER_KEY = "support_user";

/** The refresh endpoint refuses requests without it (anti-CSRF, see the backend's session-cookie.ts). */
export const CSRF_HEADERS = { "X-Requested-With": "fetch" };

export type SessionState =
  | { status: "loading" }
  | { status: "signedOut" }
  /** The API could not be reached to restore the session (it may be restarting). The cookie is kept. */
  | { status: "unavailable" }
  | { status: "signedIn"; user: SessionUser; support: boolean };

const LOADING: SessionState = { status: "loading" };
const SIGNED_OUT: SessionState = { status: "signedOut" };
const UNAVAILABLE: SessionState = { status: "unavailable" };

const isBrowser = () => typeof window !== "undefined";

// ---------------------------------------------------------------------------
// State. `own` is the signed-in user's session (from the refresh cookie);
// `support` is a platform admin's support session on top of it.
// ---------------------------------------------------------------------------

interface Held {
  token: string;
  user: SessionUser;
}

let own: Held | null = null;
let support: Held | null = readSupport();
let state: SessionState = LOADING;
const listeners = new Set<() => void>();
/**
 * Read once, when the page loads: another tab may choose another branch
 * meanwhile, and this one must not put its name on numbers it read before.
 */
let selectedBranch = isBrowser() ? (localStorage.getItem(SELECTED_BRANCH_KEY) ?? "") : "";

if (isBrowser()) {
  LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
}

function readSupport(): Held | null {
  if (!isBrowser()) return null;
  const token = sessionStorage.getItem(SUPPORT_TOKEN_KEY);
  const user = sessionStorage.getItem(SUPPORT_USER_KEY);
  if (!token || !user) return null;
  try {
    return { token, user: JSON.parse(user) as SessionUser };
  } catch {
    return null;
  }
}

function setState(next: SessionState) {
  state = next;
  for (const listener of listeners) listener();
}

function publish() {
  if (support) setState({ status: "signedIn", user: support.user, support: true });
  else if (own) setState({ status: "signedIn", user: own.user, support: false });
  else setState(SIGNED_OUT);
}

// ---------------------------------------------------------------------------
// Other tabs. Signing in or out in one tab changes the shared cookie, so the
// other tabs reload and pick up the new state (or go to the sign-in page).
// A tab in a support session keeps working on its own token.
// ---------------------------------------------------------------------------

const channel = isBrowser() && "BroadcastChannel" in window ? new BroadcastChannel("elnouzalaa-session") : null;
channel?.addEventListener("message", () => {
  if (!support) window.location.reload();
});
const tellOtherTabs = () => channel?.postMessage("changed");

// ---------------------------------------------------------------------------
// Reading the session (React: useSyncExternalStore).
// ---------------------------------------------------------------------------

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getSessionSnapshot = (): SessionState => state;
/** Server render and first hydration: not known yet. */
export const getServerSessionSnapshot = (): SessionState => LOADING;

/** The token to send with API calls. */
export const getAccessToken = (): string | null => support?.token ?? own?.token ?? null;

export const isImpersonating = (): boolean => support !== null;

// ---------------------------------------------------------------------------
// Refresh. One request at a time: concurrent callers share it, because two
// parallel refreshes would spend the same cookie twice.
// ---------------------------------------------------------------------------

let refreshing: Promise<string | null> | null = null;

/**
 * Exchanges the refresh cookie for a new access token. Resolves to the token,
 * or null when the API says there is no valid sign-in (401/403: the state
 * becomes signed out). Anything else (network error, 5xx while the API
 * restarts) rejects, so an outage never signs anyone out.
 */
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const res = await fetch("/api/auth/refresh", { method: "POST", headers: CSRF_HEADERS, credentials: "same-origin" });
      if (res.status === 401 || res.status === 403) {
        own = null;
        publish();
        return null;
      }
      if (!res.ok) throw new Error(`refresh failed: ${res.status}`);
      const body = (await res.json()) as SessionResponse;
      own = { token: body.access_token, user: body.user };
      publish();
      return own.token;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Called by the app shell on page load, and by its retry button after an outage. */
export async function restoreSession(): Promise<void> {
  if (state.status === "unavailable") setState(LOADING);
  else if (state.status !== "loading") return;
  if (support) {
    publish(); // the support session works on its own token
    return;
  }
  try {
    await refreshAccessToken();
  } catch {
    // The API is unreachable: the app shell offers a retry; the sign-in is kept.
    setState(UNAVAILABLE);
  }
}

// ---------------------------------------------------------------------------
// Changing the session.
// ---------------------------------------------------------------------------

/** The branch an admin limited every page of this tab to; "" for all of them. */
export const getSelectedBranch = () => selectedBranch;

/** Shows one branch, or all of them (""), with a full reload: every page and cached list starts over. */
export function selectBranch(branchId: string) {
  if (branchId) localStorage.setItem(SELECTED_BRANCH_KEY, branchId);
  else localStorage.removeItem(SELECTED_BRANCH_KEY);
  window.location.reload();
}

/** The chosen branch was deleted: back to all of them, unless another tab has chosen one since. */
export function forgetDeletedBranch() {
  if (localStorage.getItem(SELECTED_BRANCH_KEY) === selectedBranch) localStorage.removeItem(SELECTED_BRANCH_KEY);
  window.location.reload();
}

function clearAgencyCaches() {
  selectedBranch = "";
  localStorage.removeItem(SELECTED_BRANCH_KEY);
  localStorage.removeItem(UMRAH_SEASON_KEY);
  AGENCY_CACHE_KEYS.forEach((key) => localStorage.removeItem(key));
}

function dropSupport() {
  support = null;
  if (isBrowser()) {
    sessionStorage.removeItem(SUPPORT_TOKEN_KEY);
    sessionStorage.removeItem(SUPPORT_USER_KEY);
  }
}

/** After /auth/login or /auth/register (the API has set the refresh cookie). */
export function startSession(session: SessionResponse) {
  clearAgencyCaches();
  dropSupport();
  own = { token: session.access_token, user: session.user };
  publish();
  tellOtherTabs();
}

/** Replaces the user with a fresher copy (from GET /auth/me). */
export function updateSessionUser(user: SessionUser) {
  const held = support ?? own;
  if (!held || JSON.stringify(held.user) === JSON.stringify(user)) return;
  held.user = user;
  if (support) sessionStorage.setItem(SUPPORT_USER_KEY, JSON.stringify(user));
  publish();
}

/** Forgets the session in this tab without calling the API (it already ended). */
export function endSessionLocally() {
  own = null;
  dropSupport();
  clearAgencyCaches();
  publish();
}

/** Signs out: the API revokes the refresh token and deletes the cookie. */
export async function signOut() {
  try {
    await fetch("/api/auth/logout", { method: "POST", headers: CSRF_HEADERS, credentials: "same-origin" });
  } catch {
    // Offline: the local session still ends; the cookie expires on its own.
  }
  endSessionLocally();
  tellOtherTabs();
}

/** A platform admin starts acting as an agency, in this tab only. */
export function startImpersonation(session: SessionResponse) {
  clearAgencyCaches();
  support = { token: session.access_token, user: session.user };
  sessionStorage.setItem(SUPPORT_TOKEN_KEY, support.token);
  sessionStorage.setItem(SUPPORT_USER_KEY, JSON.stringify(support.user));
  publish();
}

/** Ends a support session; the platform admin's own session (cookie) takes over again. */
export async function stopImpersonation() {
  dropSupport();
  clearAgencyCaches();
  if (own) {
    publish();
    return;
  }
  setState(LOADING);
  try {
    await refreshAccessToken();
  } catch {
    setState(UNAVAILABLE);
  }
}

// ---------------------------------------------------------------------------
// Redirects.
// ---------------------------------------------------------------------------

/**
 * Where to go after signing in. Only same-site paths are accepted, so a
 * crafted link like /login?next=https://evil.example cannot send people
 * elsewhere (open redirect).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  // The pages for signed-out people: back to them after signing in makes no sense.
  if (["/login", "/register", "/forgot-password", "/reset-password"].some((page) => next.startsWith(page))) return "/";
  return next;
}

/** The sign-in URL that brings the user back to `path` afterwards. */
export function loginUrl(path: string): string {
  return path && path !== "/" ? `/login?next=${encodeURIComponent(path)}` : "/login";
}
