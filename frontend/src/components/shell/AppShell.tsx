"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, RefreshCw, WifiOff } from "lucide-react";
import { api, type SessionUser } from "@/lib/api";
import {
  getServerSessionSnapshot,
  getSessionSnapshot,
  loginUrl,
  restoreSession,
  subscribeSession,
  updateSessionUser,
} from "@/lib/session";
import { SessionContext } from "./SessionContext";
import { Sidebar } from "./Sidebar";
import { Navbar } from "./Navbar";

/** Pages only platform admins may open. */
const PLATFORM_PATHS = ["/system-admin"];

const isPlatformPath = (path: string) => PLATFORM_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * The signed-in frame shared by every page in the (dashboard) route group:
 * sidebar (fixed on desktop, a drawer on phones), navbar, and the auth guard.
 *
 * The guard:
 * 1. On page load, restores the session from the httpOnly refresh cookie
 *    (lib/session.ts). Without a valid sign-in, sends the visitor to
 *    /login?next=<this page>.
 * 2. Refreshes the user from GET /auth/me once per visit, so a role or
 *    branch change made since then applies to the menu (the refresh already
 *    returns a fresh user; this covers support sessions and long visits).
 * 3. Keeps non-platform admins out of /system-admin.
 *
 * It only shapes the UI. The API enforces every rule on every request.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot);
  const user = session.status === "signedIn" ? session.user : null;
  const signedIn = !!user;
  const forbidden = !!user && isPlatformPath(pathname) && !user.isSystemAdmin;

  // 1: restore the session once per page load.
  useEffect(() => {
    void restoreSession();
  }, []);

  // 1 and 3: redirect once the session is known.
  useEffect(() => {
    if (session.status === "signedOut") router.replace(loginUrl(window.location.pathname + window.location.search));
    else if (forbidden) router.replace("/");
  }, [session.status, forbidden, router]);

  // 2: refresh the user once per visit (not on every page change).
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    api
      .get<SessionUser>("/auth/me")
      .then((fresh) => {
        if (!cancelled) updateSessionUser(fresh);
      })
      .catch(() => {
        // Network error: keep the current user; pages show their own errors.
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

  if (session.status === "unavailable") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 p-6 text-center" role="alert">
        <WifiOff className="text-gray-400" size={40} aria-hidden />
        <p className="font-bold text-gray-800">تعذر الاتصال بالخادم. قد يكون قيد إعادة التشغيل.</p>
        <button
          type="button"
          onClick={() => void restoreSession()}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-white hover:bg-primary-hover"
        >
          <RefreshCw size={18} aria-hidden /> إعادة المحاولة
        </button>
      </div>
    );
  }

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
