/**
 * The browser session: the API token and the signed-in user, kept in
 * localStorage (moving to httpOnly cookies is planned with refresh tokens,
 * roadmap step 12).
 *
 * Every read and write of these keys goes through this module, so the
 * storage can change in one place. The keys are unchanged from before, so
 * people already signed in stay signed in.
 *
 * Security note: these checks only shape the UI. The API checks the token,
 * role and branch on every request.
 */

const TOKEN_KEY = "token";
const USER_KEY = "user";
/** The platform admin's own session, kept while they act as an agency (impersonation). */
const ORIGINAL_TOKEN_KEY = "original_token";
const ORIGINAL_USER_KEY = "original_user";
/** Branch filter chosen by an agency admin in the navbar. */
export const SELECTED_BRANCH_KEY = "selectedBranchId";
/**
 * Agency data cached by the pages (name, RC/NIF numbers for printed
 * documents). Dropped whenever the account changes, so the next account on
 * a shared computer never prints with the previous agency's details. The
 * dashboard reloads it from the API.
 */
const AGENCY_CACHE_KEYS = ["elnouzalaa_settings"];

export type Role = "superadmin" | "admin" | "branch_manager" | "employee";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isSystemAdmin: boolean;
  agencyId: string;
  branchId: string | null;
  /** True while a platform admin is acting as this agency (from GET /auth/me). */
  impersonated?: boolean;
}

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: "مدير المنصة",
  admin: "مدير الوكالة",
  branch_manager: "مدير فرع",
  employee: "موظف",
};

const isBrowser = () => typeof window !== "undefined";

// ---------------------------------------------------------------------------
// Change notifications, so React components can read the session with
// useSyncExternalStore and update when it changes (in this tab, or in
// another tab through the "storage" event).
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Raw stored user (a string, so React can compare snapshots cheaply). */
export const getUserSnapshot = (): string | null => (getToken() ? localStorage.getItem(USER_KEY) : null);

/** Parses a snapshot from getUserSnapshot. */
export function parseUser(raw: string | null): SessionUser | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  return isBrowser() ? localStorage.getItem(TOKEN_KEY) : null;
}

/** The stored user, or null when missing or unreadable. */
export function getStoredUser(): SessionUser | null {
  return isBrowser() ? parseUser(localStorage.getItem(USER_KEY)) : null;
}

/** Stores what /auth/login, /auth/register or impersonation returned. */
export function saveSession(token: string, user: SessionUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  notify();
}

/** Replaces the stored user with a fresher copy (from GET /auth/me). */
export function updateStoredUser(user: SessionUser) {
  const next = JSON.stringify(user);
  if (localStorage.getItem(USER_KEY) === next) return;
  localStorage.setItem(USER_KEY, next);
  notify();
}

/** Signs out of this browser, including any support session in progress. */
export function clearSession() {
  for (const key of [TOKEN_KEY, USER_KEY, ORIGINAL_TOKEN_KEY, ORIGINAL_USER_KEY, SELECTED_BRANCH_KEY, ...AGENCY_CACHE_KEYS]) {
    localStorage.removeItem(key);
  }
  notify();
}

/** Platform admin starts acting as an agency: keep their own session aside. */
export function startImpersonation(token: string, user: SessionUser) {
  localStorage.setItem(ORIGINAL_TOKEN_KEY, localStorage.getItem(TOKEN_KEY) ?? "");
  localStorage.setItem(ORIGINAL_USER_KEY, localStorage.getItem(USER_KEY) ?? "");
  localStorage.removeItem(SELECTED_BRANCH_KEY);
  AGENCY_CACHE_KEYS.forEach((key) => localStorage.removeItem(key));
  saveSession(token, user);
}

export function isImpersonating(): boolean {
  return isBrowser() && !!localStorage.getItem(ORIGINAL_TOKEN_KEY);
}

/** Ends a support session and restores the platform admin's own one. */
export function stopImpersonation() {
  const token = localStorage.getItem(ORIGINAL_TOKEN_KEY);
  const user = localStorage.getItem(ORIGINAL_USER_KEY);
  localStorage.removeItem(ORIGINAL_TOKEN_KEY);
  localStorage.removeItem(ORIGINAL_USER_KEY);
  localStorage.removeItem(SELECTED_BRANCH_KEY);
  AGENCY_CACHE_KEYS.forEach((key) => localStorage.removeItem(key));
  if (token && user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, user);
    notify();
  } else {
    clearSession();
  }
}

/**
 * Where to go after signing in. Only same-site paths are accepted, so a
 * crafted link like /login?next=https://evil.example cannot send people
 * elsewhere (open redirect).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/login") || next.startsWith("/register")) return "/";
  return next;
}

/** The sign-in URL that brings the user back to `path` afterwards. */
export function loginUrl(path: string): string {
  return path && path !== "/" ? `/login?next=${encodeURIComponent(path)}` : "/login";
}
