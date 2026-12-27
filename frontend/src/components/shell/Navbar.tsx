"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, Search } from "lucide-react";
import { useTranslations } from "use-intl";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getServerSessionSnapshot, getSessionSnapshot, signOut, stopImpersonation, subscribeSession, type SessionUser } from "@/lib/session";
import { backButton } from "@/lib/back-button";
import { askToLeave } from "@/lib/use-back-button";
import { BranchFilter } from "./BranchFilter";
import { GlobalSearch } from "./GlobalSearch";

const ICON_BUTTON =
  "rounded-full bg-gray-50 p-2 text-gray-500 transition hover:bg-red-50 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

interface NavbarProps {
  user: SessionUser;
  /** Opens the sidebar drawer on phones. */
  onMenuClick: () => void;
  drawerOpen: boolean;
}

/** The top bar. On phones the branch filter, the language and the user's name are in the menu. */
export function Navbar({ user, onMenuClick, drawerOpen }: NavbarProps) {
  const t = useTranslations();
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot);
  const supportSession = (session.status === "signedIn" && session.support) || !!user.impersonated;

  // Text not saved on the page is asked about first.
  const handleLogout = () =>
    askToLeave(async () => {
      await signOut();
      backButton().leave(() => router.replace("/login"));
    });

  const handleStopSupport = () =>
    askToLeave(async () => {
      await stopImpersonation();
      backButton().leave(() => router.replace("/system-admin"));
    });

  return (
    <header className="relative z-40 mb-6 flex items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm md:mb-8 md:p-4 print:hidden">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label={t("shell.openMenu")}
        aria-haspopup="dialog"
        aria-expanded={drawerOpen}
        className="rounded-lg p-2 text-gray-600 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden"
      >
        <Menu size={24} aria-hidden />
      </button>

      <div className="hidden w-full max-w-md min-w-0 md:block">
        <GlobalSearch />
      </div>

      <div className="flex items-center gap-2 md:gap-4">
        {supportSession && (
          <button
            type="button"
            onClick={handleStopSupport}
            className="rounded-lg border border-red-100 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("shell.backToPlatform")}
          </button>
        )}

        <button
          type="button"
          onClick={() => setSearching(true)}
          aria-label={t("shell.search.title")}
          aria-haspopup="dialog"
          className={`md:hidden ${ICON_BUTTON}`}
        >
          <Search size={20} aria-hidden />
        </button>

        <BranchFilter user={user} className="hidden max-w-52 md:block" />
        <LanguageSwitch className="hidden text-gray-600 hover:bg-gray-50 hover:text-primary md:flex" />
        <div className="mx-1 hidden h-8 w-px bg-gray-200 md:block" />
        <div className="hidden text-start md:block">
          <p className="max-w-[150px] truncate text-sm font-bold text-gray-900">{user.name}</p>
          <p className="text-xs font-bold text-primary">{t(`labels.role.${user.role}`)}</p>
        </div>

        <button type="button" onClick={handleLogout} className={ICON_BUTTON} title={t("shell.signOut")} aria-label={t("shell.signOut")}>
          <LogOut size={20} aria-hidden />
        </button>
      </div>

      {/* Phones have no room for the field in the bar. */}
      <Dialog open={searching} onOpenChange={setSearching}>
        <DialogContent className="top-4 translate-y-0 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("shell.search.title")}</DialogTitle>
            <DialogDescription>{t("shell.search.description")}</DialogDescription>
          </DialogHeader>
          <GlobalSearch inline onNavigate={() => setSearching(false)} />
        </DialogContent>
      </Dialog>
    </header>
  );
}
