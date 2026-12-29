import { Building2, CalendarCheck, LayoutDashboard, MoonStar, Settings, Users, Wallet, type LucideIcon } from "lucide-react";
import { isAgencyAdmin } from "@/lib/api/queries";
import type { Messages } from "@/lib/i18n/messages";
import type { SessionUser } from "@/lib/session";

export interface MenuItem {
  /** Its name, under "shell.nav" in the texts. */
  name: keyof Messages["shell"]["nav"];
  icon: LucideIcon;
  href: string;
  /** Shown only to platform admins. */
  platformOnly?: boolean;
}

/** The pages of the menu. */
export const MENU: readonly MenuItem[] = [
  { name: "dashboard", icon: LayoutDashboard, href: "/" },
  { name: "bookings", icon: CalendarCheck, href: "/bookings" },
  { name: "customers", icon: Users, href: "/customers" },
  { name: "umrah", icon: MoonStar, href: "/hajj-umrah" },
  { name: "finance", icon: Wallet, href: "/finance" },
  { name: "settings", icon: Settings, href: "/settings" },
  { name: "platform", icon: Building2, href: "/system-admin", platformOnly: true },
];

/** "/" matches only itself; other items also match their sub-pages (/system-admin/lookups). */
export const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

/** One's own account: a tab of the settings for admins, the whole page for the others. */
export const accountHref = (user: SessionUser) => (isAgencyAdmin(user) ? "/settings?tab=account" : "/settings");
