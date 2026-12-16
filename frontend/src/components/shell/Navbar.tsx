"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Bell, CreditCard, LogOut, Menu, Plane, Search, Ticket, Users } from "lucide-react";
import { useBookingSummary, useBranches, useCustomerSummary, useFinanceSearch, useUmrahBookings, useUmrahSummary } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { BOOKING_TYPE_LABELS, TRANSACTION_CATEGORY_LABELS } from "@/lib/labels";
import {
  getServerSessionSnapshot,
  getSessionSnapshot,
  ROLE_LABELS,
  SELECTED_BRANCH_KEY,
  signOut,
  stopImpersonation,
  subscribeSession,
  type SessionUser,
} from "@/lib/session";

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

const getSelectedBranch = () => localStorage.getItem(SELECTED_BRANCH_KEY) ?? "";
const MAX_RESULTS = 10;

interface NavbarProps {
  user: SessionUser;
  /** Opens the sidebar drawer on phones. */
  onMenuClick: () => void;
  drawerOpen: boolean;
}

export function Navbar({ user, onMenuClick, drawerOpen }: NavbarProps) {
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState(""); // the query, once typing pauses
  const [showDropdown, setShowDropdown] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const selectedBranch = useSyncExternalStore(subscribeSession, getSelectedBranch, () => "");
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot);
  const supportSession = (session.status === "signedIn" && session.support) || !!user.impersonated;

  // Agency admins can filter every page by branch (sent as ?branchId= by apiFetch).
  const { data: branches = [] } = useBranches(user.role === "admin");

  const handleBranchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val) {
      localStorage.setItem(SELECTED_BRANCH_KEY, val);
    } else {
      localStorage.removeItem(SELECTED_BRANCH_KEY);
    }
    // A full reload, so every page and cached list starts over with the filter.
    window.location.reload();
  };

  const handleLogout = async () => {
    await signOut();
    router.replace("/login");
  };

  const handleStopSupport = async () => {
    await stopImpersonation();
    router.replace("/system-admin");
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Search waits until typing pauses, then asks the server for ledger entries
  // and reads the other lists from the shared cache (fetched on first search).
  useEffect(() => {
    const timerId = setTimeout(() => setTerm(query.trim()), 300);
    return () => clearTimeout(timerId);
  }, [query]);

  const searching = term.length >= 2;
  const customers = useCustomerSummary(searching);
  const packages = useUmrahSummary(searching);
  const umrahBookings = useUmrahBookings(searching);
  const bookings = useBookingSummary(searching);
  const finance = useFinanceSearch(term, searching);
  const isSearching = searching && [customers, packages, umrahBookings, bookings, finance].some((q) => q.isPending);

  const results = useMemo<SearchResult[]>(() => {
    if (!searching) return [];
    const lowerVal = term.toLowerCase();
    const has = (value: string | null | undefined) => !!value && value.toLowerCase().includes(lowerVal);
    const found: SearchResult[] = [];

    for (const c of customers.data ?? []) {
      if (has(c.name) || c.phone?.includes(term) || has(c.passport)) {
        found.push({ type: "عميل", id: c.id, title: c.name, subtitle: c.phone || "بدون رقم", url: "/customers" });
      }
    }
    for (const p of packages.data ?? []) {
      if (has(p.name) || has(p.id)) {
        found.push({ type: "عمرة", id: p.id, title: p.name, subtitle: `انطلاق: ${p.departure ?? "-"}`, url: `/hajj-umrah/${p.id}` });
      }
    }
    for (const b of umrahBookings.data ?? []) {
      const url = `/hajj-umrah/${b.package.id}`;
      if (has(b.reference)) {
        found.push({ type: "عمرة", id: b.id, title: `حجز عمرة ${b.reference}`, subtitle: `${b.customerName} · ${b.package.name}`, url });
      }
      b.pilgrims.forEach((pilgrim, i) => {
        if (has(pilgrim.name) || has(pilgrim.passport)) {
          found.push({ type: "معتمر", id: `${b.id}-${i}`, title: pilgrim.name, subtitle: `في رحلة: ${b.package.name}`, url });
        }
      });
    }
    for (const b of bookings.data ?? []) {
      if (has(b.customerName) || has(b.pnr) || has(b.reference)) {
        found.push({ type: "حجز", id: b.id, title: `حجز ${BOOKING_TYPE_LABELS[b.type]} - ${b.customerName}`, subtitle: [b.reference, b.pnr].filter(Boolean).join(" · "), url: `/bookings?q=${b.reference}` });
      }
    }
    for (const t of finance.data?.items ?? []) {
      found.push({
        type: "معاملة",
        id: t.id,
        title: t.notes || TRANSACTION_CATEGORY_LABELS[t.category],
        subtitle: `${t.reference} · ${formatMoney(t.amount)}`,
        url: `/finance?q=${t.reference}`,
      });
    }
    return found.slice(0, MAX_RESULTS);
  }, [searching, term, customers.data, packages.data, umrahBookings.data, bookings.data, finance.data]);

  const getIcon = (type: string) => {
    if (type === "عميل" || type === "معتمر") return <Users size={16} className="text-blue-500" />;
    if (type === "عمرة") return <Plane size={16} className="text-purple-500" />;
    if (type === "حجز") return <Ticket size={16} className="text-orange-500" />;
    return <CreditCard size={16} className="text-green-500" />;
  };

  return (
    <header className="flex justify-between items-center gap-3 mb-6 md:mb-8 bg-white p-3 md:p-4 rounded-2xl shadow-sm border border-gray-100 print:hidden relative z-50">
      <div className="flex items-center gap-3 md:gap-4 flex-1 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="فتح القائمة"
          aria-expanded={drawerOpen}
          aria-controls="app-drawer"
          className="md:hidden p-2 -m-2 text-gray-500 hover:text-primary"
        >
          <Menu size={24} />
        </button>

        {/* Global search (moves to the server in roadmap step 14) */}
        <div className="relative hidden md:block w-full max-w-md" ref={wrapperRef}>
          <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            value={query}
            onChange={(e) => { setQuery(e.target.value); setShowDropdown(true); }}
            onFocus={() => { if(query.trim().length >= 2) setShowDropdown(true) }}
            placeholder="البحث الذكي: ابحث عن عميل، جواز سفر، حجز، PNR، أو معاملة مالية..." 
            aria-label="البحث"
            className="pl-4 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-white w-full transition-all font-medium"
          />
          
          {showDropdown && searching && (
            <div className="absolute top-full mt-2 w-full bg-white border border-gray-100 rounded-xl shadow-2xl overflow-hidden flex flex-col">
              {isSearching ? (
                <div className="p-4 text-center text-sm text-gray-500">جاري البحث في قاعدة البيانات...</div>
              ) : results.length > 0 ? (
                <div className="max-h-[350px] overflow-y-auto">
                  {results.map((r, i) => (
                    <button 
                      key={i} 
                      onClick={() => { router.push(r.url); setShowDropdown(false); setQuery(""); }}
                      className="w-full text-right p-3 hover:bg-gray-50 border-b border-gray-50 flex items-center gap-3 transition"
                    >
                      <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                        {getIcon(r.type)}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <p className="font-bold text-gray-900 text-sm truncate">{r.title}</p>
                        <p className="text-xs text-gray-500 truncate" dir="ltr">{r.subtitle}</p>
                      </div>
                      <span className="text-[10px] font-bold bg-gray-100 text-gray-500 px-2 py-1 rounded shrink-0">{r.type}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-sm text-gray-500">لا توجد نتائج مطابقة لـ &quot;{term}&quot;</div>
              )}
              <div className="bg-gray-50 p-2 text-center text-[10px] text-gray-400 font-bold border-t border-gray-100">
                البحث الذكي المتطور يبحث في كافة أقسام النظام في نفس الوقت
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-4">
        {supportSession && (
          <button
            type="button"
            onClick={handleStopSupport}
            className="flex items-center gap-2 bg-red-50 text-red-600 hover:bg-red-100 px-3 py-1.5 rounded-lg text-xs font-bold transition border border-red-100"
          >
            العودة لحساب الإدارة
          </button>
        )}

        {user.role === "admin" && branches.length > 0 && (
          <select
            value={selectedBranch}
            onChange={handleBranchChange}
            aria-label="تصفية حسب الفرع"
            className="hidden md:block bg-gray-50 border border-gray-200 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary font-bold text-gray-700"
          >
            <option value="">كافة الفروع</option>
            {branches.map(b => (
              <option key={b.id} value={b.id}>{b.closedAt ? `${b.name} (مغلق)` : b.name}</option>
            ))}
          </select>
        )}

        <button type="button" aria-label="الإشعارات" className="relative p-2 text-gray-400 hover:text-primary transition bg-gray-50 rounded-full hover:bg-red-50">
          <Bell size={20} />
        </button>
        
        <div className="h-8 w-px bg-gray-200 mx-1 hidden md:block"></div>
        
        <div className="text-right hidden md:block">
          <p className="text-sm font-bold text-gray-900 truncate max-w-[150px]">{user.name}</p>
          <p className="text-[10px] text-primary font-bold">{ROLE_LABELS[user.role] ?? user.role}</p>
        </div>

        <button 
          type="button"
          onClick={handleLogout}
          className="p-2 text-gray-400 hover:text-red-600 transition bg-gray-50 rounded-full hover:bg-red-50"
          title="تسجيل الخروج"
          aria-label="تسجيل الخروج"
        >
          <LogOut size={20} />
        </button>
      </div>
    </header>
  );
}
