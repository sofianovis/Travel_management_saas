"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, FileUp, Loader2, UserPlus } from "lucide-react";
import { PageTitle } from "@/components/shell/PageTitle";
import { useTranslations } from "use-intl";
import { FilterSelect } from "@/components/data/FilterSelect";
import { ListFilters } from "@/components/data/ListFilters";
import { NothingYet } from "@/components/data/NothingYet";
import { Pagination } from "@/components/data/Pagination";
import { useListTop } from "@/components/data/use-list-top";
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
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { SearchInput } from "@/components/form/SearchInput";
import { api, errorMessage } from "@/lib/api/client";
import { queryKeys, useApiAction, useCustomerPage, type CustomerListParams } from "@/lib/api/queries";
import type { Customer, CustomerType } from "@/lib/api/types";
import { CUSTOMER_TYPES } from "@/lib/api/values";
import { useOptions } from "@/lib/i18n/use-options";
import { isPastEnd, oneOf, pageFrom, replaceQuery, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { useGoTo } from "@/lib/use-back-button";
import { exportCustomersCsv } from "./customer-utils";
import { CustomerFormDialog, type CustomerFormTarget } from "./CustomerFormDialog";
import { CustomerStats } from "./CustomerStats";
import { CustomerTable } from "./CustomerTable";

/** Reads the table filters from the URL, so a reload or a shared link shows the same view. */
function useListParams(): [CustomerListParams, (next: Partial<CustomerListParams>) => void] {
  const searchParams = useSearchParams();

  const params: CustomerListParams = {
    page: pageFrom(searchParams.get("page")),
    search: searchParams.get("q") ?? "",
    type: oneOf(searchParams.get("type"), CUSTOMER_TYPES, ""),
    passport: oneOf(searchParams.get("passport"), ["ending"], ""),
  };

  const update = (next: Partial<CustomerListParams>) => {
    const merged = { ...params, ...next };
    const qs = new URLSearchParams();
    if (merged.search) qs.set("q", merged.search);
    if (merged.type) qs.set("type", merged.type);
    if (merged.passport) qs.set("passport", merged.passport);
    if (merged.page > 1) qs.set("page", String(merged.page));
    replaceQuery(qs);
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
  const { data, isFetching, isPending, isError } = useCustomerPage(params);

  const [section, toTop] = useListTop();
  /** Shows something else in the list, from its first row. */
  const show = (next: Partial<CustomerListParams>) => {
    setParams(next);
    toTop();
  };

  const [searchText, setSearchText] = useSearchText(params.search, (search) => show({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));

  const goTo = useGoTo();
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
      const count = await exportCustomersCsv({ search: params.search, type: params.type, passport: params.passport });
      toast.success(t("exported", { count }));
    } catch (err) {
      toast.error(errorMessage(err, t("exportFailed")));
    } finally {
      setExporting(false);
    }
  };

  const importButton = can("list.import") && (
    <Button asChild variant="outline">
      <Link href="/customers/import">
        <FileUp aria-hidden /> {imports("open")}
      </Link>
    </Button>
  );

  const fileButtons = (
    <>
      {can("list.export") && (
        <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
          {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />} {t("export")}
        </Button>
      )}
      {importButton}
    </>
  );

  return (
    <div>
      {/* On phones: the name of the page is in the top bar, "new" behind the "+", the rest with the filters. */}
      <div className="mb-6 flex flex-col items-start justify-between gap-4 max-md:mb-0 md:flex-row md:items-center">
        <div>
          <PageTitle page="customers" />
          <p className="mt-1 text-sm text-muted-foreground max-md:hidden">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-3 max-md:hidden">
          {fileButtons}
          <Button onClick={() => setFormTarget({ kind: "create" })}>
            <UserPlus aria-hidden /> {t("add")}
          </Button>
        </div>
      </div>

      <CustomerStats />

      <section ref={section} className="overflow-clip rounded-2xl border border-gray-100 bg-card shadow-sm" aria-label={t("list")}>
        <ListFilters
          active={params.passport ? 1 : 0}
          phoneOnly
          search={<SearchInput value={searchText} onChange={setSearchText} label={t("search")} placeholder={t("searchHint")} />}
          choices={<ChoiceButtons label={t("type")} options={types} value={params.type} onChange={(type) => show({ type, page: 1 })} />}
        >
          <FilterSelect
            label={t("passportFilter.label")}
            allLabel={t("passportFilter.all")}
            value={params.passport}
            options={[{ value: "ending", label: t("passportFilter.ending") }]}
            onChange={(value) => show({ passport: value === "ending" ? value : "", page: 1 })}
          />
          <div className="flex flex-wrap gap-2 md:hidden">{fileButtons}</div>
        </ListFilters>

        {params.passport && (
          <p
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-200 bg-orange-50 px-5 py-3 text-sm font-medium text-orange-900"
          >
            {t("endingOnly")}
            <Button size="sm" variant="outline" onClick={() => show({ passport: "", page: 1 })}>
              {t("showAll")}
            </Button>
          </p>
        )}

        <CustomerTable
          customers={data?.items ?? []}
          loading={isPending || isFetching || isPastEnd(data)}
          failed={isError}
          empty={
            params.search || params.type || params.passport ? (
              t("table.empty")
            ) : (
              <NothingYet text={t("table.nothingYet")}>
                <Button onClick={() => setFormTarget({ kind: "create" })}>
                  <UserPlus aria-hidden /> {t("add")}
                </Button>
                {importButton}
              </NothingYet>
            )
          }
          onEdit={(c) => setFormTarget({ kind: "edit", customer: c })}
          onDelete={can("record.delete") ? (c) => setDeleting(c) : undefined}
        />

        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => show({ page })} />}
      </section>

      <CustomerFormDialog target={formTarget} onClose={() => setFormTarget(null)} onOpenCustomer={(id) => goTo(`/customers/${id}`)} />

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
