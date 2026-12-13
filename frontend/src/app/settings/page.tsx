"use client";
import { apiFetch, apiErrorMessage } from "@/lib/api";

import { useState, useEffect, useRef } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Navbar } from "@/components/Navbar";
import { Save, Building2, Phone, MapPin, Mail, Target, Image as ImageIcon, Plus, Trash2, Edit2, CheckCircle2, UserPlus, Users , Settings, CreditCard, MessageSquare, FileText } from 'lucide-react';
import { API_URL } from "@/lib/config";
import { SecureImage } from "@/components/SecureImage";
import { uploadFile } from "@/lib/files";

export default function SettingsPage() {
  const [isMounted, setIsMounted] = useState(false);
  const [showToast, setShowToast] = useState("");
  // The logo is uploaded when chosen; its id is saved with the settings.
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [activeTab, setActiveTab] = useState("general"); // general, branches, users
  
  const [settings, setSettings] = useState({
    agencyName: "", phone: "", email: "", address: "", rcNumber: "", nifNumber: "", monthlyTarget: "5000000", currency: "DZD", logoFileId: "",
    bankName: "", rib: "", taxRate: "0", facebookUrl: "", instagramUrl: "", whatsappNumber: "", workingHours: "", cancellationPolicy: "", bookingTerms: ""
  });

  const [branches, setBranches] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
    const [activities, setActivities] = useState<any[]>([]);

  // Branch Form
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [branchForm, setBranchForm] = useState({ id: "", name: "", address: "", phone: "" });

  // User Form
  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState({ id: "", name: "", email: "", password: "", role: "employee", branchId: "" });

  useEffect(() => {
    setIsMounted(true);
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [sRes, bRes, uRes, aRes] = await Promise.all([
          apiFetch(`${API_URL}/settings`),
          apiFetch(`${API_URL}/settings/branches`),
          apiFetch(`${API_URL}/settings/users`),
          apiFetch(`${API_URL}/activity`)
        ]);
      const s = await sRes.json();
      const b = await bRes.json();
      const u = await uRes.json();
        const act = await aRes.json();

      if (s) {
        setSettings({
            agencyName: s.agencyName || "", phone: s.phone || "", email: s.email || "", address: s.address || "",
            rcNumber: s.rc || "", nifNumber: s.nif || "", monthlyTarget: s.monthlyTarget?.toString() || "5000000",
            currency: s.currency || "DZD", logoFileId: s.logoFileId || "",
            bankName: s.bankName || "", rib: s.rib || "", taxRate: s.taxRate?.toString() || "0",
            facebookUrl: s.facebookUrl || "", instagramUrl: s.instagramUrl || "", whatsappNumber: s.whatsappNumber || "",
            workingHours: s.workingHours || "", cancellationPolicy: s.cancellationPolicy || "", bookingTerms: s.bookingTerms || ""
          });
      }
      setBranches(b || []);
      setUsers(u || []);
        setActivities(Array.isArray(act) ? act : []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`${API_URL}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            agencyName: settings.agencyName, phone: settings.phone, email: settings.email, address: settings.address,
            rc: settings.rcNumber, nif: settings.nifNumber, monthlyTarget: parseFloat(settings.monthlyTarget),
            currency: settings.currency, logoFileId: settings.logoFileId,
            bankName: settings.bankName, rib: settings.rib, taxRate: parseFloat(settings.taxRate),
            facebookUrl: settings.facebookUrl, instagramUrl: settings.instagramUrl, whatsappNumber: settings.whatsappNumber,
            workingHours: settings.workingHours, cancellationPolicy: settings.cancellationPolicy, bookingTerms: settings.bookingTerms
          })
      });
      setShowToast("تم حفظ الإعدادات بنجاح");
      setTimeout(() => setShowToast(""), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (branchForm.id) {
        await apiFetch(`${API_URL}/settings/branches/${branchForm.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: branchForm.name, address: branchForm.address, phone: branchForm.phone })
        });
      } else {
        await apiFetch(`${API_URL}/settings/branches`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: branchForm.name, address: branchForm.address, phone: branchForm.phone })
        });
      }
      setShowBranchModal(false);
      fetchData();
      setShowToast("تم حفظ الفرع بنجاح");
      setTimeout(() => setShowToast(""), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteBranch = async (id: string) => {
    if (confirm("هل أنت متأكد من حذف هذا الفرع؟ لا يمكن التراجع عن هذا الإجراء.")) {
      const res = await apiFetch(`${API_URL}/settings/branches/${id}`, { method: "DELETE" });
      if (!res.ok) return alert(await apiErrorMessage(res)); // e.g. 409 for the main branch
      fetchData();
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (userForm.id) {
        await apiFetch(`${API_URL}/settings/users/${userForm.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: userForm.name, email: userForm.email, password: userForm.password, role: userForm.role, branchId: userForm.branchId })
        });
      } else {
        await apiFetch(`${API_URL}/settings/users`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: userForm.name, email: userForm.email, password: userForm.password, role: userForm.role, branchId: userForm.branchId })
        });
      }
      setShowUserModal(false);
      fetchData();
      setShowToast("تم حفظ الموظف بنجاح");
      setTimeout(() => setShowToast(""), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (confirm("هل أنت متأكد من حذف هذا الموظف نهائياً؟")) {
      const res = await apiFetch(`${API_URL}/settings/users/${id}`, { method: "DELETE" });
      if (!res.ok) return alert(await apiErrorMessage(res));
      fetchData();
    }
  };

  if (!isMounted) return null;

  return (
    <div className="min-h-screen bg-gray-50 flex" dir="rtl">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            <Navbar />

            <div className="flex items-center justify-between mb-8">
              <div>
                <h1 className="text-3xl font-black text-gray-900 mb-2">إعدادات النظام</h1>
                <p className="text-gray-500">إعدادات بيانات الوكالة وفروعها وحسابات الموظفين الخاصة بك.</p>
              </div>
              
              {activeTab === 'branches' && (
                <button onClick={() => { setBranchForm({id: '', name: '', address: '', phone: ''}); setShowBranchModal(true); }} className="bg-primary hover:bg-primary-dark text-white px-6 py-3 rounded-xl flex items-center gap-2 font-bold shadow-lg shadow-primary/30 transition">
                  <Plus size={20} /> إضافة فرع جديد
                </button>
              )}
              {activeTab === 'users' && (
                <button onClick={() => { setUserForm({id: '', name: '', email: '', password: '', role: 'employee', branchId: branches[0]?.id || ''}); setShowUserModal(true); }} className="bg-primary hover:bg-primary-dark text-white px-6 py-3 rounded-xl flex items-center gap-2 font-bold shadow-lg shadow-primary/30 transition">
                  <UserPlus size={20} /> إضافة موظف جديد
                </button>
              )}
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 mb-8 p-2 flex gap-2">
              <button onClick={() => setActiveTab('general')} className={`flex-1 py-3 font-bold rounded-lg transition ${activeTab === 'general' ? 'bg-primary text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}>الإعدادات العامة</button>
              <button onClick={() => setActiveTab('branches')} className={`flex-1 py-3 font-bold rounded-lg transition ${activeTab === 'branches' ? 'bg-primary text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}>فروع الوكالة</button>
              <button onClick={() => setActiveTab('users')} className={`flex-1 py-3 font-bold rounded-lg transition ${activeTab === 'users' ? 'bg-primary text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}>صلاحيات الموظفين</button>
              <button onClick={() => setActiveTab('activity')} className={`flex-1 py-3 font-bold rounded-lg transition ${activeTab === 'activity' ? 'bg-primary text-white shadow-md' : 'text-gray-500 hover:bg-gray-50'}`}>سجل النشاطات</button>
            </div>

            {/* General Tab */}
            {activeTab === 'general' && (
              <form onSubmit={handleSaveGeneral} className="space-y-8">
                
                {/* 1. Basic Info & Logo */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8">
                  <div className="flex items-center gap-4 mb-8 pb-4 border-b border-gray-100">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                      <Settings size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-gray-900">البيانات الأساسية</h3>
                      <p className="text-gray-500 text-sm">المعلومات الرئيسية التي تظهر للعملاء في الفواتير.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                    <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">اسم الوكالة</label>
                        <input type="text" value={settings.agencyName} onChange={e => setSettings({...settings, agencyName: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">رقم الهاتف الأساسي</label>
                        <input type="text" value={settings.phone} onChange={e => setSettings({...settings, phone: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-bold text-gray-700 mb-2">البريد الإلكتروني</label>
                        <input type="email" value={settings.email} onChange={e => setSettings({...settings, email: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-bold text-gray-700 mb-2">العنوان</label>
                        <input type="text" value={settings.address} onChange={e => setSettings({...settings, address: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" />
                      </div>
                    </div>

                    <div className="lg:col-span-1">
                      <div className="bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl p-6 flex flex-col items-center justify-center text-center relative overflow-hidden h-full min-h-[240px]">
                        {logoUploading ? (
                          <p className="text-sm font-bold text-gray-500 animate-pulse mb-4" role="status">جارٍ رفع الشعار...</p>
                        ) : settings.logoFileId ? (
                          <SecureImage fileId={settings.logoFileId} alt="شعار الوكالة" className="max-h-32 object-contain mb-4" />
                        ) : (
                          <div className="text-gray-400 mb-4 bg-white p-4 rounded-full shadow-sm">
                            <ImageIcon size={32} />
                          </div>
                        )}
                        <label className="text-primary font-bold hover:underline cursor-pointer mt-2 inline-block">
                          تحديث الشعار
                          <input type="file" className="hidden" accept="image/png,image/jpeg,image/webp" disabled={logoUploading} onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setLogoUploading(true);
                            setLogoError("");
                            try {
                              // Uploaded as is: logos often rely on PNG transparency.
                              const saved = await uploadFile(file, "agency_logo", file.name);
                              setSettings(prev => ({ ...prev, logoFileId: saved.id }));
                            } catch (err) {
                              setLogoError(err instanceof Error ? err.message : "تعذر رفع الشعار");
                            } finally {
                              setLogoUploading(false);
                            }
                          }} />
                        </label>
                        <p className="text-xs text-gray-400 mt-2">PNG أو JPG أو WebP (حتى 5 ميغابايت). يُحفظ مع الإعدادات.</p>
                        {logoError && <p className="text-xs text-red-600 mt-2" role="alert">{logoError}</p>}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Fiscal & Bank */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8">
                  <div className="flex items-center gap-4 mb-8 pb-4 border-b border-gray-100">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                      <CreditCard size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-gray-900">المعلومات المالية والبنكية</h3>
                      <p className="text-gray-500 text-sm">البيانات الجبائية والحسابات البنكية لاستلام المدفوعات.</p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">السجل التجاري (RC)</label>
                      <input type="text" value={settings.rcNumber} onChange={e => setSettings({...settings, rcNumber: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">الرقم الجبائي (NIF)</label>
                      <input type="text" value={settings.nifNumber} onChange={e => setSettings({...settings, nifNumber: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                    </div>
                    <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-gray-50 rounded-2xl border border-gray-100 mt-2">
                      <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">اسم البنك / المؤسسة</label>
                        <input type="text" value={settings.bankName} onChange={e => setSettings({...settings, bankName: e.target.value})} placeholder="مثال: البنك الوطني الجزائري BNA" className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition bg-white" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">رقم الحساب (RIB / RIP)</label>
                        <input type="text" value={settings.rib} onChange={e => setSettings({...settings, rib: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition bg-white" dir="ltr" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">الهدف الشهري (المبيعات)</label>
                      <input type="number" value={settings.monthlyTarget} onChange={e => setSettings({...settings, monthlyTarget: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">نسبة الضريبة الافتراضية (%)</label>
                      <input type="number" value={settings.taxRate} onChange={e => setSettings({...settings, taxRate: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                    </div>
                  </div>
                </div>

                {/* 3. Communication */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8">
                  <div className="flex items-center gap-4 mb-8 pb-4 border-b border-gray-100">
                    <div className="w-12 h-12 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
                      <MessageSquare size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-gray-900">التواصل والشبكات الاجتماعية</h3>
                      <p className="text-gray-500 text-sm">حسابات الوكالة على وسائل التواصل وأوقات العمل.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">رابط صفحة الفيسبوك</label>
                      <div className="relative">
                        
                        <input type="url" value={settings.facebookUrl} onChange={e => setSettings({...settings, facebookUrl: e.target.value})} placeholder="https://facebook.com/..." className="w-full pl-12 pr-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">رابط الإنستغرام</label>
                      <div className="relative">
                        
                        <input type="url" value={settings.instagramUrl} onChange={e => setSettings({...settings, instagramUrl: e.target.value})} placeholder="https://instagram.com/..." className="w-full pl-12 pr-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">رقم الواتساب (WhatsApp Business)</label>
                      <input type="text" value={settings.whatsappNumber} onChange={e => setSettings({...settings, whatsappNumber: e.target.value})} placeholder="+213..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" dir="ltr" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">أوقات العمل الرسمية</label>
                      <input type="text" value={settings.workingHours} onChange={e => setSettings({...settings, workingHours: e.target.value})} placeholder="الأحد - الخميس: 08:00 - 16:30" className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition" />
                    </div>
                  </div>
                </div>

                {/* 4. Policies */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8">
                  <div className="flex items-center gap-4 mb-8 pb-4 border-b border-gray-100">
                    <div className="w-12 h-12 rounded-xl bg-orange-50 flex items-center justify-center text-orange-600">
                      <FileText size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-gray-900">سياسات الوكالة والشروط</h3>
                      <p className="text-gray-500 text-sm">تظهر تلقائياً أسفل تذاكر وعقود السفر.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">شروط الحجز العامة</label>
                      <textarea rows={4} value={settings.bookingTerms} onChange={e => setSettings({...settings, bookingTerms: e.target.value})} placeholder="اكتب شروط الحجز العامة هنا للظهور في العقود..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition"></textarea>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">سياسة الإلغاء والاسترجاع</label>
                      <textarea rows={4} value={settings.cancellationPolicy} onChange={e => setSettings({...settings, cancellationPolicy: e.target.value})} placeholder="اكتب سياسة الإلغاء والاسترجاع لحماية حقوق الوكالة..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition"></textarea>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-end pt-4 pb-12">
                  <button type="submit" className="bg-primary text-white px-10 py-4 rounded-2xl font-bold hover:bg-primary-dark transition shadow-xl shadow-primary/30 flex items-center gap-3 text-lg">
                    <Save size={24} />
                    حفظ كافة التعديلات
                  </button>
                </div>
              </form>
            )}

            {/* Branches Tab */}
            {activeTab === 'branches' && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden mb-12">
                <table className="w-full text-right">
                  <thead className="bg-gray-50/50 border-b border-gray-100 text-gray-500 font-bold text-sm">
                    <tr>
                      <th className="p-5">اسم الفرع</th>
                      <th className="p-5">العنوان</th>
                      <th className="p-5">رقم الهاتف</th>
                      <th className="p-5 text-center">النوع</th>
                      <th className="p-5 text-center">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 text-sm">
                    {branches.map(branch => (
                      <tr key={branch.id} className="hover:bg-blue-50/30 transition">
                        <td className="p-5 font-bold text-gray-900">{branch.name}</td>
                        <td className="p-5 text-gray-600">{branch.address || '-'}</td>
                        <td className="p-5 text-gray-600" dir="ltr">{branch.phone || '-'}</td>
                        <td className="p-5 text-center">
                          {branch.isMain ? <span className="bg-primary/10 text-primary px-3 py-1.5 rounded-lg text-xs font-bold">فرع رئيسي</span> : <span className="bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg text-xs font-bold">فرع ثانوي</span>}
                        </td>
                        <td className="p-5 flex justify-center gap-2">
                          <button onClick={() => { setBranchForm(branch); setShowBranchModal(true); }} className="p-2 text-gray-400 hover:text-primary transition bg-white rounded-xl shadow-sm border border-gray-200"><Edit2 size={16} /></button>
                          {!branch.isMain && (
                            <button onClick={() => handleDeleteBranch(branch.id)} className="p-2 text-gray-400 hover:text-red-500 transition bg-white rounded-xl shadow-sm border border-gray-200"><Trash2 size={16} /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Users Tab */}
            {activeTab === 'users' && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden mb-12">
                <table className="w-full text-right">
                  <thead className="bg-gray-50/50 border-b border-gray-100 text-gray-500 font-bold text-sm">
                    <tr>
                      <th className="p-5">الموظف</th>
                      <th className="p-5">الفرع</th>
                      <th className="p-5 text-center">الرتبة</th>
                      <th className="p-5 text-center">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 text-sm">
                    {users.map(user => (
                      <tr key={user.id} className="hover:bg-blue-50/30 transition">
                        <td className="p-5">
                          <p className="font-bold text-gray-900 mb-1">{user.name}</p>
                          <p className="text-gray-500 text-xs">{user.email}</p>
                        </td>
                        <td className="p-5 text-gray-600 font-medium">{user.branch?.name || '-'}</td>
                        <td className="p-5 text-center">
                          {user.role === 'admin' ? <span className="bg-purple-100 text-purple-700 px-3 py-1.5 rounded-lg text-xs font-bold">المدير العام</span> : 
                           user.role === 'branch_manager' ? <span className="bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold">مدير فرع</span> :
                           <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-lg text-xs font-bold">موظف مبيعات</span>}
                        </td>
                        <td className="p-5 flex justify-center gap-2">
                          <button onClick={() => { setUserForm({...user, password: ''}); setShowUserModal(true); }} className="p-2 text-gray-400 hover:text-primary transition bg-white rounded-xl shadow-sm border border-gray-200"><Edit2 size={16} /></button>
                          {user.role !== 'admin' && (
                            <button onClick={() => handleDeleteUser(user.id)} className="p-2 text-gray-400 hover:text-red-500 transition bg-white rounded-xl shadow-sm border border-gray-200"><Trash2 size={16} /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

          
            {/* Activity Tab */}
            {activeTab === 'activity' && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden mb-12">
                <div className="p-6 border-b border-gray-100 bg-gray-50">
                  <h3 className="font-bold text-lg text-gray-900">سجل النشاطات الشامل (Audit Log)</h3>
                  <p className="text-sm text-gray-500">مراقبة كافة تحركات وحجوزات الموظفين في الوكالة.</p>
                </div>
                <div className="p-6 max-h-[600px] overflow-y-auto">
                  {!activities || activities.length === 0 ? (
                    <p className="text-center text-gray-500 my-8 font-bold">لا يوجد نشاطات مسجلة بعد.</p>
                  ) : (
                    <div className="space-y-4">
                      {activities.map((act: any, i: number) => (
                        <div key={i} className="flex gap-4 p-4 rounded-xl border border-gray-100 hover:bg-gray-50 transition">
                          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
                            ✓
                          </div>
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-bold text-gray-900">{act.user?.name || 'مستخدم مجهول'}</span>
                              <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-700 rounded-full">{act.action}</span>
                              <span className="text-xs text-gray-400" dir="ltr">{new Date(act.createdAt).toLocaleString('ar-DZ')}</span>
                            </div>
                            <p className="text-gray-600 text-sm">{act.details}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            </div>
        </main>

      {/* Branch Modal */}
      {showBranchModal && (
        <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">{branchForm.id ? "تعديل الفرع" : "إضافة فرع جديد"}</h2>
            </div>
            <form onSubmit={handleSaveBranch} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">اسم الفرع</label>
                <input required type="text" value={branchForm.name} onChange={e => setBranchForm({...branchForm, name: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">العنوان</label>
                <input type="text" value={branchForm.address} onChange={e => setBranchForm({...branchForm, address: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">رقم الهاتف</label>
                <input type="text" value={branchForm.phone} onChange={e => setBranchForm({...branchForm, phone: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
              </div>
              <div className="flex gap-4 pt-4">
                <button type="button" onClick={() => setShowBranchModal(false)} className="flex-1 px-4 py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition">إلغاء</button>
                <button type="submit" className="flex-1 px-4 py-3 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/30 hover:bg-primary-dark transition">حفظ الفرع</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">{userForm.id ? "تعديل الموظف" : "إضافة موظف جديد"}</h2>
            </div>
            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">الاسم الكامل</label>
                <input required type="text" value={userForm.name} onChange={e => setUserForm({...userForm, name: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">البريد الإلكتروني (للدخول)</label>
                <input required type="email" value={userForm.email} onChange={e => setUserForm({...userForm, email: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">{userForm.id ? "كلمة المرور (اتركها فارغة لعدم التغيير)" : "كلمة المرور"}</label>
                <input type="password" required={!userForm.id} value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">الفرع التابع له</label>
                  <select required value={userForm.branchId} onChange={e => setUserForm({...userForm, branchId: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white">
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">الصلاحية</label>
                  <select required value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white">
                    <option value="employee">موظف مبيعات</option>
                    <option value="branch_manager">مدير فرع</option>
                    <option value="admin">مدير عام (للوكالة)</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-4 pt-4">
                <button type="button" onClick={() => setShowUserModal(false)} className="flex-1 px-4 py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition">إلغاء</button>
                <button type="submit" className="flex-1 px-4 py-3 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/30 hover:bg-primary-dark transition">حفظ الموظف</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showToast && (
        <div className="fixed bottom-6 left-6 bg-green-600 text-white px-6 py-4 rounded-xl shadow-2xl font-bold flex items-center gap-3 z-50">
          <CheckCircle2 size={24} /> {showToast}
        </div>
      )}
    </div>
  );
}
