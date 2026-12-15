"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, Loader2, Search, UserPlus, Users } from "lucide-react";
import { Pagination } from "@/components/data/Pagination";
import { useSessionUser } from "@/components/shell/SessionContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, errorMessage } from "@/lib/api/client";
import { isAgencyAdmin, queryKeys, useApiAction, useCustomerPage, type CustomerListParams } from "@/lib/api/queries";
import type { Customer, CustomerType } from "@/lib/api/types";
import { CUSTOMER_TYPES } from "@/lib/api/values";
import { CUSTOMER_TYPE_OPTIONS } from "@/lib/labels";
import { exportCustomersCsv } from "./customer-utils";
import { CustomerFormDialog, type CustomerFormTarget } from "./CustomerFormDialog";
import { CustomerProfileDialog } from "./CustomerProfileDialog";
import { CustomerStats } from "./CustomerStats";
import { CustomerTable } from "./CustomerTable";

const ALL = "all";

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [CustomerListParams, (next: Partial<CustomerListParams>) => void] {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const rawType = searchParams.get("type") ?? "";
  const type = (CUSTOMER_TYPES as readonly string[]).includes(rawType) ? (rawType as CustomerType) : "";
  const params: CustomerListParams = { page, search: searchParams.get("q") ?? "", type };

  const update = (next: Partial<CustomerListParams>) => {
    const merged = { ...params, ...next };
    const qs = new URLSearchParams();
    if (merged.search) qs.set("q", merged.search);
    if (merged.type) qs.set("type", merged.type);
    if (merged.page > 1) qs.set("page", String(merged.page));
    const query = qs.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return [params, update];
}

/** The customers page (CRM): counts, filters, the paged table and the customer dialogs. */
export function CustomersView() {
  const user = useSessionUser();
  const run = useApiAction();
  const [params, setParams] = useListParams();
  const { data, isFetching, isPending } = useCustomerPage(params);

  // The search box updates the URL 300 ms after typing stops, from page 1.
  const [searchText, setSearchText] = useState(params.search);
  useEffect(() => {
    const value = searchText.trim();
    if (value === params.search) return;
    const timer = setTimeout(() => setParams({ search: value, page: 1 }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing should trigger this
  }, [searchText]);

  // A page past the end (e.g. after deleting its last row) falls back to the last page.
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  useEffect(() => {
    if (data && params.page > lastPage) setParams({ page: lastPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to the loaded total only
  }, [data, lastPage]);

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [formTarget, setFormTarget] = useState<CustomerFormTarget | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [exporting, setExporting] = useState(false);

  const confirmDelete = async () => {
    if (!deleting) return;
    // The API refuses customers with bookings, payments or Umrah places (409) and explains why.
    const result = await run(() => api.del(`/customers/${deleting.id}`), {
      success: `تم حذف ${deleting.name}`,
      invalidate: [queryKeys.customers],
    });
    if (result.ok) setDeleting(null);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const count = await exportCustomersCsv({ search: params.search, type: params.type });
      toast.success(`تم تصدير ${count} عميل`);
    } catch (err) {
      toast.error(errorMessage(err, "تعذر تصدير العملاء"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <Users className="text-primary" aria-hidden /> إدارة علاقات العملاء (CRM)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">قاعدة بيانات المسافرين والشركات وجوازات السفر.</p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
            {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />} تصدير Excel
          </Button>
          <Button onClick={() => setFormTarget({ kind: "create" })}>
            <UserPlus aria-hidden /> إضافة عميل
          </Button>
        </div>
      </div>

      <CustomerStats />

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label="قائمة العملاء">
        <div className="flex flex-col items-center justify-between gap-4 border-b border-gray-100 bg-muted/50 p-5 md:flex-row">
          <Tabs value={params.type || ALL} onValueChange={(value) => setParams({ type: value === ALL ? "" : (value as CustomerType), page: 1 })}>
            <TabsList>
              <TabsTrigger value={ALL}>الكل</TabsTrigger>
              {CUSTOMER_TYPE_OPTIONS.map((option) => (
                <TabsTrigger key={option.value} value={option.value}>
                  {option.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="relative w-full md:w-96">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="الاسم (عربي/لاتيني)، الهاتف، الجواز، الهوية، البريد..."
              aria-label="البحث في العملاء"
              className="pr-9"
            />
          </div>
        </div>

        <CustomerTable
          customers={data?.items ?? []}
          loading={isPending || isFetching}
          onView={(c) => setViewingId(c.id)}
          onEdit={(c) => setFormTarget({ kind: "edit", customer: c })}
          onDelete={isAgencyAdmin(user) ? (c) => setDeleting(c) : undefined}
        />

        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setParams({ page })} />}
      </section>

      <CustomerProfileDialog
        customerId={viewingId}
        onClose={() => setViewingId(null)}
        onEdit={(customer) => {
          setViewingId(null);
          setFormTarget({ kind: "edit", customer });
        }}
      />
      <CustomerFormDialog target={formTarget} onClose={() => setFormTarget(null)} />

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف {deleting?.name}؟</AlertDialogTitle>
            <AlertDialogDescription>
              يُحذف الملف وصورته وصورة جوازه نهائياً. لا يمكن حذف عميل له حجوزات أو مدفوعات أو مقاعد عمرة.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                // Keep the dialog open until the API answers.
                e.preventDefault();
                void confirmDelete();
              }}
            >
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
