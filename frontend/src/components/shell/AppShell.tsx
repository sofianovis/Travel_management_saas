"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { getUserSnapshot, loginUrl, parseUser, subscribeSession, updateStoredUser, type SessionUser } from "@/lib/session";
import { SessionContext } from "./SessionContext";
import { Sidebar } from "./Sidebar";
import { Navbar } from "./Navbar";

/** Pages only platform admins may open. */
const PLATFORM_PATHS = ["/system-admin"];

const isPlatformPath = (path: string) => PLATFORM_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

const noSubscription = () => () => {};

/**
 * The signed-in frame shared by every page in the (dashboard) route group:
 * sidebar (fixed on desktop, a drawer on phones), navbar, and the auth guard.
 *
 * The guard:
 * 1. With no stored session, sends the visitor to /login?next=<this page>.
 * 2. Otherwise shows the page from the stored user, then refreshes the user
 *    from GET /auth/me, so a role or branch change made since sign-in applies
 *    to the menu. An expired or revoked token answers 401, and apiFetch then
 *    signs out.
 * 3. Keeps non-platform admins out of /system-admin.
 *
 * It only shapes the UI. The API enforces every rule on every request.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  // false while hydrating (the server has no session), true in the browser.
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  // The stored user, kept in sync with sign-out and /auth/me refreshes.
  const rawUser = useSyncExternalStore(subscribeSession, getUserSnapshot, () => null);
  const user = useMemo(() => parseUser(rawUser), [rawUser]);
  const signedIn = !!user;
  const forbidden = !!user && isPlatformPath(pathname) && !user.isSystemAdmin;

  // 1 and 3: redirect once the browser state is known.
  useEffect(() => {
    if (!hydrated) return;
    if (!signedIn) router.replace(loginUrl(window.location.pathname + window.location.search));
    else if (forbidden) router.replace("/");
  }, [hydrated, signedIn, forbidden, router]);

  // 2: refresh the user once per visit (not on every page change).
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    apiFetch(`${API_URL}/auth/me`)
      .then((res) => (res.ok ? res.json() : null))
      .then((fresh: SessionUser | null) => {
        if (!cancelled && fresh) updateStoredUser(fresh);
      })
      .catch(() => {
        // Network error: keep the stored user; pages show their own errors.
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  // The drawer belongs to the page it was opened on, so navigating closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;
  const closeDrawer = () => setDrawerPath(null);

  // While open: Escape closes it and the page behind does not scroll.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerPath(null);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [drawerOpen]);

  if (!user || forbidden) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50" role="status" aria-live="polite">
        <Loader2 className="animate-spin text-primary" size={32} aria-hidden />
        <span className="sr-only">جاري التحقق من الجلسة...</span>
      </div>
    );
  }

  return (
    <SessionContext.Provider value={user}>
      <div className="flex min-h-screen bg-gray-50 text-gray-900 print:block print:bg-white">
        {/* Desktop: always visible, on the right (RTL). */}
        <Sidebar user={user} className="hidden md:flex sticky top-0 h-screen print:hidden" />

        {/* Phones and tablets: a drawer over the page. */}
        {drawerOpen && (
          <div className="fixed inset-0 z-[60] md:hidden print:hidden">
            <button type="button" aria-label="إغلاق القائمة" className="absolute inset-0 bg-black/50" onClick={closeDrawer} />
            <Sidebar
              id="app-drawer"
              user={user}
              onClose={closeDrawer}
              className="absolute inset-y-0 right-0 flex h-full max-w-[85vw]"
            />
          </div>
        )}

        <main className="flex-1 min-w-0 p-4 md:p-8 print:p-0">
          <Navbar user={user} drawerOpen={drawerOpen} onMenuClick={() => setDrawerPath(pathname)} />
          {children}
        </main>
      </div>
    </SessionContext.Provider>
  );
}
