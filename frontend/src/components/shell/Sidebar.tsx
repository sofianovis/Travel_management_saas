"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Building2, CalendarCheck, LayoutDashboard, Phone, Plane, Settings, Users, Wallet, type LucideIcon } from "lucide-react";
import { useTranslations } from "use-intl";
import { SUPPORT_PHONE } from "@/lib/config";
import type { Messages } from "@/lib/i18n/messages";
import type { SessionUser } from "@/lib/session";
import { cn } from "cn";
import { GoLink } from "./GoLink";

interface MenuItem {
  /** Its name, under "shell.nav" in the texts. */
  name: keyof Messages["shell"]["nav"];
  icon: LucideIcon;
  href: string;
  /** Shown only to platform admins. */
  platformOnly?: boolean;
}

const MENU: MenuItem[] = [
  { name: "dashboard", icon: LayoutDashboard, href: "/" },
  { name: "bookings", icon: CalendarCheck, href: "/bookings" },
  { name: "customers", icon: Users, href: "/customers" },
  { name: "umrah", icon: Plane, href: "/hajj-umrah" },
  { name: "finance", icon: Wallet, href: "/finance" },
  { name: "settings", icon: Settings, href: "/settings" },
  { name: "platform", icon: Building2, href: "/system-admin", platformOnly: true },
];

/** "/" matches only itself; other items also match their sub-pages (/system-admin/lookups). */
const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

interface SidebarProps {
  user: SessionUser;
  /**
   * Beside the page: a narrow strip, each icon with its name under it, until the screen is
   * 84rem wide (tablets, small laptops). The lists then keep the room their columns need.
   */
  folds?: boolean;
  /** Layout classes: visibility and position differ between desktop and the drawer. */
  className?: string;
  /** Beside the logo: the drawer's close button. */
  action?: ReactNode;
  /** Above the links: what the top bar has no room for on phones. */
  children?: ReactNode;
  /** The link of the page already on screen was pressed: the drawer closes. */
  onHere?: () => void;
}

export function Sidebar({ user, folds = false, className, action, children, onHere }: SidebarProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const [logoFailed, setLogoFailed] = useState(false);
  const items = MENU.filter((item) => !item.platformOnly || user.isSystemAdmin);

  return (
    <div className={cn("w-64 shrink-0 flex-col bg-sidebar-bg text-sidebar-text shadow-xl", folds && "max-[84rem]:w-22", className)}>
      <div
        className={cn(
          "flex items-center gap-3 border-b border-gray-700 p-5",
          folds && "max-[84rem]:justify-center max-[84rem]:px-2 max-[84rem]:py-4",
        )}
      >
        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-primary bg-white p-1.5 shadow-md">
          {logoFailed ? (
            <Building2 size={24} className="text-primary" aria-hidden />
          ) : (
            // A plain <img>: the logo is a small static file and next/image adds nothing here.
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/logo.png" alt="" className="h-full w-full object-contain" onError={() => setLogoFailed(true)} />
          )}
        </div>
        <div className={cn("flex-1", folds && "max-[84rem]:sr-only")}>
          {/* Large text: the brand red is readable on the dark bar at this size. */}
          <p className="text-2xl font-black tracking-wide text-red-400">{t("common.appName")}</p>
          <p className="text-xs font-bold text-gray-300">{t("shell.tagline")}</p>
        </div>
        {action}
      </div>

      {children}

      <nav
        aria-label={t("shell.mainMenu")}
        className={cn("flex-1 space-y-2 overflow-y-auto px-4 py-6 md:py-8", folds && "max-[84rem]:space-y-1 max-[84rem]:px-1.5 max-[84rem]:py-4")}
      >
        {items.map(({ href, name, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <GoLink
              key={href}
              href={href}
              onHere={onHere}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-4 rounded-xl px-4 py-3 font-medium transition focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
                folds &&
                  "max-[84rem]:flex-col max-[84rem]:gap-1 max-[84rem]:px-1 max-[84rem]:py-2.5 max-[84rem]:text-center max-[84rem]:text-[11px] max-[84rem]:leading-tight",
                active ? "bg-primary text-white shadow-md shadow-primary/20" : "hover:bg-gray-800 hover:text-white",
              )}
            >
              <Icon size={20} className="shrink-0" aria-hidden />
              {t(`shell.nav.${name}`)}
            </GoLink>
          );
        })}
      </nav>

      <div className={cn("border-t border-gray-700 p-4", folds && "max-[84rem]:p-1.5")}>
        <div className={cn("rounded-xl bg-gray-800 p-4 text-center", folds && "max-[84rem]:px-1 max-[84rem]:py-2.5")}>
          <p className={cn("mb-2 text-xs text-gray-300", folds && "max-[84rem]:text-[11px] max-[84rem]:leading-tight")}>{t("shell.support")}</p>
          {/* On a phone, a tap starts the call. */}
          <a
            href={`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, "")}`}
            title={SUPPORT_PHONE}
            className="block rounded text-sm font-bold text-white hover:underline focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            dir="ltr"
          >
            {/* The strip has no room for the number. */}
            {folds && <Phone aria-hidden className="mx-auto size-5 min-[84rem]:hidden" />}
            <span className={cn(folds && "max-[84rem]:sr-only")}>{SUPPORT_PHONE}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
