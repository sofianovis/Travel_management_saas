"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, FileUp, Loader2, Search, UserPlus, Users } from "lucide-react";
import { useTranslations } from "use-intl";
import { Pagination } from "@/components/data/Pagination";
import { useCan } from "@/components/shell/SessionContext";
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
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { api, errorMessage } from "@/lib/api/client";
import { queryKeys, useApiAction, useCustomerPage, type CustomerListParams } from "@/lib/api/queries";
import type { Customer, CustomerType } from "@/lib/api/types";
import { CUSTOMER_TYPES } from "@/lib/api/values";
import { useOptions } from "@/lib/i18n/use-options";
import { exportCustomersCsv } from "./customer-utils";
import { CustomerFormDialog, type CustomerFormTarget } from "./CustomerFormDialog";
import { CustomerProfileDialog } from "./CustomerProfileDialog";
import { oneOf, pageFrom, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { CustomerStats } from "./CustomerStats";
import { CustomerTable } from "./CustomerTable";

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [CustomerListParams, (next: Partial<CustomerListParams>) => void] {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params: CustomerListParams = {
    page: pageFrom(searchParams.get("page")),
    search: searchParams.get("q") ?? "",
    type: oneOf(searchParams.get("type"), CUSTOMER_TYPES, ""),
  };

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
  const t = useTranslations("customers");
  const imports = useTranslations("imports");
  const common = useTranslations("common");
  const options = useOptions();
  const types: Array<{ value: CustomerType | ""; label: string }> = [{ value: "", label: common("all") }, ...options("customerType", CUSTOMER_TYPES)];
  const can = useCan();
  const run = useApiAction();
  const [params, setParams] = useListParams();
  const { data, isFetching, isPending } = useCustomerPage(params);

  const [searchText, setSearchText] = useSearchText(params.search, (search) => setParams({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [formTarget, setFormTarget] = useState<CustomerFormTarget | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [exporting, setExporting] = useState(false);

  const confirmDelete = async () => {
    if (!deleting) return;
    // The API refuses customers with bookings, payments or Umrah places (409) and explains why.
    const result = await run(() => api.del(`/customers/${deleting.id}`), {
      success: t("delete.done", { name: deleting.name }),
      invalidate: [queryKeys.customers],
    });
    if (result.ok) setDeleting(null);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const count = await exportCustomersCsv({ search: params.search, type: params.type });
      toast.success(t("exported", { count }));
    } catch (err) {
      toast.error(errorMessage(err, t("exportFailed")));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <Users className="text-primary" aria-hidden /> {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {can("list.export") && (
            <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
              {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />} {t("export")}
            </Button>
          )}
          {can("list.import") && (
            <Button asChild variant="outline">
              <Link href="/customers/import">
                <FileUp aria-hidden /> {imports("open")}
              </Link>
            </Button>
          )}
          <Button onClick={() => setFormTarget({ kind: "create" })}>
            <UserPlus aria-hidden /> {t("add")}
          </Button>
        </div>
      </div>

      <CustomerStats />

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={t("list")}>
        <div className="flex flex-col items-center justify-between gap-4 border-b border-gray-100 bg-muted/50 p-5 md:flex-row">
          <ChoiceButtons label={t("type")} options={types} value={params.type} onChange={(type) => setParams({ type, page: 1 })} />
          <div className="relative w-full md:w-96">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t("searchHint")}
              aria-label={t("search")}
              className="ps-9"
            />
          </div>
        </div>

        <CustomerTable
          customers={data?.items ?? []}
          loading={isPending || isFetching}
          onView={(c) => setViewingId(c.id)}
          onEdit={(c) => setFormTarget({ kind: "edit", customer: c })}
          onDelete={can("record.delete") ? (c) => setDeleting(c) : undefined}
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
      <CustomerFormDialog
        target={formTarget}
        onClose={() => setFormTarget(null)}
        onOpenCustomer={(id) => {
          // The file the typed passport or national number already belongs to.
          setFormTarget(null);
          setViewingId(id);
        }}
      />

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete.title", { name: deleting?.name ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription>{t("delete.body")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                // Keep the dialog open until the API answers.
                e.preventDefault();
                void confirmDelete();
              }}
            >
              {common("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
