import React, { useState } from 'react';
export default function Test() {
  const [activeTab, setActiveTab] = useState('general');
  const [settings, setSettings] = useState({} as any);
  return (
    <main>
      {activeTab === 'general' && (
            <form onSubmit={()=>{}} className="space-y-6 mb-8">
              {/* Card 1: Basic Info & Logo */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
                <h4 className="text-lg font-black text-gray-900 border-b pb-4 mb-6">البيانات الأساسية للشركة</h4>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                  <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">اسم الوكالة</label>
                      <input type="text" value={settings.agencyName} onChange={e => setSettings({...settings, agencyName: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">رقم الهاتف الأساسي</label>
                      <input type="text" value={settings.phone} onChange={e => setSettings({...settings, phone: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">البريد الإلكتروني</label>
                      <input type="email" value={settings.email} onChange={e => setSettings({...settings, email: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">العنوان</label>
                      <input type="text" value={settings.address} onChange={e => setSettings({...settings, address: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">السجل التجاري (RC)</label>
                      <input type="text" value={settings.rcNumber} onChange={e => setSettings({...settings, rcNumber: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">الرقم الجبائي (NIF)</label>
                      <input type="text" value={settings.nifNumber} onChange={e => setSettings({...settings, nifNumber: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                    </div>
                  </div>
                  
                  <div className="lg:col-span-1">
                    <div className="bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl p-6 flex flex-col items-center justify-center text-center relative overflow-hidden h-full min-h-[200px]">
                      {settings.logo ? (
                        <img src={settings.logo} alt="Logo" className="max-h-32 object-contain mb-4" />
                      ) : (
                        <div className="text-gray-400 mb-4">
                          <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
                        </div>
                      )}
                      <label className="text-primary font-bold hover:underline cursor-pointer mt-2 inline-block">
                        تحديث الشعار
                        <input type="file" className="hidden" accept="image/png, image/jpeg" onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => { setSettings({...settings, logo: reader.result as string}); };
                            reader.readAsDataURL(file);
                          }
                        }} />
                      </label>
                      <p className="text-xs text-gray-400 mt-1">PNG, JPG (أقل من 2MB)</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Financial & Bank Details */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
                <h4 className="text-lg font-black text-gray-900 border-b pb-4 mb-6 flex items-center gap-2">المعلومات المالية والبنكية</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">اسم البنك / المؤسسة</label>
                    <input type="text" value={settings.bankName} onChange={e => setSettings({...settings, bankName: e.target.value})} placeholder="مثال: البنك الوطني الجزائري BNA" className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">رقم الحساب (RIB / RIP)</label>
                    <input type="text" value={settings.rib} onChange={e => setSettings({...settings, rib: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">نسبة الضريبة الافتراضية (%)</label>
                    <input type="number" value={settings.taxRate} onChange={e => setSettings({...settings, taxRate: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-sm font-bold text-gray-700 mb-2">الهدف الشهري (المبيعات المستهدفة)</label>
                    <input type="number" value={settings.monthlyTarget} onChange={e => setSettings({...settings, monthlyTarget: e.target.value})} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                  </div>
                </div>
              </div>

              {/* Card 3: Social & Communication */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
                <h4 className="text-lg font-black text-gray-900 border-b pb-4 mb-6">التواصل والشبكات الاجتماعية</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">رابط صفحة الفيسبوك</label>
                    <input type="url" value={settings.facebookUrl} onChange={e => setSettings({...settings, facebookUrl: e.target.value})} placeholder="https://facebook.com/..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">رابط الإنستغرام</label>
                    <input type="url" value={settings.instagramUrl} onChange={e => setSettings({...settings, instagramUrl: e.target.value})} placeholder="https://instagram.com/..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">رقم الواتساب (WhatsApp Business)</label>
                    <input type="text" value={settings.whatsappNumber} onChange={e => setSettings({...settings, whatsappNumber: e.target.value})} placeholder="+213..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" dir="ltr" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">أوقات العمل الرسمية</label>
                    <input type="text" value={settings.workingHours} onChange={e => setSettings({...settings, workingHours: e.target.value})} placeholder="الأحد - الخميس: 08:00 - 16:30" className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white" />
                  </div>
                </div>
              </div>

              {/* Card 4: Policies */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
                <h4 className="text-lg font-black text-gray-900 border-b pb-4 mb-6">سياسات الوكالة والشروط</h4>
                <div className="grid grid-cols-1 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">شروط الحجز العامة (تظهر في العقود)</label>
                    <textarea rows={3} value={settings.bookingTerms} onChange={e => setSettings({...settings, bookingTerms: e.target.value})} placeholder="اكتب شروط الحجز العامة هنا..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white"></textarea>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">سياسة الإلغاء والاسترجاع</label>
                    <textarea rows={3} value={settings.cancellationPolicy} onChange={e => setSettings({...settings, cancellationPolicy: e.target.value})} placeholder="اكتب سياسة الإلغاء والاسترجاع لحماية حقوق الوكالة..." className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:border-primary bg-gray-50 focus:bg-white"></textarea>
                  </div>
                </div>
              </div>

            </form>
          )}
    </main>
  );
}
