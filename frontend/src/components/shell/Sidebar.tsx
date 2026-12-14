"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Building2, CalendarCheck, LayoutDashboard, Plane, Settings, Users, Wallet, X } from "lucide-react";
import type { SessionUser } from "@/lib/session";

interface MenuItem {
  name: string;
  icon: React.ReactNode;
  href: string;
  /** Shown only to platform admins. */
  platformOnly?: boolean;
}

const MENU: MenuItem[] = [
  { name: "لوحة التحكم", icon: <LayoutDashboard size={20} />, href: "/" },
  { name: "الحجوزات", icon: <CalendarCheck size={20} />, href: "/bookings" },
  { name: "العملاء", icon: <Users size={20} />, href: "/customers" },
  { name: "برامج العمرة", icon: <Plane size={20} />, href: "/hajj-umrah" },
  { name: "المالية", icon: <Wallet size={20} />, href: "/finance" },
  { name: "الإعدادات", icon: <Settings size={20} />, href: "/settings" },
  { name: "إدارة المنصة", icon: <Building2 size={20} />, href: "/system-admin", platformOnly: true },
];

/** "/" matches only itself; other items also match their sub-pages (/system-admin/lookups). */
const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

interface SidebarProps {
  user: SessionUser;
  /** Layout classes: visibility and position differ between desktop and the drawer. */
  className?: string;
  id?: string;
  /** Set when shown as a drawer: adds a close button. */
  onClose?: () => void;
}

export function Sidebar({ user, className = "", id, onClose }: SidebarProps) {
  const pathname = usePathname();
  const [logoFailed, setLogoFailed] = useState(false);
  const items = MENU.filter((item) => !item.platformOnly || user.isSystemAdmin);

  return (
    <aside
      id={id}
      aria-label="القائمة الرئيسية"
      className={`w-64 bg-sidebar-bg text-sidebar-text flex-col shadow-xl shrink-0 ${className}`}
    >
      <div className="p-5 border-b border-gray-700 flex items-center gap-3">
        <div className="bg-white p-1.5 rounded-xl shadow-md border-2 border-primary flex items-center justify-center shrink-0 w-12 h-12 overflow-hidden">
          {logoFailed ? (
            <Building2 size={24} className="text-primary" aria-hidden />
          ) : (
            // A plain <img>: the logo is a small static file and next/image adds nothing here.
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/logo.png" alt="" className="w-full h-full object-contain" onError={() => setLogoFailed(true)} />
          )}
        </div>
        <div className="flex-1">
          <p className="text-2xl font-black text-primary tracking-wide">النزلاء</p>
          <p className="text-[10px] text-gray-400 tracking-wider uppercase font-bold">نظام وكالات السفر</p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="إغلاق القائمة" className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800">
            <X size={20} />
          </button>
        )}
      </div>

      <nav className="flex-1 px-4 py-8 space-y-2 overflow-y-auto">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-300 font-medium ${
                active ? "bg-primary text-white shadow-md shadow-primary/20" : "hover:bg-gray-800 hover:text-white"
              }`}
            >
              {item.icon}
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-gray-700">
        <div className="bg-gray-800 rounded-xl p-4 text-center">
          <p className="text-xs text-gray-400 mb-2">الدعم الفني</p>
          <p className="text-sm font-bold text-white" dir="ltr">0555-00-00-00</p>
        </div>
      </div>
    </aside>
  );
}
