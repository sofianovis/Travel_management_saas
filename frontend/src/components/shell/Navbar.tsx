"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Bell, CreditCard, LogOut, Menu, Plane, Search, Ticket, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { API_URL } from "@/lib/config";
import {
  clearSession,
  isImpersonating,
  ROLE_LABELS,
  SELECTED_BRANCH_KEY,
  stopImpersonation,
  subscribeSession,
  type SessionUser,
} from "@/lib/session";

// Minimal shapes read by the search below (it moves to the server in step 14).
interface SearchCustomer { id: string; name?: string; phone?: string; passport?: string }
interface SearchPilgrim { id: string; name?: string; passport?: string }
interface SearchPackage { id: string; name?: string; departure?: string; pilgrims?: SearchPilgrim[] }
interface SearchBooking { id: string; type?: string; customerName?: string; pnr?: string }
interface SearchEntry { id: string; ref?: string; notes?: string; category?: string; amount?: number }

const getSelectedBranch = () => localStorage.getItem(SELECTED_BRANCH_KEY) ?? "";

interface NavbarProps {
  user: SessionUser;
  /** Opens the sidebar drawer on phones. */
  onMenuClick: () => void;
  drawerOpen: boolean;
}

export function Navbar({ user, onMenuClick, drawerOpen }: NavbarProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{type: string, id: string, title: string, subtitle: string, url: string}[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const selectedBranch = useSyncExternalStore(subscribeSession, getSelectedBranch, () => "");
  const keptAdminSession = useSyncExternalStore(subscribeSession, isImpersonating, () => false);
  const supportSession = keptAdminSession || !!user.impersonated;

  // Agency admins can filter every page by branch (sent as ?branchId= by apiFetch).
  useEffect(() => {
    if (user.role !== "admin") return;
    apiFetch(`${API_URL}/settings/branches`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setBranches(Array.isArray(data) ? data : []))
      .catch(() => setBranches([]));
  }, [user.role]);

  const handleBranchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val) {
      localStorage.setItem(SELECTED_BRANCH_KEY, val);
    } else {
      localStorage.removeItem(SELECTED_BRANCH_KEY);
    }
    // Pages load their data once on mount; reload so they refetch with the filter.
    window.location.reload();
  };

  const handleLogout = () => {
    clearSession();
    router.replace("/login");
  };

  const handleStopSupport = () => {
    stopImpersonation();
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

  // Debounced Search from Backend
  useEffect(() => {
    const fetchSearchResults = async () => {
      if (query.trim().length < 2) {
        setResults([]);
        setShowDropdown(false);
        return;
      }

      setIsSearching(true);
      setShowDropdown(true);

      try {
        const lowerVal = query.toLowerCase();
        
        // Fetch all needed entities
        const [cRes, pRes, bRes, fRes] = await Promise.all([
          apiFetch(`${API_URL}/customers`),
          apiFetch(`${API_URL}/umrah`),
          apiFetch(`${API_URL}/bookings`),
          apiFetch(`${API_URL}/finance`)
        ]);

        const customers = await cRes.json();
        const packages = await pRes.json();
        const bookings = await bRes.json();
        const finance = await fRes.json();

        const searchResults: typeof results = [];

        // Search Customers
        if (Array.isArray(customers)) {
          (customers as SearchCustomer[]).forEach((c) => {
            if (c.name?.toLowerCase().includes(lowerVal) || c.phone?.includes(query) || c.passport?.toLowerCase().includes(lowerVal)) {
              searchResults.push({ type: "عميل", id: c.id, title: c.name ?? "", subtitle: c.phone || "بدون رقم", url: `/customers` });
            }
          });
        }

        // Search Umrah Packages & Pilgrims
        if (Array.isArray(packages)) {
          (packages as SearchPackage[]).forEach((p) => {
            if (p.name?.toLowerCase().includes(lowerVal) || p.id?.toLowerCase().includes(lowerVal)) {
              searchResults.push({ type: "عمرة", id: p.id, title: p.name ?? "", subtitle: `انطلاق: ${p.departure}`, url: `/hajj-umrah` });
            }
            p.pilgrims?.forEach((pilgrim) => {
              if (pilgrim.name?.toLowerCase().includes(lowerVal) || pilgrim.passport?.toLowerCase().includes(lowerVal)) {
                searchResults.push({ type: "معتمر", id: pilgrim.id, title: pilgrim.name ?? "", subtitle: `في رحلة: ${p.name}`, url: `/hajj-umrah` });
              }
            });
          });
        }

        // Search General Bookings
        if (Array.isArray(bookings)) {
          (bookings as SearchBooking[]).forEach((b) => {
            if (b.customerName?.toLowerCase().includes(lowerVal) || b.pnr?.toLowerCase().includes(lowerVal) || b.id?.toLowerCase().includes(lowerVal)) {
              searchResults.push({ type: "حجز", id: b.id, title: `حجز ${b.type} - ${b.customerName}`, subtitle: `PNR: ${b.pnr || 'N/A'}`, url: `/bookings` });
            }
          });
        }

        // Search Finance
        if (Array.isArray(finance)) {
          (finance as SearchEntry[]).forEach((t) => {
            if (t.id?.toLowerCase().includes(lowerVal) || t.ref?.toLowerCase().includes(lowerVal) || t.notes?.toLowerCase().includes(lowerVal)) {
              searchResults.push({ type: "معاملة", id: t.id, title: t.notes || t.category || "معاملة مالية", subtitle: `القيمة: ${t.amount} DZD`, url: `/finance` });
            }
          });
        }

        setResults(searchResults.slice(0, 10)); // Max 10 results
      } catch (err) {
        console.error("Search error:", err);
      } finally {
        setIsSearching(false);
      }
    };

    const timerId = setTimeout(() => {
      fetchSearchResults();
    }, 300);

    return () => clearTimeout(timerId);
  }, [query]);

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
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => { if(query.trim().length >= 2) setShowDropdown(true) }}
            placeholder="البحث الذكي: ابحث عن عميل، جواز سفر، حجز، PNR، أو معاملة مالية..." 
            aria-label="البحث"
            className="pl-4 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-white w-full transition-all font-medium"
          />
          
          {showDropdown && query.trim().length >= 2 && (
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
                <div className="p-4 text-center text-sm text-gray-500">لا توجد نتائج مطابقة لـ &quot;{query}&quot;</div>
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
              <option key={b.id} value={b.id}>{b.name}</option>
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
