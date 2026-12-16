"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, Building2, CheckCircle, Library, LogIn, PauseCircle, PlayCircle, Trash2, XCircle } from "lucide-react";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { FilterSelect } from "@/components/data/FilterSelect";
import { StatCard } from "@/components/data/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableHead } from "@/components/ui/table";
import { api } from "@/lib/api/client";
import { queryKeys, useAgencies, useApiAction } from "@/lib/api/queries";
import type { AgencySummary, SessionResponse } from "@/lib/api/types";
import { PLAN_OPTIONS } from "@/lib/labels";
import { startImpersonation } from "@/lib/session";
import { AgencyConfirmDialog, type AgencyConfirm } from "./AgencyConfirmDialog";

const COLUMNS = 7;
const INVALIDATE = { invalidate: [queryKeys.agencies] };

export const agencyName = (agency: AgencySummary) => agency.settings?.agencyName || agency.name;

/**
 * The platform owner's page: every agency with its plan, subscription and
 * state (the app shell keeps everyone else out). Announcements, invoices and
 * plan prices are not shown until the API really stores them.
 */
export function AgenciesView() {
  const { data: agencies, isPending, isError } = useAgencies();
  const [confirm, setConfirm] = useState<AgencyConfirm | null>(null);

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <Building2 className="text-primary" aria-hidden /> إدارة المنصة
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">اشتراكات الوكالات وحالتها.</p>
        </div>
        <Button asChild variant="outline" className="bg-card">
          <Link href="/system-admin/lookups">
            <Library aria-hidden /> البيانات المرجعية
          </Link>
        </Button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard icon={<Building2 aria-hidden />} tone="bg-blue-50 text-blue-700" label="كل الوكالات" value={agencies?.length} />
        <StatCard
          icon={<Activity aria-hidden />}
          tone="bg-green-50 text-green-700"
          label="الوكالات النشطة"
          value={agencies?.filter((a) => a.isActive).length}
        />
      </div>

      <section aria-label="الوكالات" className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm">
        <CardTable>
          <CardTableHeader>
            <TableHead className="ps-6">الوكالة</TableHead>
            <TableHead>النطاق</TableHead>
            <TableHead>الاستعمال</TableHead>
            <TableHead>الباقة</TableHead>
            <TableHead>نهاية الاشتراك</TableHead>
            <TableHead>الحالة</TableHead>
            <TableHead className="text-center">الإجراءات</TableHead>
          </CardTableHeader>
          <CardTableBody>
            {agencies?.length ? (
              agencies.map((agency) => <AgencyRow key={agency.id} agency={agency} onConfirm={setConfirm} />)
            ) : (
              <CardTableStatus
                loading={isPending}
                columns={COLUMNS}
                rows={3}
                empty={isError ? "تعذر تحميل الوكالات." : "لا توجد وكالات مسجلة بعد."}
              />
            )}
          </CardTableBody>
        </CardTable>
      </section>

      <AgencyConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function AgencyRow({ agency, onConfirm }: { agency: AgencySummary; onConfirm: (confirm: AgencyConfirm) => void }) {
  const run = useApiAction();
  const name = agencyName(agency);
  const url = `/system-admin/agencies/${agency.id}`;
  const usage = agency._count;

  const setPlan = (plan: string) => run(() => api.patch(`${url}/plan`, { plan }), { success: `تم تغيير باقة ${name}`, ...INVALIDATE });

  const activate = () => run(() => api.patch(`${url}/status`, { isActive: true }), { success: `تم تفعيل ${name}`, ...INVALIDATE });

  const enter = async () => {
    const result = await run(() => api.post<SessionResponse>(`${url}/impersonate`));
    if (!result.ok) return;
    startImpersonation(result.data);
    // A full page load: no page keeps data from the platform admin's view.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  };

  return (
    <CardRow>
      <CardCell layout="title" className="ps-6">
        <p className="font-bold text-gray-900">{name}</p>
        <p className="text-xs text-gray-500">{agency.users[0]?.email ?? "بدون مدير"}</p>
      </CardCell>
      <CardCell label="النطاق">
        <bdi dir="ltr">{agency.subdomain}</bdi>
      </CardCell>
      <CardCell label="الاستعمال" className="text-xs text-gray-600">
        <p>
          {usage.users} موظف · {usage.customers} عميل
        </p>
        <p>
          {usage.generalBookings} حجز · {usage.umrahPackages} برنامج عمرة
        </p>
      </CardCell>
      <CardCell label="الباقة">
        <FilterSelect label={`باقة ${name}`} value={agency.plan} options={PLAN_OPTIONS} onChange={(plan) => void setPlan(plan)} />
      </CardCell>
      <CardCell label="نهاية الاشتراك">
        <SubscriptionEnd key={agency.subscriptionEnd} agency={agency} />
      </CardCell>
      <CardCell label="الحالة">
        <span className={`flex items-center gap-1.5 text-sm font-bold ${agency.isActive ? "text-green-700" : "text-red-700"}`}>
          {agency.isActive ? <CheckCircle aria-hidden className="size-4" /> : <XCircle aria-hidden className="size-4" />}
          {agency.isActive ? "نشطة" : "موقوفة"}
        </span>
      </CardCell>
      <CardCell layout="actions">
        <div className="flex justify-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`الدخول إلى حساب ${name}`}
            title="الدخول إلى الحساب"
            disabled={!agency.isActive}
            onClick={() => void enter()}
          >
            <LogIn aria-hidden />
          </Button>
          {agency.isActive ? (
            <Button variant="ghost" size="icon" aria-label={`إيقاف ${name}`} title="إيقاف" onClick={() => onConfirm({ kind: "suspend", agency })}>
              <PauseCircle aria-hidden />
            </Button>
          ) : (
            <Button variant="ghost" size="icon" aria-label={`تفعيل ${name}`} title="تفعيل" onClick={() => void activate()}>
              <PlayCircle aria-hidden />
            </Button>
          )}
          <Button variant="ghost" size="icon" aria-label={`حذف ${name}`} title="حذف نهائي" onClick={() => onConfirm({ kind: "delete", agency })}>
            <Trash2 aria-hidden />
          </Button>
        </div>
      </CardCell>
    </CardRow>
  );
}

/** Saved on leaving the field: while a year is being typed, the browser already reports dates such as 0002-01-01. */
function SubscriptionEnd({ agency }: { agency: AgencySummary }) {
  const run = useApiAction();
  const saved = agency.subscriptionEnd?.slice(0, 10) ?? "";
  const [value, setValue] = useState(saved);

  const save = async () => {
    if (value === saved) return;
    const result = await run(() => api.patch(`/system-admin/agencies/${agency.id}/subscription`, { subscriptionEnd: value || null }), {
      success: `تم حفظ نهاية اشتراك ${agencyName(agency)}`,
      ...INVALIDATE,
    });
    if (!result.ok) setValue(saved);
  };

  return (
    <Input
      type="date"
      aria-label={`نهاية اشتراك ${agencyName(agency)}`}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => void save()}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="w-40"
    />
  );
}
