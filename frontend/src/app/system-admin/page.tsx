"use client";

import { useState, useEffect } from 'react';
import { Navbar } from '@/components/Navbar';
import { Sidebar } from '@/components/Sidebar';
import { Settings, CheckCircle, XCircle, Activity, Building, LogIn, CalendarDays, Trash2, DollarSign, Users, Plane, Briefcase, FileText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';

export default function SystemAdminPage() {
  const router = useRouter();
  const [agencies, setAgencies] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [newAnnouncement, setNewAnnouncement] = useState({ title: '', content: '', type: 'info' });
  const [isMounted, setIsMounted] = useState(false);
  const [userRole, setUserRole] = useState("employee");

  useEffect(() => {
    setIsMounted(true);
    const u = localStorage.getItem("user");
    if(u) {
      const parsed = JSON.parse(u);
      if (!parsed.isSystemAdmin) {
        router.push('/');
        return;
      }
      setUserRole(parsed.role);
    } else {
      router.push('/login');
      return;
    }
    fetchAgencies();
    fetchAnnouncements();
    fetchPlans();
    fetchInvoices();
  }, []);

  const fetchInvoices = async () => {
    try {
      const res = await apiFetch('http://localhost:4000/system-admin/invoices');
      if (res.ok) {
        const data = await res.json();
        setInvoices(Array.isArray(data) ? data : []);
      }
    } catch (err) { console.error(err); }
  };

  const fetchPlans = async () => {
    try {
      const res = await apiFetch('http://localhost:4000/system-admin/plans');
      if (res.ok) {
        const data = await res.json();
        setPlans(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAnnouncements = async () => {
    try {
      const res = await apiFetch('http://localhost:4000/system-admin/announcements');
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAgencies = async () => {
    try {
      const res = await apiFetch('http://localhost:4000/system-admin/agencies');
      if (res.ok) {
        const data = await res.json();
        setAgencies(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const toggleStatus = async (id: string, currentStatus: boolean) => {
    try {
      await apiFetch(`http://localhost:4000/system-admin/agencies/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !currentStatus })
      });
      fetchAgencies();
    } catch (err) {
      console.error(err);
    }
  };

  const updatePlan = async (id: string, plan: string) => {
    try {
      await apiFetch(`http://localhost:4000/system-admin/agencies/${id}/plan`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan })
      });
      fetchAgencies();
    } catch (err) {
      console.error(err);
    }
  };

  const updateSubscriptionEnd = async (id: string, dateStr: string) => {
    try {
      await apiFetch(`http://localhost:4000/system-admin/agencies/${id}/subscription`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscriptionEnd: dateStr || null })
      });
      fetchAgencies();
    } catch (err) {
      console.error(err);
    }
  };

  const handleImpersonate = async (id: string) => {
    try {
      const res = await apiFetch(`http://localhost:4000/system-admin/agencies/${id}/impersonate`, {
        method: 'POST'
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem("original_token", localStorage.getItem("token") || "");
        localStorage.setItem("original_user", localStorage.getItem("user") || "");
        localStorage.setItem("token", data.access_token);
        localStorage.setItem("user", JSON.stringify(data.user));
        window.location.href = "/";
      } else {
        alert("لا يمكن الدخول لهذه الوكالة، قد لا يكون لها مدير!");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (window.confirm(`هل أنت متأكد من حذف وكالة "${name}" نهائياً؟ هذا الإجراء لا يمكن التراجع عنه وسيحذف جميع البيانات المتعلقة بها!`)) {
      try {
        const res = await apiFetch(`http://localhost:4000/system-admin/agencies/${id}`, {
          method: 'DELETE'
        });
          if (res.status === 403) {
            alert("غير مصرح لك بإجراء هذه العملية. الصلاحية لمدير النظام فقط.");
            return;
          }
        fetchAgencies();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnouncement.title || !newAnnouncement.content) return;
    try {
      await apiFetch('http://localhost:4000/system-admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAnnouncement)
      });
      setNewAnnouncement({ title: '', content: '', type: 'info' });
      fetchAnnouncements();
    } catch (err) { console.error(err); }
  };

  const handleToggleAnnouncement = async (id: string, currentStatus: boolean) => {
    try {
      await apiFetch(`http://localhost:4000/system-admin/announcements/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !currentStatus })
      });
      fetchAnnouncements();
    } catch (err) { console.error(err); }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذا الإعلان؟')) {
      try {
        const res = await apiFetch(`http://localhost:4000/system-admin/announcements/${id}`, { method: 'DELETE' });
          if (res.status === 403) {
            alert("غير مصرح لك بإجراء هذه العملية. الصلاحية لمدير النظام فقط.");
            return;
          }
        fetchAnnouncements();
      } catch (err) { console.error(err); }
    }
  };

  const handleIssueInvoice = async (agencyId: string, planName: string, price: number) => {
    const dueDateStr = prompt('أدخل تاريخ الاستحقاق (YYYY-MM-DD)', new Date().toISOString().split('T')[0]);
    if (!dueDateStr) return;
    try {
      await apiFetch('http://localhost:4000/system-admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agencyId, planName, amount: price, dueDate: dueDateStr })
      });
      fetchInvoices();
      alert('تم إصدار الفاتورة بنجاح!');
    } catch (err) { console.error(err); }
  };

  const handleUpdateInvoiceStatus = async (id: string, status: string) => {
    try {
      await apiFetch(`http://localhost:4000/system-admin/invoices/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      fetchInvoices();
    } catch (err) { console.error(err); }
  };

  // Calculate MRR (Monthly Recurring Revenue)
  const calculateMRR = () => {
    let mrr = 0;
    agencies.filter(a => a.isActive).forEach(a => {
      const p = plans.find(plan => plan.name === a.plan);
      if (p) mrr += p.price;
    });
    return mrr;
  };

  if (!isMounted) return null;

  return (
    <div className="min-h-screen bg-gray-50 flex" dir="rtl">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto">
          <Navbar />

          <div className="flex items-center justify-between mb-8 mt-6">
            <div>
              <h1 className="text-3xl font-black text-gray-900 mb-2 flex items-center gap-3">
                <Settings className="text-primary" size={32} />
                إدارة النظام والوكالات
              </h1>
              <p className="text-gray-500">لوحة تحكم خاصة بمالك المنصة لإدارة اشتراكات وحالة جميع الوكالات.</p>
            </div>
            <div>
              <a href="/system-admin/lookups" className="bg-white border border-gray-200 text-gray-700 hover:text-primary hover:border-primary font-bold px-6 py-3 rounded-xl transition shadow-sm block text-center">
                إدارة البيانات المرجعية
              </a>
            </div>
            
            <div className="flex gap-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div className="bg-yellow-50 p-3 rounded-lg text-yellow-600">
                  <DollarSign size={24} />
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-bold">الدخل الشهري المتوقع (MRR)</p>
                  <p className="text-xl font-black text-gray-900">{calculateMRR()} د.ج</p>
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div className="bg-blue-50 p-3 rounded-lg text-blue-600">
                  <Building size={24} />
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-bold">إجمالي الوكالات</p>
                  <p className="text-xl font-black text-gray-900">{agencies.length}</p>
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
                <div className="bg-green-50 p-3 rounded-lg text-green-600">
                  <Activity size={24} />
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-bold">الوكالات النشطة</p>
                  <p className="text-xl font-black text-gray-900">{agencies.filter(a => a.isActive).length}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <table className="w-full text-right">
              <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 font-bold text-sm">
                <tr>
                  <th className="p-4">اسم الوكالة</th>
                  <th className="p-4">النطاق</th>
                  <th className="p-4 text-center">الإحصائيات (Usage)</th>
                  <th className="p-4 text-center">الاشتراك</th>
                  <th className="p-4 text-center">الحالة</th>
                  <th className="p-4 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {agencies.map((agency) => (
                  <tr key={agency.id} className="hover:bg-gray-50/50 transition">
                    <td className="p-4">
                      <div className="font-bold text-gray-900">{agency.settings?.agencyName || agency.name}</div>
                      <div className="text-xs text-gray-500">{agency.users?.[0]?.email || 'بدون مدير'}</div>
                    </td>
                    <td className="p-4">
                      <span className="text-sm font-bold text-gray-600 bg-gray-100 px-3 py-1 rounded-lg">
                        {agency.subdomain}.elnouzalaa.com
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col gap-2 text-xs text-gray-600">
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-1 rounded w-full" title="عدد الموظفين">
                            <Users size={12} /> {agency._count?.users || 0} موظف
                          </div>
                          <div className="flex items-center gap-1 bg-purple-50 text-purple-700 px-2 py-1 rounded w-full" title="برامج العمرة">
                            <Plane size={12} /> {agency._count?.umrahPackages || 0} برنامج
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 bg-orange-50 text-orange-700 px-2 py-1 rounded w-full" title="عدد الحجوزات">
                            <Briefcase size={12} /> {agency._count?.generalBookings || 0} حجز
                          </div>
                          <div className="flex items-center gap-1 bg-teal-50 text-teal-700 px-2 py-1 rounded w-full" title="عدد العملاء">
                            <Activity size={12} /> {agency._count?.customers || 0} عميل
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-center space-y-2">
                      <select 
                        value={agency.plan}
                        onChange={(e) => updatePlan(agency.id, e.target.value)}
                        className="bg-white border border-gray-200 text-sm font-bold rounded-lg px-3 py-1.5 focus:outline-none focus:border-primary block w-full"
                      >
                        {plans.map(p => (
                          <option key={p.id} value={p.name}>{p.displayName} ({p.price} د.ج)</option>
                        ))}
                      </select>
                      <div className="relative">
                        <CalendarDays className="absolute right-3 top-2 text-gray-400" size={16} />
                        <input 
                          type="date"
                          value={agency.subscriptionEnd ? agency.subscriptionEnd.split('T')[0] : ''}
                          onChange={(e) => updateSubscriptionEnd(agency.id, e.target.value)}
                          className="bg-gray-50 border border-gray-200 text-sm rounded-lg pl-3 pr-10 py-1.5 focus:outline-none focus:border-primary w-full text-left"
                          title="تاريخ انتهاء الاشتراك"
                        />
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${agency.isActive ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                        {agency.isActive ? <CheckCircle size={14} /> : <XCircle size={14} />}
                        {agency.isActive ? 'نشط' : 'موقوف'}
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button 
                          onClick={() => toggleStatus(agency.id, agency.isActive)}
                          className={`px-3 py-2 rounded-lg text-xs font-bold transition ${agency.isActive ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-600 hover:bg-green-100'}`}
                        >
                          {agency.isActive ? 'إيقاف' : 'تفعيل'}
                        </button>
                        <button 
                          onClick={() => handleImpersonate(agency.id)}
                          className="px-3 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                        >
                          <LogIn size={14} /> دخول
                        </button>
                        <button 
                          onClick={() => {
                            const plan = plans.find(p => p.name === agency.plan);
                            handleIssueInvoice(agency.id, agency.plan, plan ? plan.price : 0);
                          }}
                          className="px-3 py-2 bg-yellow-50 text-yellow-600 hover:bg-yellow-100 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                          title="إصدار فاتورة للاشتراك"
                        >
                          <FileText size={14} /> فاتورة
                        </button>
                        <button 
                          onClick={() => handleDelete(agency.id, agency.settings?.agencyName || agency.name)}
                          className="px-3 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                          title="حذف الوكالة نهائياً"
                        >
                          <Trash2 size={14} /> حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {agencies.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-500">لا توجد وكالات مسجلة بعد.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Announcements Section */}
          <div className="mt-12 mb-6">
            <h2 className="text-2xl font-black text-gray-900 mb-2 flex items-center gap-3">
              الإعلانات العامة (Announcements)
            </h2>
            <p className="text-gray-500">رسائل وتنبيهات تظهر في لوحة تحكم جميع الوكالات فوراً.</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-12">
            <div className="lg:col-span-1 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
              <h3 className="font-bold text-gray-900 mb-4">إضافة إعلان جديد</h3>
              <form onSubmit={handleCreateAnnouncement} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">عنوان الإعلان</label>
                  <input type="text" required value={newAnnouncement.title} onChange={e => setNewAnnouncement({...newAnnouncement, title: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" placeholder="مثال: تحديث جديد للنظام..." />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">محتوى الإعلان</label>
                  <textarea required value={newAnnouncement.content} onChange={e => setNewAnnouncement({...newAnnouncement, content: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm h-24 resize-none focus:outline-none focus:border-primary" placeholder="تفاصيل الإعلان..."></textarea>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">نوع التنبيه</label>
                  <select value={newAnnouncement.type} onChange={e => setNewAnnouncement({...newAnnouncement, type: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                    <option value="info">معلومة (Info)</option>
                    <option value="success">تحديث/نجاح (Success)</option>
                    <option value="warning">تحذير هام (Warning)</option>
                  </select>
                </div>
                <button type="submit" className="w-full bg-primary hover:bg-primary-dark text-white rounded-lg px-4 py-2 text-sm font-bold transition">نشر الإعلان الآن</button>
              </form>
            </div>
            
            <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <table className="w-full text-right">
                <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 font-bold text-xs">
                  <tr>
                    <th className="p-4">الإعلان</th>
                    <th className="p-4 text-center">النوع</th>
                    <th className="p-4 text-center">الحالة</th>
                    <th className="p-4 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {announcements.map((ann) => (
                    <tr key={ann.id} className="hover:bg-gray-50/50 transition">
                      <td className="p-4">
                        <div className="font-bold text-gray-900 text-sm">{ann.title}</div>
                        <div className="text-xs text-gray-500 mt-1 max-w-xs truncate">{ann.content}</div>
                        <div className="text-[10px] text-gray-400 mt-1">{new Date(ann.createdAt).toLocaleString('ar-DZ')}</div>
                      </td>
                      <td className="p-4 text-center">
                        <span className={`text-xs font-bold px-2 py-1 rounded ${ann.type === 'warning' ? 'bg-orange-50 text-orange-600' : ann.type === 'success' ? 'bg-green-50 text-green-600' : 'bg-blue-50 text-blue-600'}`}>
                          {ann.type}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <span className={`text-xs font-bold px-2 py-1 rounded-full ${ann.isActive ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                          {ann.isActive ? 'معروض للوكالات' : 'مخفي'}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => handleToggleAnnouncement(ann.id, ann.isActive)} className="text-xs font-bold text-gray-600 hover:text-primary transition bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg">
                            {ann.isActive ? 'إخفاء' : 'عرض'}
                          </button>
                          <button onClick={() => handleDeleteAnnouncement(ann.id)} className="text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 p-1.5 rounded-lg transition">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {announcements.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-gray-500">لا توجد إعلانات سابقة.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Invoices Section */}
          <div className="mt-12 mb-6">
            <h2 className="text-2xl font-black text-gray-900 mb-2 flex items-center gap-3">
              فواتير الوكالات (Invoices)
            </h2>
            <p className="text-gray-500">متابعة الفواتير المصدرة لكل وكالة وحالات الدفع.</p>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-12">
            <table className="w-full text-right">
              <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 font-bold text-xs">
                <tr>
                  <th className="p-4">رقم الفاتورة</th>
                  <th className="p-4">الوكالة</th>
                  <th className="p-4 text-center">المبلغ</th>
                  <th className="p-4 text-center">الباقة</th>
                  <th className="p-4 text-center">تاريخ الاستحقاق</th>
                  <th className="p-4 text-center">الحالة</th>
                  <th className="p-4 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-gray-50/50 transition">
                    <td className="p-4 font-mono text-xs text-gray-500">#{inv.id.split('-')[0]}</td>
                    <td className="p-4">
                      <div className="font-bold text-gray-900 text-sm">{inv.agency?.settings?.agencyName || inv.agency?.name}</div>
                    </td>
                    <td className="p-4 text-center font-black text-gray-900">{inv.amount} د.ج</td>
                    <td className="p-4 text-center text-xs">{inv.planName}</td>
                    <td className="p-4 text-center text-xs text-gray-600">{new Date(inv.dueDate).toLocaleDateString('ar-DZ')}</td>
                    <td className="p-4 text-center">
                      <span className={`text-xs font-bold px-3 py-1 rounded-full ${inv.status === 'paid' ? 'bg-green-50 text-green-600' : inv.status === 'cancelled' ? 'bg-red-50 text-red-600' : 'bg-orange-50 text-orange-600'}`}>
                        {inv.status === 'paid' ? 'مدفوعة' : inv.status === 'cancelled' ? 'ملغاة' : 'غير مدفوعة'}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      {inv.status !== 'paid' && (
                        <button onClick={() => handleUpdateInvoiceStatus(inv.id, 'paid')} className="text-xs font-bold text-green-600 hover:text-white transition bg-green-50 hover:bg-green-600 px-3 py-1.5 rounded-lg">
                          تأكيد الدفع
                        </button>
                      )}
                      {inv.status !== 'cancelled' && inv.status !== 'paid' && (
                        <button onClick={() => handleUpdateInvoiceStatus(inv.id, 'cancelled')} className="text-xs font-bold text-red-600 hover:text-white transition bg-red-50 hover:bg-red-600 px-3 py-1.5 rounded-lg mr-2">
                          إلغاء
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-gray-500">لا توجد فواتير مصدرة بعد.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Subscription Plans Section */}
          <div className="mt-12 mb-6">
            <h2 className="text-2xl font-black text-gray-900 mb-2 flex items-center gap-3">
              إدارة باقات الاشتراك (Subscription Plans)
            </h2>
            <p className="text-gray-500">تعديل أسعار وحدود كل باقة. هذه التغييرات ستؤثر على الوكالات الجديدة والمجددة.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            {plans.map(plan => (
              <div key={plan.id} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 relative">
                {plan.name === 'pro' && <div className="absolute top-0 right-1/2 translate-x-1/2 -translate-y-1/2 bg-primary text-white text-[10px] font-bold px-3 py-1 rounded-full">الأكثر طلباً</div>}
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-bold text-lg text-gray-900">{plan.displayName}</h3>
                  <div className="text-gray-500 text-sm bg-gray-100 px-2 py-1 rounded">{plan.name}</div>
                </div>
                
                <div className="mb-6">
                  <span className="text-3xl font-black text-gray-900">{plan.price} د.ج</span>
                  <span className="text-gray-500 text-sm"> / شهرياً</span>
                </div>

                <div className="space-y-4 mb-6">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">السعر الشهري (د.ج)</label>
                    <input type="number" value={plan.price} onChange={e => {
                      const newPlans = [...plans];
                      const idx = newPlans.findIndex(p => p.id === plan.id);
                      newPlans[idx].price = parseFloat(e.target.value) || 0;
                      setPlans(newPlans);
                    }} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">الحد الأقصى للفروع</label>
                      <input type="number" value={plan.maxBranches} onChange={e => {
                        const newPlans = [...plans];
                        const idx = newPlans.findIndex(p => p.id === plan.id);
                        newPlans[idx].maxBranches = parseInt(e.target.value) || 1;
                        setPlans(newPlans);
                      }} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">الحد الأقصى للموظفين</label>
                      <input type="number" value={plan.maxEmployees} onChange={e => {
                        const newPlans = [...plans];
                        const idx = newPlans.findIndex(p => p.id === plan.id);
                        newPlans[idx].maxEmployees = parseInt(e.target.value) || 1;
                        setPlans(newPlans);
                      }} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                    </div>
                  </div>
                </div>

                <button onClick={async () => {
                  try {
                    const res = await apiFetch(`http://localhost:4000/system-admin/plans/${plan.id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(plan)
                    });
                    if (res.ok) alert('تم حفظ التعديلات بنجاح!');
                  } catch (err) { console.error(err); }
                }} className="w-full bg-gray-900 hover:bg-black text-white rounded-lg px-4 py-2 text-sm font-bold transition">
                  حفظ التعديلات
                </button>
              </div>
            ))}
          </div>

        </div>
      </main>
    </div>
  );
}
