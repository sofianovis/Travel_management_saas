"use client";

import { ChevronDown, CircleUserRound, KeyRound, Languages, LogOut } from "lucide-react";
import { useTranslations } from "use-intl";
import { useOtherLanguage } from "@/components/i18n/use-other-language";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { isolated } from "@/lib/format";
import type { SessionUser } from "@/lib/session";
import { GoLink } from "./GoLink";
import { accountHref } from "./menu";
import { useSignOut } from "./use-sign-out";

/** Who is signed in, and what is theirs: the account, the language, sign-out. On phones it is in the menu (MenuDrawer). */
export function UserMenu({ user, className }: { user: SessionUser; className?: string }) {
  const t = useTranslations();
  const other = useOtherLanguage();
  const leave = useSignOut();

  return (
    <div className={className}>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("shell.userMenu", { name: isolated(user.name) })}
          className="flex items-center gap-2 rounded-xl p-1.5 text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:bg-gray-100"
        >
          <CircleUserRound className="size-7 shrink-0" aria-hidden />
          {/* No room for it on a small tablet, where the search comes first: the name is in the menu. */}
          <span className="hidden text-start lg:block">
            <span className="block max-w-[150px] truncate text-sm font-bold text-gray-900">{user.name}</span>
            <span className="block max-w-[150px] truncate text-xs text-muted-foreground">{t(`labels.role.${user.role}`)}</span>
          </span>
          <ChevronDown className="size-4 shrink-0" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <div className="mb-1 border-b px-3 pt-1.5 pb-2 lg:hidden">
            <p className="truncate text-sm font-bold">{user.name}</p>
            <p className="text-xs text-muted-foreground">{t(`labels.role.${user.role}`)}</p>
          </div>
          <DropdownMenuItem asChild>
            <GoLink href={accountHref(user)}>
              <KeyRound aria-hidden /> {t("settings.tabs.account")}
            </GoLink>
          </DropdownMenuItem>
          <DropdownMenuItem lang={other.language} disabled={other.saving} onSelect={() => void other.change()}>
            <Languages aria-hidden /> {other.name}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={leave}>
            <LogOut aria-hidden /> {t("shell.signOut")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
