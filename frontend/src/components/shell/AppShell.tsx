"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, RefreshCw, WifiOff } from "lucide-react";
import { useTranslations } from "use-intl";
import { api, type SessionUser } from "@/lib/api";
import { followAccountLanguage } from "@/lib/i18n/choice";
import { getServerSessionSnapshot, getSessionSnapshot, loginUrl, restoreSession, subscribeSession, updateSessionUser } from "@/lib/session";
import { SessionContext } from "./SessionContext";
import { MAIN_ID } from "@/components/ui/use-return-focus";
import { MenuDrawer } from "./MenuDrawer";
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
 * 2. Refreshes the user from GET /auth/me once per visit, and when the tab
 *    is shown again, so a role, branch or rights change made since then
 *    applies to the screens (the refresh already returns a fresh user; this
 *    covers support sessions and long visits).
 * 3. Keeps non-platform admins out of /system-admin.
 * 4. After sign-in, shows the page in the language of the account.
 *
 * It only shapes the UI. The API enforces every rule on every request.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("shell");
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

  // 2: refresh the user once per visit (not on every page change), and back on the tab.
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const refresh = () =>
      api
        .get<SessionUser>("/auth/me")
        .then((fresh) => {
          if (!cancelled) updateSessionUser(fresh);
        })
        .catch(() => {
          // Network error: keep the current user; pages show their own errors.
        });
    void refresh();
    // An admin may have changed this person's rights while the tab was hidden.
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [signedIn]);

  // 4: the language saved in the account. Not on every refresh of the user:
  // it loads the page again, which must never interrupt someone's work.
  const userId = user?.id;
  useEffect(() => {
    if (userId) void followAccountLanguage();
  }, [userId]);

  // The drawer belongs to the page it was opened on, so navigating closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;
  const closeDrawer = () => setDrawerPath(null);

  if (session.status === "unavailable") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 p-6 text-center" role="alert">
        <WifiOff className="text-gray-500" size={40} aria-hidden />
        <p className="font-bold text-gray-800">{t("unavailable")}</p>
        <button
          type="button"
          onClick={() => void restoreSession()}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-white hover:bg-primary-hover"
        >
          <RefreshCw size={18} aria-hidden /> {t("retry")}
        </button>
      </div>
    );
  }

  if (!user || forbidden) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50" role="status" aria-live="polite">
        <Loader2 className="animate-spin text-primary" size={32} aria-hidden />
        <span className="sr-only">{t("checkingSession")}</span>
      </div>
    );
  }

  return (
    <SessionContext.Provider value={user}>
      <div className="flex min-h-screen bg-gray-50 text-gray-900 print:block print:bg-white">
        {/* First stop for the keyboard: past the menu, straight to the page. */}
        <a
          href={`#${MAIN_ID}`}
          className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-bold focus:text-primary focus:shadow-lg"
        >
          {t("skipToContent")}
        </a>

        {/* Desktop: always visible, where lines start (right in Arabic). Phones and tablets: a drawer. */}
        <aside aria-label={t("sidebar")} className="sticky top-0 hidden h-screen shrink-0 md:block print:hidden">
          <Sidebar user={user} className="flex h-full" />
        </aside>
        <MenuDrawer user={user} open={drawerOpen} onClose={closeDrawer} />

        <div className="min-w-0 flex-1 p-4 md:p-8 print:p-0">
          <Navbar user={user} drawerOpen={drawerOpen} onMenuClick={() => setDrawerPath(pathname)} />
          <main id={MAIN_ID} tabIndex={-1} className="outline-none">
            {children}
          </main>
        </div>
      </div>
    </SessionContext.Provider>
  );
}
