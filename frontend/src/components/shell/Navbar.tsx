"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  getServerSessionSnapshot,
  getSessionSnapshot,
  ROLE_LABELS,
  signOut,
  stopImpersonation,
  subscribeSession,
  type SessionUser,
} from "@/lib/session";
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

/** The top bar. On phones the branch filter and the user's name are in the menu. */
export function Navbar({ user, onMenuClick, drawerOpen }: NavbarProps) {
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot);
  const supportSession = (session.status === "signedIn" && session.support) || !!user.impersonated;

  const handleLogout = async () => {
    await signOut();
    router.replace("/login");
  };

  const handleStopSupport = async () => {
    await stopImpersonation();
    router.replace("/system-admin");
  };

  return (
    <header className="relative z-40 mb-6 flex items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm md:mb-8 md:p-4 print:hidden">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="فتح القائمة"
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
            العودة لحساب الإدارة
          </button>
        )}

        <button type="button" onClick={() => setSearching(true)} aria-label="البحث" aria-haspopup="dialog" className={`md:hidden ${ICON_BUTTON}`}>
          <Search size={20} aria-hidden />
        </button>

        <BranchFilter user={user} className="hidden max-w-44 md:block" />
        <div className="mx-1 hidden h-8 w-px bg-gray-200 md:block" />
        <div className="hidden text-right md:block">
          <p className="max-w-[150px] truncate text-sm font-bold text-gray-900">{user.name}</p>
          <p className="text-xs font-bold text-primary">{ROLE_LABELS[user.role]}</p>
        </div>

        <button type="button" onClick={handleLogout} className={ICON_BUTTON} title="تسجيل الخروج" aria-label="تسجيل الخروج">
          <LogOut size={20} aria-hidden />
        </button>
      </div>

      {/* Phones have no room for the field in the bar. */}
      <Dialog open={searching} onOpenChange={setSearching}>
        <DialogContent className="top-4 translate-y-0 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>البحث</DialogTitle>
            <DialogDescription>في العملاء والحجوزات والعمرة والمالية معاً.</DialogDescription>
          </DialogHeader>
          <GlobalSearch inline onNavigate={() => setSearching(false)} />
        </DialogContent>
      </Dialog>
    </header>
  );
}
