"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import { KeyRound, LogOut, X } from "lucide-react";
import { useTranslations } from "use-intl";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { useReturnFocus } from "@/components/ui/use-return-focus";
import { type SessionUser } from "@/lib/session";
import { useBackButton } from "@/lib/use-back-button";
import { BranchFilter } from "./BranchFilter";
import { GoLink } from "./GoLink";
import { accountHref } from "./menu";
import { Sidebar } from "./Sidebar";
import { useSignOut } from "./use-sign-out";

const OWN =
  "flex items-center justify-center gap-2 rounded-lg bg-gray-700 px-2 py-2.5 text-sm font-bold whitespace-nowrap text-white hover:bg-gray-600 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

/**
 * The menu on phones: a modal drawer, so the keyboard and screen readers stay
 * inside it, Escape closes it and the page behind does not scroll.
 */
export function MenuDrawer({ user, open, onClose }: { user: SessionUser; open: boolean; onClose: () => void }) {
  const t = useTranslations();
  const focus = useReturnFocus({});
  const leave = useSignOut();
  useBackButton(open, onClose);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 md:hidden" />
        <DialogPrimitive.Content
          {...focus}
          aria-describedby={undefined}
          className="fixed start-0 inset-y-0 z-50 flex max-w-[85vw] outline-none data-open:animate-in data-open:slide-in-from-start md:hidden print:hidden"
        >
          <DialogPrimitive.Title className="sr-only">{t("shell.menu")}</DialogPrimitive.Title>
          <Sidebar
            user={user}
            className="flex h-full"
            onHere={onClose}
            action={
              <DialogPrimitive.Close
                aria-label={t("shell.closeMenu")}
                className="rounded-lg p-2 text-gray-300 hover:bg-gray-800 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                <X size={20} aria-hidden />
              </DialogPrimitive.Close>
            }
          >
            <div className="space-y-3 border-b border-gray-700 px-5 py-4">
              <div>
                <p className="truncate text-sm font-bold">{user.name}</p>
                <p className="text-xs text-gray-300">{t(`labels.role.${user.role}`)}</p>
              </div>
              <BranchFilter user={user} className="w-full py-2" />
              <div className="flex gap-2 *:flex-auto">
                <GoLink href={accountHref(user)} onHere={onClose} className={OWN}>
                  <KeyRound size={18} aria-hidden /> {t("settings.tabs.account")}
                </GoLink>
                <LanguageSwitch className={OWN} />
              </div>
              <button type="button" onClick={leave} className={`w-full ${OWN}`}>
                <LogOut size={18} aria-hidden /> {t("shell.signOut")}
              </button>
            </div>
          </Sidebar>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
