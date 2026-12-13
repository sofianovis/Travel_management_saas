"use client";
import { apiFetch, apiErrorMessage } from "@/lib/api";

import { useState, useEffect } from "react";
import { generatePDF } from "@/lib/pdfGenerator";
import { Sidebar } from "@/components/Sidebar";
import { Navbar } from "@/components/Navbar";
import { Wallet, ArrowDownToLine, ArrowUpToLine, FileText, Plus, Search, Trash2, Printer, CheckCircle, Clock, PieChart, Landmark, Download, AlertCircle } from "lucide-react";
import { API_URL } from "@/lib/config";

export default function FinancePage() {
  const defaultTransactions = [
    { id: "TRX-101", type: "دخل", category: "مبيعات طيران", amount: 45000, method: "BaridiMob", date: "2023-10-25", ref: "B-1042", notes: "تذكرة الخطوط الجوية", status: "مؤكد" },
    { id: "TRX-102", type: "دخل", category: "خدمات تأشيرة", amount: 15000, method: "CIB", date: "2023-10-26", ref: "B-1044", notes: "تأشيرة دبي - سياحة", status: "مؤكد" },
    { id: "TRX-103", type: "مصروف", category: "مدفوعات للموردين", amount: 43000, method: "Bank Transfer", date: "2023-10-26", ref: "INV-88", notes: "دفع لشركة Amadeus", status: "مؤكد", supplierName: "Amadeus" },
    { id: "TRX-104", type: "مصروف", category: "مصاريف تشغيلية", amount: 12000, method: "Cash", date: "2023-10-27", ref: "-", notes: "فواتير إنترنت وكهرباء", status: "مؤكد" },
    { id: "TRX-105", type: "دخل", category: "برامج عمرة", amount: 120000, method: "Cash", date: "2023-10-28", ref: "G-UM-24", notes: "تسبيق عمرة المولد", status: "قيد المراجعة" },
  ];

  const [transactions, setTransactions] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>("all");
  const [isMounted, setIsMounted] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("الكل");
  
  const [formData, setFormData] = useState({
    type: "دخل",
    category: "مبيعات طيران",
    amount: "",
    method: "Cash",
    date: new Date().toISOString().split('T')[0],
    ref: "",
    notes: "",
    status: "مؤكد",
    customerId: "",
    supplierName: ""
  });

  const [customers, setCustomers] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [currentShift, setCurrentShift] = useState<any>(null);
  const [shiftsHistory, setShiftsHistory] = useState<any[]>([]);
  const [actualEndingCash, setActualEndingCash] = useState<string>('');
  const [startingCash, setStartingCash] = useState<string>('');
  const [isDebtsModalOpen, setIsDebtsModalOpen] = useState(false);

  const fetchAllData = async () => {
    try {
      const branchRes = await apiFetch(`${API_URL}/settings/branches`, { cache: "no-store" }).catch(() => null);
      if (branchRes && branchRes.ok) setBranches(await branchRes.json());
      
      const finUrl = selectedBranch === "all" ? `${API_URL}/finance` : `${API_URL}/finance?branchId=${selectedBranch}`;
      const [finRes, custRes, umrahRes, currentShiftRes, shiftsRes] = await Promise.all([
        apiFetch(finUrl, { cache: "no-store" }),
        apiFetch(`${API_URL}/customers`, { cache: "no-store" }),
        apiFetch(`${API_URL}/umrah`, { cache: "no-store" }),
        apiFetch(`${API_URL}/shifts/current`, { cache: "no-store" }).catch(()=>null),
        apiFetch(`${API_URL}/shifts`, { cache: "no-store" }).catch(()=>null)
      ]);
      const [finList, custList, umrahList, currentShiftData, shiftsList] = await Promise.all([
        finRes.json(), custRes.json(), umrahRes.json(),
          currentShiftRes && currentShiftRes.ok ? await currentShiftRes.text().then(t => t ? JSON.parse(t) : null) : null,
          shiftsRes && shiftsRes.ok ? await shiftsRes.text().then(t => t ? JSON.parse(t) : []) : []
      ]);
      setTransactions(finList);
      setCustomers(custList);
      setPackages(umrahList);
        setCurrentShift(currentShiftData);
        setShiftsHistory(shiftsList);
    } catch (e) {
      console.error(e);
      setTransactions(defaultTransactions);
    }
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [selectedBranch]);

  const handleTypeChange = (newType: string) => {
    setFormData({
      ...formData,
      type: newType,
      category: newType === "دخل" ? "مبيعات طيران" : "مدفوعات للموردين",
      customerId: "",
      supplierName: ""
    });
  };

  const openTransactionModal = () => {
    setFormError("");
    setIsModalOpen(true);
  };

  const closeTransactionModal = () => {
    setFormError("");
    setIsModalOpen(false);
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return; // avoid duplicate entries on double-click
    setIsSaving(true);
    setFormError("");
    try {
      const formattedData = {
          ...formData,
          amount: parseFloat(formData.amount) || 0,
          branchId: selectedBranch !== 'all' ? selectedBranch : undefined,
          customerId: formData.customerId || undefined,
          supplierName: formData.supplierName || undefined,
          ref: formData.ref || undefined,
          notes: formData.notes || undefined
        };
      
      const res = await apiFetch(`${API_URL}/finance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formattedData)
      });
      if (res.ok) {
        fetchAllData();
        closeTransactionModal();
        setFormData({ type: "دخل", category: "مبيعات طيران", amount: "", method: "Cash", date: new Date().toISOString().split('T')[0], ref: "", notes: "", status: "مؤكد", customerId: "", supplierName: "" });
      } else {
        // The API returns one readable Arabic message in `message`.
        const data = await res.json().catch(() => null);
        setFormError(typeof data?.message === "string" ? data.message : "تعذّر حفظ العملية، يرجى المحاولة مرة أخرى");
      }
    } catch (err) {
      setFormError("خطأ في الاتصال بالخادم");
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenShift = async () => {
    if(!startingCash) return alert("يرجى إدخال الرصيد الافتتاحي");
    try {
      const res = await apiFetch(`${API_URL}/shifts/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startingCash: parseFloat(startingCash), branchId: selectedBranch === 'all' ? undefined : selectedBranch })
      });
      if(res.ok) {
        fetchAllData();
      } else {
        const error = await res.json();
        alert(error.message || "حدث خطأ أثناء فتح الوردية");
      }
    } catch(e) {
      alert("تعذر الاتصال بالخادم");
    }
  };

  const handleCloseShift = async () => {
    if(!currentShift) return;
    if(actualEndingCash === '') return alert("يرجى إدخال المبلغ الفعلي الموجود في الدرج");
    try {
      const res = await apiFetch(`${API_URL}/shifts/${currentShift.id}/close`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actualEndingCash: parseFloat(actualEndingCash) })
      });
      if(res.ok) {
        alert("تم إغلاق الوردية بنجاح");
        setIsShiftModalOpen(false);
        fetchAllData();
      } else {
        const error = await res.json();
        alert(error.message || "حدث خطأ");
      }
    } catch(e) {
      alert("تعذر الاتصال بالخادم");
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm("هل أنت متأكد من مسح هذه الحركة المالية؟ سيؤثر هذا على الميزانية العامة.")) {
      try {
        const res = await apiFetch(`${API_URL}/finance/${id}`, { method: 'DELETE' });
          // 403 (admins only), 404, or 409 (e.g. an automatic entry, a package with pilgrims).
          if (!res.ok) return alert(await apiErrorMessage(res));
        fetchAllData();
      } catch (err) {
        alert("خطأ في الاتصال بالخادم");
      }
    }
  };

  const [selectedTrxForPrint, setSelectedTrxForPrint] = useState<any>(null);
  const [pdfTrx, setPdfTrx] = useState<any>(null);

  const handleExportPDF = async (trx: any) => {
    setPdfTrx(trx);
    setTimeout(async () => {
      await generatePDF('pdf-finance-receipt', `Voucher_${trx.id}`);
      setPdfTrx(null);
    }, 100);
  };

  // KPIs Calculations
  const incomeTrx = transactions.filter(t => t.type === "دخل" && (t.status || "مؤكد") === "مؤكد");
  const expenseTrx = transactions.filter(t => t.type === "مصروف" && (t.status || "مؤكد") === "مؤكد");
  
  const totalIncome = incomeTrx.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
  const totalExpense = expenseTrx.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
  const netBalance = totalIncome - totalExpense;

  // Breakdown by Method
  const getBalanceByMethod = (method: string) => {
    const inc = incomeTrx.filter(t => t.method === method || (method === "Bank" && (t.method === "CIB" || t.method === "Bank Transfer"))).reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
    const exp = expenseTrx.filter(t => t.method === method || (method === "Bank" && (t.method === "CIB" || t.method === "Bank Transfer"))).reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
    return inc - exp;
  };
  const cashBalance = getBalanceByMethod("Cash");
  const bankBalance = getBalanceByMethod("Bank");
  const baridiBalance = getBalanceByMethod("BaridiMob");

  const pendingIncome = transactions.filter(t => t.type === "دخل" && t.status === "قيد المراجعة").reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);

  // Filter Logic
  const filteredTransactions = transactions.filter(t => {
    const matchesTab = activeTab === "الكل" || t.type === activeTab;
    const ref = t.ref || "";
    const notes = t.notes || "";
    const id = t.id || "";
    const category = t.category || "";
    const supplier = t.supplierName || "";
    
    const matchesSearch = ref.includes(searchQuery) || notes.includes(searchQuery) || id.includes(searchQuery) || category.includes(searchQuery) || supplier.includes(searchQuery);
    return matchesTab && matchesSearch;
  });

  const handleExportCSV = () => {
    const headers = ["رقم الحركة", "النوع", "التصنيف", "المبلغ (د.ج)", "البنك/الخزينة", "العميل/المورد", "المرجع", "التاريخ", "ملاحظات", "الحالة"];
    const csvContent = [
      headers.join(","),
      ...filteredTransactions.map(t => {
        let party = "";
        if (t.type === "دخل" && t.customerId) {
          party = customers.find(c => c.id === t.customerId)?.name || "عميل محذوف";
        } else if (t.type === "مصروف" && t.supplierName) {
          party = t.supplierName;
        }
        return `"${t.id}","${t.type}","${t.category}","${t.amount}","${t.method}","${party}","${t.ref || ''}","${t.date}","${t.notes}","${t.status}"`;
      })
    ].join("\n");
    
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `finance_export_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  if (!isMounted) return null;

  return (
    <>
    <div className="flex min-h-screen bg-background text-gray-900 print:bg-white print:block">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto print:overflow-visible print:p-0">
        <div className="print:hidden">
        <Navbar />
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
          <div>
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <Landmark className="text-primary" /> الخزينة والإدارة المالية
            </h2>
            <p className="text-gray-500 text-sm mt-1">إدارة السيولة النقدية، حسابات البنوك، ومدفوعات الموردين (B2B).</p>
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <button 
              onClick={() => setIsDebtsModalOpen(true)}
              className="bg-orange-50 border border-orange-200 hover:bg-orange-100 text-orange-700 px-4 py-2.5 rounded-xl flex items-center gap-2 transition shadow-sm font-bold"
            >
              <AlertCircle size={18} /> متابعة الديون
            </button>
            <button 
              onClick={handleExportCSV}
              className="bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-4 py-2.5 rounded-xl flex items-center gap-2 transition shadow-sm font-medium"
            >
              <Download size={18} /> تصدير إكسيل
            </button>
            <button 
              onClick={() => setIsShiftModalOpen(true)}
              className="bg-green-50 border border-green-200 hover:bg-green-100 text-green-700 px-4 py-2.5 rounded-xl flex items-center gap-2 transition shadow-sm font-bold"
            >
              <CheckCircle size={18} /> تقفيل الصندوق
            </button>
            <button 
              onClick={() => setIsReportModalOpen(true)}
              className="bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-4 py-2.5 rounded-xl flex items-center gap-2 transition shadow-sm font-medium"
            >
              <PieChart size={18} /> تقرير الأرباح والخسائر
            </button>
{branches.length > 0 && (
              <select 
                value={selectedBranch} 
                onChange={e => setSelectedBranch(e.target.value)}
                className="px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary text-sm font-bold text-gray-700"
              >
                <option value="all">المركز الرئيسي / كل الفروع</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            )}
            <button
              onClick={openTransactionModal}
              className="bg-primary hover:bg-primary-hover text-white px-5 py-2.5 rounded-xl flex items-center gap-2 transition shadow-lg shadow-red-500/20 font-medium"
            >
              <Plus size={20} /> تسجيل عملية مالية
            </button>
          </div>
        </div>

        {/* Financial KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-1 h-full bg-green-500"></div>
            <p className="text-sm text-gray-500 mb-2">إجمالي المقبوضات (المبيعات)</p>
            <h3 className="text-2xl font-bold text-gray-900">{totalIncome.toLocaleString()} <span className="text-xs text-gray-400">د.ج</span></h3>
            <p className="text-xs text-green-600 mt-2 flex items-center gap-1"><ArrowDownToLine size={12}/> سيولة فعلية محصلة</p>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-red-500"></div>
            <p className="text-sm text-gray-500 mb-2">المدفوعات والمصاريف</p>
            <h3 className="text-2xl font-bold text-gray-900">{totalExpense.toLocaleString()} <span className="text-xs text-gray-400">د.ج</span></h3>
            <p className="text-xs text-red-600 mt-2 flex items-center gap-1"><ArrowUpToLine size={12}/> موردين + تشغيل</p>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden bg-gray-50/50">
            <div className="absolute top-0 left-0 w-1 h-full bg-orange-400"></div>
            <p className="text-sm text-gray-500 mb-2">شيكات / قيد المراجعة</p>
            <h3 className="text-2xl font-bold text-gray-900">{pendingIncome.toLocaleString()} <span className="text-xs text-gray-400">د.ج</span></h3>
            <p className="text-xs text-orange-600 mt-2 flex items-center gap-1"><Clock size={12}/> مبالغ غير مؤكدة بنكياً</p>
          </div>

          <div className="bg-primary text-white p-5 rounded-2xl shadow-lg shadow-red-500/10 relative overflow-hidden flex flex-col justify-between">
            <div className="absolute left-[-20px] top-1/2 -translate-y-1/2 opacity-10"><Wallet size={120} /></div>
            <div>
              <p className="text-sm text-white/80 font-medium mb-1">الرصيد المتاح العام</p>
              <h3 className="text-3xl font-extrabold tracking-tight mb-4" dir="ltr">{netBalance.toLocaleString()} <span className="text-sm font-normal opacity-80">DZD</span></h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10px] font-medium border-t border-white/20 pt-3 relative z-10">
              <div>
                <span className="text-white/70 block mb-0.5">صندوق الوكالة (نقداً)</span>
                <span dir="ltr" className="font-bold">{cashBalance.toLocaleString()} DZD</span>
              </div>
              <div>
                <span className="text-white/70 block mb-0.5">البنك / بريدي موب</span>
                <span dir="ltr" className="font-bold">{(bankBalance + baridiBalance).toLocaleString()} DZD</span>
              </div>
            </div>
          </div>
        </div>

        {/* Transactions Ledger */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row justify-between gap-4 bg-gray-50/50 items-center">
            
            <div className="flex bg-white rounded-lg p-1 border border-gray-200 shadow-sm w-max">
              {["الكل", "دخل", "مصروف"].map(tab => (
                <button 
                  key={tab} onClick={() => setActiveTab(tab)}
                  className={`px-6 py-1.5 rounded-md text-sm font-medium transition ${
                    activeTab === tab ? "bg-primary/10 text-primary" : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-80">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="text" 
                placeholder="بحث برقم الحركة، التصنيف، المرجع..." 
                value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-4 pr-10 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-sm"
              />
            </div>
          </div>
          
          <div className="overflow-x-auto min-h-[400px]">
            <table className="w-full text-right">
              <thead className="bg-white text-gray-400 text-xs uppercase tracking-wider border-b border-gray-100">
                <tr>
                  <th className="px-6 py-4 font-semibold">رقم الحركة</th>
                  <th className="px-6 py-4 font-semibold">النوع والتصنيف</th>
                  <th className="px-6 py-4 font-semibold">المبلغ (د.ج)</th>
                  <th className="px-6 py-4 font-semibold">البنك / الخزينة</th>
                  <th className="px-6 py-4 font-semibold">المرجع والتفاصيل</th>
                  <th className="px-6 py-4 font-semibold">التاريخ</th>
                  <th className="px-6 py-4 font-semibold">المسؤول</th>
                  <th className="px-6 py-4 font-semibold text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-gray-500">لا توجد حركات مالية مطابقة للبحث.</td>
                  </tr>
                ) : (
                  filteredTransactions.map((trx, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/80 transition group">
                      <td className="px-6 py-4">
                        <span className="text-sm font-bold text-gray-800">{trx.id}</span>
                        <div className="flex items-center gap-1 mt-1">
                          {trx.status === "مؤكد" ? (
                            <span className="text-[10px] text-green-600 flex items-center gap-0.5"><CheckCircle size={10}/> معتمد</span>
                          ) : (
                            <span className="text-[10px] text-orange-500 flex items-center gap-0.5"><Clock size={10}/> قيد المراجعة</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold mb-1 ${
                          trx.type === 'دخل' ? 'text-green-700 bg-green-50' : 'text-red-700 bg-red-50'
                        }`}>
                          {trx.type}
                        </span>
                        <p className="text-xs font-medium text-gray-600">{trx.category}</p>
                      </td>
                      <td className="px-6 py-4 text-sm font-bold text-gray-900" dir="ltr">
                        {trx.type === 'دخل' ? '+' : '-'}{(parseFloat(trx.amount) || 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600 font-medium">{trx.method}</td>
                      <td className="px-6 py-4">
                        <span className="text-xs font-bold text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{trx.ref || 'بدون مرجع'}</span>
                        {trx.customerId && (
                          <div className="mt-1">
                            <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-bold">
                              {customers.find(c => c.id === trx.customerId)?.name || "عميل محذوف"}
                            </span>
                          </div>
                        )}
                        {trx.supplierName && (
                          <div className="mt-1">
                            <span className="text-[10px] bg-red-50 text-red-700 px-1.5 py-0.5 rounded font-bold">
                              {trx.supplierName}
                            </span>
                          </div>
                        )}
                        <p className="text-xs text-gray-400 mt-1 truncate max-w-[150px]" title={trx.notes}>{trx.notes}</p>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500 font-mono text-xs">{trx.date}</td>
                      <td className="px-6 py-4"><span className="px-2 py-1 bg-gray-100 text-gray-700 rounded-md text-xs font-bold whitespace-nowrap">👤 {trx.createdBy?.name || "مدير النظام"}</span></td>
                        <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => handleExportPDF(trx)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition" title="طباعة الإيصال">
                            <Printer size={16} />
                          </button>
                          <button onClick={() => handleDelete(trx.id)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition" title="حذف وإلغاء">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      
      {/* Hidden PDF DOM for Finance */}
      {pdfTrx && (
        <div id="pdf-finance-receipt" className="fixed top-0 left-0 -z-50 pointer-events-none w-[800px] opacity-100" dir="rtl">
          <div style={{ padding: '40px', fontFamily: 'sans-serif', color: '#1F2937', background: 'white', width: '800px', margin: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #1F2937', paddingBottom: '24px', marginBottom: '32px' }}>
              <div>
                <h1 style={{ fontSize: '24px', fontWeight: 'bold', color: '#1F2937', marginBottom: '8px' }}>
                  {pdfTrx.type === 'دخل' ? 'وصل استلام (Receipt)' : 'وصل دفع (Voucher)'}
                </h1>
                <p style={{ color: '#4B5563', fontFamily: 'monospace', fontWeight: 'bold', fontSize: '18px' }}>{pdfTrx.id}</p>
                <p style={{ color: '#6B7280' }}>{pdfTrx.date}</p>
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '40px' }}>
                <tbody>
                  <tr>
                    <td style={{ padding: '16px', borderBottom: '1px solid #E5E7EB', width: '30%', fontWeight: 'bold' }}>تم الإصدار بواسطة</td>
                    <td style={{ padding: '16px', borderBottom: '1px solid #E5E7EB', fontWeight: 'bold', color: '#1F2937' }}>{pdfTrx.createdBy?.name || 'غير محدد'}</td>
                  </tr>
                {pdfTrx.customerId && pdfTrx.type === 'دخل' && (
                  <tr>
                    <td style={{ padding: '12px 0', fontWeight: 'bold', color: '#4B5563', width: '25%' }}>استلمنا من السيد(ة):</td>
                    <td style={{ padding: '12px 0', fontWeight: 'bold', fontSize: '18px' }}>{customers.find(c => c.id === pdfTrx.customerId)?.name || "عميل عام"}</td>
                  </tr>
                )}
                {pdfTrx.supplierName && pdfTrx.type === 'مصروف' && (
                  <tr>
                    <td style={{ padding: '12px 0', fontWeight: 'bold', color: '#4B5563', width: '25%' }}>دفعنا للسيد / الشركة:</td>
                    <td style={{ padding: '12px 0', fontWeight: 'bold', fontSize: '18px' }}>{pdfTrx.supplierName}</td>
                  </tr>
                )}
                <tr>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: 'bold', color: '#4B5563' }}>المبلغ (DZD):</td>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: '900', fontSize: '20px' }} dir="ltr">{parseFloat(pdfTrx.amount).toLocaleString()} DZD</td>
                </tr>
                <tr>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: 'bold', color: '#4B5563' }}>التصنيف:</td>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: '500' }}>{pdfTrx.category}</td>
                </tr>
                <tr>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: 'bold', color: '#4B5563' }}>طريقة الدفع:</td>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: '500' }}>{pdfTrx.method}</td>
                </tr>
                <tr>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: 'bold', color: '#4B5563' }}>المرجع:</td>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontFamily: 'monospace', fontWeight: 'bold' }}>{pdfTrx.ref || '---'}</td>
                </tr>
                <tr>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: 'bold', color: '#4B5563' }}>ملاحظات / البيان:</td>
                  <td style={{ padding: '12px 0', borderTop: '1px solid #E5E7EB', fontWeight: '500' }}>{pdfTrx.notes}</td>
                </tr>
              </tbody>
            </table>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '60px', paddingTop: '20px', borderTop: '2px dashed #E5E7EB' }}>
              <div style={{ textAlign: 'center' }}>
                <p style={{ fontWeight: 'bold', color: '#4B5563', marginBottom: '40px' }}>توقيع العميل / المستلم</p>
                <div style={{ width: '150px', borderBottom: '1px solid #9CA3AF', margin: 'auto' }}></div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <p style={{ fontWeight: 'bold', color: '#4B5563', marginBottom: '40px' }}>ختم وتوقيع الوكالة</p>
                <div style={{ width: '150px', borderBottom: '1px solid #9CA3AF', margin: 'auto' }}></div>
              </div>
            </div>
            
            <p style={{ textAlign: 'center', marginTop: '40px', fontSize: '12px', color: '#9CA3AF' }}>
              تم إنشاء هذا الوصل عبر نظام النزلاء
            </p>
          </div>
        </div>
      )}

      </div>
      </main>
    </div>

      {/* New transaction modal (restored from commit 42f29a0, where it was last rendered) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div
            role="dialog" aria-modal="true" aria-labelledby="trx-modal-title"
            className="bg-white rounded-2xl shadow-2xl w-full max-w-xl p-0 relative overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="bg-gray-50 border-b border-gray-100 p-6">
              <h2 id="trx-modal-title" className="text-xl font-bold text-gray-900">تسجيل عملية مالية جديدة</h2>
              <p className="text-xs text-gray-500 mt-1">تأكد من إدخال المراجع الصحيحة لتسهيل المراجعة المحاسبية.</p>
            </div>

            <form onSubmit={handleSaveTransaction} className="p-6 space-y-5 overflow-y-auto">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="trx-type" className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">نوع الحركة</label>
                  <select
                    id="trx-type"
                    className="w-full px-4 py-2.5 text-gray-900 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-primary font-bold"
                    value={formData.type} onChange={e => handleTypeChange(e.target.value)}
                  >
                    <option value="دخل">دخل (مقبوضات من العملاء)</option>
                    <option value="مصروف">مصروف (مدفوعات ومصاريف)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="trx-category" className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">التصنيف المحاسبي</label>
                  <select
                    id="trx-category"
                    className="w-full px-4 py-2.5 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
                    value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})}
                  >
                    {formData.type === "دخل" ? (
                      <>
                        <option value="مبيعات طيران">مبيعات تذاكر طيران</option>
                        <option value="مبيعات فنادق">مبيعات فنادق سياحية</option>
                        <option value="برامج عمرة">برامج الحج والعمرة</option>
                        <option value="خدمات تأشيرة">خدمات تأشيرة وتأمين</option>
                        <option value="أخرى">إيرادات أخرى</option>
                      </>
                    ) : (
                      <>
                        <option value="مدفوعات للموردين">مدفوعات للموردين (BSP, الفنادق)</option>
                        <option value="مصاريف تشغيلية">مصاريف تشغيلية (إيجار، فواتير)</option>
                        <option value="رواتب وأجور">رواتب وأجور موظفين</option>
                        <option value="تسويق وإعلانات">تسويق وإعلانات (فيسبوك، انستغرام)</option>
                        <option value="أخرى">مصاريف أخرى</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {formData.type === "دخل" && (
                <div>
                  <label htmlFor="trx-customer" className="block text-xs font-bold mb-1 uppercase tracking-wider text-blue-700">ربط الحركة بعميل (اختياري)</label>
                  <select
                    id="trx-customer"
                    className="w-full px-4 py-2.5 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
                    value={formData.customerId} onChange={e => setFormData({...formData, customerId: e.target.value})}
                  >
                    <option value="">-- بدون ربط (حركة عامة) --</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name}{c.phone ? ` (${c.phone})` : ""}</option>
                    ))}
                  </select>
                </div>
              )}

              {formData.type === "مصروف" && (
                <div>
                  <label htmlFor="trx-supplier" className="block text-xs font-bold mb-1 uppercase tracking-wider text-red-700">جهة الصرف / المورد (اختياري)</label>
                  <input
                    id="trx-supplier" type="text" maxLength={200} placeholder="مثال: الخطوط السعودية، فندق التوحيد..."
                    className="w-full px-4 py-2.5 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
                    value={formData.supplierName} onChange={e => setFormData({...formData, supplierName: e.target.value})}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-gray-100 pt-4">
                <div>
                  <label htmlFor="trx-amount" className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">المبلغ (د.ج)</label>
                  <input
                    id="trx-amount" required type="number" min="0.01" step="0.01" inputMode="decimal"
                    className="w-full px-4 py-2.5 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary font-bold text-lg"
                    value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label htmlFor="trx-method" className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">الخزينة / الحساب البنكي</label>
                  <select
                    id="trx-method"
                    className="w-full px-4 py-2.5 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
                    value={formData.method} onChange={e => setFormData({...formData, method: e.target.value})}
                  >
                    <option value="Cash">صندوق الوكالة (نقداً)</option>
                    <option value="CIB">البنك - بطاقة CIB</option>
                    <option value="BaridiMob">بريد الجزائر - BaridiMob</option>
                    <option value="Bank Transfer">تحويل بنكي دولي / محلي</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="trx-ref" className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">رقم المرجع (رقم الحجز / الفاتورة)</label>
                  <input
                    id="trx-ref" type="text" maxLength={100} placeholder="B-1042 أو INV-2023" dir="ltr"
                    className="w-full px-4 py-2 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-primary font-mono text-sm"
                    value={formData.ref} onChange={e => setFormData({...formData, ref: e.target.value})}
                  />
                </div>
                <div>
                  <label htmlFor="trx-date" className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">تاريخ التنفيذ</label>
                  <input
                    id="trx-date" required type="date"
                    className="w-full px-4 py-2 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
                    value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="trx-notes" className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">ملاحظات إضافية</label>
                <input
                  id="trx-notes" type="text" required maxLength={1000} placeholder="بيان توضيحي للعملية..."
                  className="w-full px-4 py-2 text-gray-900 border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
                  value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})}
                />
              </div>

              <fieldset>
                <legend className="block text-xs font-bold text-gray-700 mb-1 uppercase tracking-wider">حالة الاعتماد</legend>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="status" value="مؤكد" checked={formData.status === "مؤكد"} onChange={() => setFormData({...formData, status: "مؤكد"})} className="text-primary focus:ring-primary" />
                    <span className="text-sm font-medium text-gray-800">مؤكد (محصل فعلياً)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="status" value="قيد المراجعة" checked={formData.status === "قيد المراجعة"} onChange={() => setFormData({...formData, status: "قيد المراجعة"})} className="text-primary focus:ring-primary" />
                    <span className="text-sm font-medium text-gray-800">شيك / انتظار تأكيد البنك</span>
                  </label>
                </div>
              </fieldset>

              {formError && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3">
                <button type="button" onClick={closeTransactionModal} className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 rounded-lg transition">إلغاء</button>
                <button type="submit" disabled={isSaving} className="px-5 py-2.5 text-sm font-medium text-white bg-primary hover:bg-primary-hover rounded-lg transition shadow-md shadow-red-500/30 flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed">
                  <CheckCircle size={16} /> {isSaving ? "جارٍ الحفظ..." : "ترحيل العملية"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

        {/* Daily Shift Modal */}
      {isShiftModalOpen && (
        <div style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }} className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm transition-opacity print:static print:bg-transparent print:block print:p-0">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:shadow-none print:overflow-visible">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between shrink-0 bg-gray-50 print:hidden">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><CheckCircle size={24} className="text-green-600 print:hidden"/> الصندوق اليومي (الوردية)</h2>
                <p className="text-sm text-gray-500 mt-1">تتبع وإغلاق الوردية الحالية.</p>
              </div>
              <button onClick={() => window.print()} className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-bold shadow-sm transition hover:bg-gray-50 flex items-center gap-2">
                <Printer size={16} /> طباعة التقرير
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6 print:overflow-visible print:p-0">
              
              {!currentShift ? (
                <div className="text-center py-10 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                  <h3 className="text-xl font-bold mb-4">ليس لديك وردية مفتوحة حالياً</h3>
                  <div className="max-w-xs mx-auto">
                    <label className="block text-sm font-bold text-gray-700 mb-2 text-right">المبلغ الافتتاحي في الدرج (د.ج)</label>
                    <input type="number" value={startingCash} onChange={(e) => setStartingCash(e.target.value)} className="w-full border p-3 rounded-lg mb-4 text-left font-mono" placeholder="0.00" />
                    <button onClick={handleOpenShift} className="w-full bg-primary text-white py-3 rounded-lg font-bold shadow hover:bg-primary-dark">
                      فتح وردية جديدة
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="bg-blue-50 border border-blue-100 rounded-lg p-5">
                    <h3 className="font-bold text-blue-800 text-lg mb-2">الوردية الحالية (مفتوحة)</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mt-4">
                      <div className="bg-white p-3 rounded shadow-sm border border-blue-50">
                        <span className="text-gray-500 block">وقت الفتح</span>
                        <span className="font-bold">{new Date(currentShift.openedAt).toLocaleString('ar-DZ')}</span>
                      </div>
                      <div className="bg-white p-3 rounded shadow-sm border border-blue-50">
                        <span className="text-gray-500 block">المبلغ الافتتاحي</span>
                        <span className="font-bold text-blue-600">{currentShift.startingCash} د.ج</span>
                      </div>
                      <div className="bg-white p-3 rounded shadow-sm border border-blue-50">
                        <span className="text-gray-500 block">إجمالي المقبوضات (كاش)</span>
                        <span className="font-bold text-green-600">
                          {currentShift.financeTransactions.filter((t:any) => t.type==='دخل' && (t.method==='Cash' || t.method==='كاش' || t.method==='نقداً')).reduce((sum:number, t:any)=>sum+t.amount, 0)} د.ج
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded shadow-sm border border-blue-50">
                        <span className="text-gray-500 block">إجمالي المصروفات (كاش)</span>
                        <span className="font-bold text-red-600">
                          {currentShift.financeTransactions.filter((t:any) => t.type==='مصروف' && (t.method==='Cash' || t.method==='كاش' || t.method==='نقداً')).reduce((sum:number, t:any)=>sum+t.amount, 0)} د.ج
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-lg p-5 border border-gray-200">
                    <h3 className="font-bold text-gray-800 mb-4">إغلاق الوردية</h3>
                    <div className="flex gap-4 items-end">
                      <div className="flex-1">
                        <label className="block text-sm font-bold text-gray-700 mb-2">المبلغ الفعلي في الدرج (د.ج)</label>
                        <input type="number" value={actualEndingCash} onChange={(e) => setActualEndingCash(e.target.value)} className="w-full border p-3 rounded-lg font-mono text-left" placeholder="أدخل المبلغ الذي قمت بعدّه" />
                      </div>
                      <button onClick={handleCloseShift} className="px-6 py-3 bg-red-600 text-white rounded-lg font-bold shadow hover:bg-red-700">
                        إغلاق واعتماد الوردية
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-gray-800 mb-3">حركات الوردية الحالية</h3>
                    <table className="w-full text-sm text-right border-collapse">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="p-2 border border-gray-200">رقم الحركة</th>
                          <th className="p-2 border border-gray-200">النوع</th>
                          <th className="p-2 border border-gray-200">المبلغ</th>
                          <th className="p-2 border border-gray-200">طريقة الدفع</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentShift.financeTransactions.map((t:any) => (
                          <tr key={t.id} className="border-b border-gray-100">
                            <td className="p-2">{t.id}</td>
                            <td className="p-2 font-bold whitespace-nowrap"><span className={t.type==='دخل'?'text-green-600':'text-red-600'}>{t.type}</span></td>
                            <td className="p-2">{t.amount}</td>
                            <td className="p-2">{t.method}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {shiftsHistory.length > 0 && (
                <div className="mt-8 pt-8 border-t border-gray-200 print:hidden">
                  <h3 className="font-bold text-gray-800 mb-4 text-lg">سجل الورديات السابقة</h3>
                  <table className="w-full text-sm text-right border-collapse">
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="p-3 border border-gray-200">المسؤول</th>
                        <th className="p-3 border border-gray-200">وقت الفتح</th>
                        <th className="p-3 border border-gray-200">وقت الإغلاق</th>
                        <th className="p-3 border border-gray-200">المبلغ المتوقع</th>
                        <th className="p-3 border border-gray-200">المبلغ الفعلي</th>
                        <th className="p-3 border border-gray-200">الفارق (العجز/الفائض)</th>
                        <th className="p-3 border border-gray-200">الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shiftsHistory.map((s:any) => (
                        <tr key={s.id} className="border-b border-gray-100">
                          <td className="p-3 font-bold">{s.user?.name}</td>
                          <td className="p-3 whitespace-nowrap">{new Date(s.openedAt).toLocaleString('ar-DZ')}</td>
                          <td className="p-3 whitespace-nowrap">{s.closedAt ? new Date(s.closedAt).toLocaleString('ar-DZ') : '-'}</td>
                          <td className="p-3 font-mono">{s.expectedEndingCash ?? '-'}</td>
                          <td className="p-3 font-mono">{s.actualEndingCash ?? '-'}</td>
                          <td className="p-3 font-mono font-bold" dir="ltr">
                            {s.discrepancy !== null ? (
                              <span className={s.discrepancy < 0 ? "text-red-600" : (s.discrepancy > 0 ? "text-green-600" : "")}>
                                {s.discrepancy > 0 ? '+' : ''}{s.discrepancy}
                              </span>
                            ) : '-'}
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-1 rounded text-xs font-bold ${s.status === 'OPEN' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                              {s.status === 'OPEN' ? 'مفتوحة' : 'مغلقة'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            </div>
            <div className="p-4 border-t border-gray-100 flex justify-end shrink-0 bg-white print:hidden">
              <button onClick={() => setIsShiftModalOpen(false)} className="px-6 py-2 bg-gray-100 text-gray-700 font-semibold rounded-lg shadow-sm transition hover:bg-gray-200">
                إغلاق النافذة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Debts Tracking Modal */}
      {isDebtsModalOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm print:hidden">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl p-0 relative overflow-hidden flex flex-col max-h-[90vh]">
          <div className="bg-orange-50 border-b border-orange-100 p-6 flex justify-between items-center shrink-0">
            <div>
              <h2 className="text-xl font-bold text-orange-900 flex items-center gap-2"><AlertCircle size={20}/> متابعة الديون والأقساط</h2>
              <p className="text-xs text-orange-700 mt-1">العملاء الذين لديهم مبالغ متبقية (ديون غير مسددة) من برامج العمرة.</p>
            </div>
          </div>
          
          <div className="p-0 overflow-y-auto">
            {(() => {
              const customerDebts = customers.map(c => {
                let totalRequired = 0;
                packages.forEach(pkg => {
                  // Find ALL pilgrims linked to this customer (themselves or family)
                  const customerPilgrims = pkg.pilgrims?.filter((p: any) => p.id === c.id || p.linkedCustomerId === c.id) || [];
                  customerPilgrims.forEach((p: any) => {
                    totalRequired += (pkg.prices?.[p.roomType] || 0);
                  });
                });
                const totalPaid = transactions.filter(t => t.customerId === c.id && t.type === "دخل").reduce((sum, t) => sum + parseFloat(t.amount), 0);
                return { ...c, totalRequired, totalPaid, debt: totalRequired - totalPaid };
              }).filter(c => c.debt > 0).sort((a, b) => b.debt - a.debt);

              return (
                <table className="w-full text-right text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                    <tr>
                      <th className="px-6 py-4 font-bold text-gray-700">اسم العميل (صاحب الحجز)</th>
                      <th className="px-6 py-4 font-bold text-gray-700">الهاتف</th>
                      <th className="px-6 py-4 font-bold text-gray-700 text-center">المطلوب سداده</th>
                      <th className="px-6 py-4 font-bold text-green-700 text-center">المدفوع</th>
                      <th className="px-6 py-4 font-bold text-red-600 text-center">الديون المتبقية</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {customerDebts.length === 0 ? (
                      <tr><td colSpan={5} className="px-6 py-10 text-center text-gray-500 font-bold">لا يوجد ديون مسجلة. جميع العملاء قاموا بتسديد مستحقاتهم بالكامل. 🎉</td></tr>
                    ) : (
                      customerDebts.map((c, idx) => (
                        <tr key={idx} className="hover:bg-orange-50/50 transition">
                          <td className="px-6 py-4 font-bold text-gray-900">{c.name}</td>
                          <td className="px-6 py-4 text-gray-500 font-mono" dir="ltr">{c.phone || "---"}</td>
                          <td className="px-6 py-4 text-center font-bold text-gray-600" dir="ltr">{c.totalRequired.toLocaleString()}</td>
                          <td className="px-6 py-4 text-center font-bold text-green-600" dir="ltr">{c.totalPaid.toLocaleString()}</td>
                          <td className="px-6 py-4 text-center font-black text-red-600 bg-red-50/30" dir="ltr">{c.debt.toLocaleString()} DZD</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              );
            })()}
          </div>
          <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end shrink-0">
            <button onClick={() => setIsDebtsModalOpen(false)} className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 rounded-lg transition">إغلاق</button>
          </div>
        </div>
      </div>
    )}

    {/* Receipt/Voucher Print Layout */}
    {selectedTrxForPrint && (
      <div className="hidden print:block p-8 bg-white" dir="rtl">
        <div className="flex justify-between items-start border-b-2 border-gray-800 pb-6 mb-8">
          <div className="flex items-center gap-4">
            {(() => {
              const s = JSON.parse(localStorage.getItem("elnouzalaa_settings") || "{}");
              if (s.logo) return <img src={s.logo} alt="Logo" className="w-20 h-20 object-contain" />;
              return null;
            })()}
            <div>
              <h1 className="text-3xl font-black text-gray-900 mb-2">
                {(() => {
                  const s = JSON.parse(localStorage.getItem("elnouzalaa_settings") || "{}");
                  return s.agencyName || "وكالة النزلاء للسياحة والسفر";
                })()}
              </h1>
              <p className="text-gray-600 font-medium">
                {(() => {
                  const s = JSON.parse(localStorage.getItem("elnouzalaa_settings") || "{}");
                  return s.address ? `${s.address} - الهاتف: ${s.phone || ""}` : `الجزائر العاصمة - الهاتف: ${s.phone || "0555000000"}`;
                })()}
              </p>
            </div>
          </div>
          <div className="text-left">
            <h2 className="text-2xl font-bold text-gray-800 mb-2">{selectedTrxForPrint.type === 'دخل' ? 'وصل استلام (Receipt)' : 'سند صرف (Voucher)'}</h2>
            <p className="text-gray-600 font-mono font-bold text-lg">{selectedTrxForPrint.id}</p>
            <p className="text-gray-500">{selectedTrxForPrint.date}</p>
          </div>
        </div>

        <div className="mb-10">
          <table className="w-full border-collapse">
                <tbody>
                  <tr>
                    <td className="py-3 border-b border-gray-200 w-1/3 font-bold text-gray-700">تم الإصدار بواسطة</td>
                    <td className="py-3 border-b border-gray-200 font-bold text-gray-900">{selectedTrxForPrint.createdBy?.name || 'غير محدد'}</td>
                  </tr>
              {selectedTrxForPrint.customerId && selectedTrxForPrint.type === 'دخل' && (
                <tr>
                  <td className="py-3 font-bold text-gray-700 w-1/4">العميل / المستفيد:</td>
                  <td className="py-3 font-bold text-lg">{customers.find(c => c.id === selectedTrxForPrint.customerId)?.name || "عميل محذوف"}</td>
                </tr>
              )}
              {selectedTrxForPrint.supplierName && selectedTrxForPrint.type === 'مصروف' && (
                <tr>
                  <td className="py-3 font-bold text-gray-700 w-1/4">جهة الصرف / المورد:</td>
                  <td className="py-3 font-bold text-lg">{selectedTrxForPrint.supplierName}</td>
                </tr>
              )}
              <tr>
                <td className="py-3 border-t border-gray-200 font-bold text-gray-700 w-1/4">المبلغ (أرقام):</td>
                <td className="py-3 border-t border-gray-200 font-black text-xl" dir="ltr">{parseFloat(selectedTrxForPrint.amount).toLocaleString()} DZD</td>
              </tr>
              <tr>
                <td className="py-3 border-t border-gray-200 font-bold text-gray-700">التصنيف:</td>
                <td className="py-3 border-t border-gray-200 font-medium">{selectedTrxForPrint.category}</td>
              </tr>
              <tr>
                <td className="py-3 border-t border-gray-200 font-bold text-gray-700">طريقة الدفع:</td>
                <td className="py-3 border-t border-gray-200 font-medium">{selectedTrxForPrint.method}</td>
              </tr>
              <tr>
                <td className="py-3 border-t border-gray-200 font-bold text-gray-700">المرجع:</td>
                <td className="py-3 border-t border-gray-200 font-mono font-bold">{selectedTrxForPrint.ref || '---'}</td>
              </tr>
              <tr>
                <td className="py-3 border-t border-gray-200 font-bold text-gray-700">البيان / التفاصيل:</td>
                <td className="py-3 border-t border-gray-200 font-medium">{selectedTrxForPrint.notes}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex justify-between px-16 mt-20 text-center font-bold">
          <div>
            <p className="mb-10">توقيع المستلم / العميل</p>
            <p>.............................</p>
          </div>
          <div>
            <p className="mb-10">ختم وتوقيع الوكالة</p>
            <p>.............................</p>
          </div>
        </div>
        
        <div className="mt-8 pt-4 border-t border-gray-200 text-center text-xs text-gray-500 font-mono">
          {(() => {
            const s = JSON.parse(localStorage.getItem("elnouzalaa_settings") || "{}");
            return s.rcNumber && s.nifNumber ? `RC: ${s.rcNumber} | NIF: ${s.nifNumber}` : "";
          })()}
        </div>
      </div>
    )}
    </>
  );
}


