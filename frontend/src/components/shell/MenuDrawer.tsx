"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { useTranslations } from "use-intl";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { useReturnFocus } from "@/components/ui/use-return-focus";
import { type SessionUser } from "@/lib/session";
import { useBackButton } from "@/lib/use-back-button";
import { BranchFilter } from "./BranchFilter";
import { Sidebar } from "./Sidebar";

/**
 * The menu on phones: a modal drawer, so the keyboard and screen readers stay
 * inside it, Escape closes it and the page behind does not scroll.
 */
export function MenuDrawer({ user, open, onClose }: { user: SessionUser; open: boolean; onClose: () => void }) {
  const t = useTranslations();
  const focus = useReturnFocus({});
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
              <LanguageSwitch className="w-full bg-gray-800 py-2 text-white hover:bg-gray-700 focus-visible:ring-white" />
            </div>
          </Sidebar>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
