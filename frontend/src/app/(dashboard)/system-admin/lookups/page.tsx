"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Settings, Plus, Trash2, Plane, Building, MapPin } from 'lucide-react';
import { api, queryKeys, useAirlines, useAirports, useApiAction, useHotels } from '@/lib/api';

/** Reference lists shared by every agency (platform admins only; the app shell guards the page). */
export default function LookupsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('airlines'); // airlines, hotels, airports

  const { data: airlines = [] } = useAirlines();
  const { data: hotels = [] } = useHotels();
  const { data: airports = [] } = useAirports();
  const run = useApiAction();

  const [newAirline, setNewAirline] = useState({ name: '', code: '' });
  const [newHotel, setNewHotel] = useState({ name: '', city: '', stars: 3 });
  const [newAirport, setNewAirport] = useState({ name: '', code: '', city: '', country: '' });

  const handleAddAirline = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await run(() => api.post('/lookups/airlines', newAirline), { invalidate: [queryKeys.airlines] });
    if (result.ok) setNewAirline({ name: '', code: '' });
  };

  const handleDeleteAirline = (id: string) =>
    run(() => api.del(`/lookups/airlines/${id}`), { invalidate: [queryKeys.airlines] });

  const handleAddHotel = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await run(() => api.post('/lookups/hotels', newHotel), { invalidate: [queryKeys.hotels] });
    if (result.ok) setNewHotel({ name: '', city: '', stars: 3 });
  };

  const handleDeleteHotel = (id: string) =>
    run(() => api.del(`/lookups/hotels/${id}`), { invalidate: [queryKeys.hotels] });

  const handleAddAirport = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await run(() => api.post('/lookups/airports', newAirport), { invalidate: [queryKeys.airports] });
    if (result.ok) setNewAirport({ name: '', code: '', city: '', country: '' });
  };

  const handleDeleteAirport = (id: string) =>
    run(() => api.del(`/lookups/airports/${id}`), { invalidate: [queryKeys.airports] });

  return (
    <div>
      <div>
        <div className="max-w-7xl mx-auto">
          
          <div className="flex justify-between items-center mb-8 mt-4">
            <div>
              <h1 className="text-3xl font-black text-gray-900 mb-2 flex items-center gap-3">
                <Settings className="text-primary" size={32} />
                البيانات المرجعية (Lookups)
              </h1>
              <p className="text-gray-500">إدارة القوائم العامة للخطوط الجوية، الفنادق، والمطارات لاستخدامها من قبل جميع الوكالات.</p>
            </div>
            <div>
              <button onClick={() => router.push('/system-admin')} className="bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 font-bold px-6 py-3 rounded-xl transition shadow-sm block text-center">
                العودة للوحة الإدارة
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 mb-6 p-2 flex gap-2">
            <button onClick={() => setActiveTab('airlines')} className={`flex-1 py-3 font-bold rounded-lg transition flex items-center justify-center gap-2 ${activeTab === 'airlines' ? 'bg-primary text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
              <Plane size={18} /> الخطوط الجوية
            </button>
            <button onClick={() => setActiveTab('hotels')} className={`flex-1 py-3 font-bold rounded-lg transition flex items-center justify-center gap-2 ${activeTab === 'hotels' ? 'bg-primary text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
              <Building size={18} /> الفنادق
            </button>
            <button onClick={() => setActiveTab('airports')} className={`flex-1 py-3 font-bold rounded-lg transition flex items-center justify-center gap-2 ${activeTab === 'airports' ? 'bg-primary text-white' : 'text-gray-500 hover:bg-gray-50'}`}>
              <MapPin size={18} /> المطارات
            </button>
          </div>

          {activeTab === 'airlines' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1">
                <form onSubmit={handleAddAirline} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <h3 className="font-bold text-lg mb-4">إضافة خطوط طيران</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">اسم الخطوط</label>
                      <input required type="text" value={newAirline.name} onChange={e => setNewAirline({...newAirline, name: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">الرمز (Code)</label>
                      <input required type="text" value={newAirline.code} onChange={e => setNewAirline({...newAirline, code: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" dir="ltr" />
                    </div>
                    <button type="submit" className="w-full py-2 bg-primary text-white rounded-lg font-bold hover:bg-primary-hover transition flex items-center justify-center gap-2">
                      <Plus size={18} /> إضافة
                    </button>
                  </div>
                </form>
              </div>
              <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <table className="w-full text-right">
                  <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 font-bold text-sm">
                    <tr>
                      <th className="p-4">الاسم</th>
                      <th className="p-4 text-center">الرمز</th>
                      <th className="p-4 text-center">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {airlines.map(a => (
                      <tr key={a.id} className="hover:bg-gray-50">
                        <td className="p-4 font-bold text-gray-900">{a.name}</td>
                        <td className="p-4 text-center font-mono text-gray-600">{a.code}</td>
                        <td className="p-4 text-center">
                          <button onClick={() => handleDeleteAirline(a.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition"><Trash2 size={16}/></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'hotels' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1">
                <form onSubmit={handleAddHotel} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <h3 className="font-bold text-lg mb-4">إضافة فندق</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">اسم الفندق</label>
                      <input required type="text" value={newHotel.name} onChange={e => setNewHotel({...newHotel, name: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">المدينة (مكة، المدينة..)</label>
                      <input required type="text" value={newHotel.city} onChange={e => setNewHotel({...newHotel, city: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">النجوم</label>
                      <input type="number" min="1" max="5" value={newHotel.stars} onChange={e => setNewHotel({...newHotel, stars: parseInt(e.target.value)})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" />
                    </div>
                    <button type="submit" className="w-full py-2 bg-primary text-white rounded-lg font-bold hover:bg-primary-hover transition flex items-center justify-center gap-2">
                      <Plus size={18} /> إضافة
                    </button>
                  </div>
                </form>
              </div>
              <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <table className="w-full text-right">
                  <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 font-bold text-sm">
                    <tr>
                      <th className="p-4">الفندق</th>
                      <th className="p-4 text-center">المدينة</th>
                      <th className="p-4 text-center">النجوم</th>
                      <th className="p-4 text-center">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {hotels.map(h => (
                      <tr key={h.id} className="hover:bg-gray-50">
                        <td className="p-4 font-bold text-gray-900">{h.name}</td>
                        <td className="p-4 text-center text-gray-600">{h.city}</td>
                        {/* Not stored by the API (no column); the field goes with the step 14 form rework. */}
                        <td className="p-4 text-center text-gray-400">—</td>
                        <td className="p-4 text-center">
                          <button onClick={() => handleDeleteHotel(h.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition"><Trash2 size={16}/></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'airports' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1">
                <form onSubmit={handleAddAirport} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                  <h3 className="font-bold text-lg mb-4">إضافة مطار</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">اسم المطار</label>
                      <input required type="text" value={newAirport.name} onChange={e => setNewAirport({...newAirport, name: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">الرمز (IATA)</label>
                      <input required type="text" value={newAirport.code} onChange={e => setNewAirport({...newAirport, code: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" dir="ltr" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">المدينة</label>
                      <input required type="text" value={newAirport.city} onChange={e => setNewAirport({...newAirport, city: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">الدولة</label>
                      <input required type="text" value={newAirport.country} onChange={e => setNewAirport({...newAirport, country: e.target.value})} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:border-primary" />
                    </div>
                    <button type="submit" className="w-full py-2 bg-primary text-white rounded-lg font-bold hover:bg-primary-hover transition flex items-center justify-center gap-2">
                      <Plus size={18} /> إضافة
                    </button>
                  </div>
                </form>
              </div>
              <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <table className="w-full text-right">
                  <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 font-bold text-sm">
                    <tr>
                      <th className="p-4">المطار</th>
                      <th className="p-4 text-center">الرمز</th>
                      <th className="p-4 text-center">الموقع</th>
                      <th className="p-4 text-center">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {airports.map(a => (
                      <tr key={a.id} className="hover:bg-gray-50">
                        <td className="p-4 font-bold text-gray-900">{a.name}</td>
                        <td className="p-4 text-center font-mono text-gray-600">{a.code}</td>
                        {/* Not stored by the API (no column); the fields go with the step 14 form rework. */}
                        <td className="p-4 text-center text-gray-400">—</td>
                        <td className="p-4 text-center">
                          <button onClick={() => handleDeleteAirport(a.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition"><Trash2 size={16}/></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
