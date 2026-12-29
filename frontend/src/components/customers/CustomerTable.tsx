"use client";

import { CardCell, CardTable, CardTableBody, CardTableHeader, CardTableStatus, ShortCardRow } from "@/components/data/CardTable";
import { Day } from "@/components/data/Day";
import { RowAction, RowMenu } from "@/components/data/RowAction";
import type { ReactNode } from "react";
import Link from "next/link";
import { Edit2, Eye, MessageCircle, Phone, Trash2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { TableHead } from "@/components/ui/table";
import type { Customer } from "@/lib/api/types";
import { cn } from "cn";
import { dayFirst, isolated, telUrl, whatsappUrl } from "@/lib/format";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { CustomerLink } from "./CustomerLink";
import { CustomerTypeBadge, CustomerTypeIcon, passportState } from "./customer-utils";

/** One page of customers. Actions are always visible (touch screens, keyboards). */
export function CustomerTable({
  customers,
  loading,
  failed,
  empty,
  onEdit,
  onDelete,
}: {
  customers: Customer[];
  loading: boolean;
  failed: boolean;
  /** In place of the rows when there are none. */
  empty: ReactNode;
  onEdit: (customer: Customer) => void;
  /** Left out for users who may not delete (the 'record.delete' right). */
  onDelete?: (customer: Customer) => void;
}) {
  const t = useTranslations("customers.row");
  const column = useTranslations("customers.table");
  const common = useTranslations("common");
  const short = useTranslations("customers.short");
  const list = useTranslations("common.list");
  const stored = useStoredLabels();
  return (
    <CardTable wide className="min-h-[400px]">
      <CardTableHeader>
        <TableHead className="px-6">{column("customer")}</TableHead>
        <TableHead>{column("type")}</TableHead>
        <TableHead>{column("passport")}</TableHead>
        <TableHead>{column("birth")}</TableHead>
        <TableHead>{column("contact")}</TableHead>
        <TableHead className="text-center">{column("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody short>
        {customers.length === 0 ? (
          <CardTableStatus loading={loading} failed={failed} columns={6} rows={6} empty={empty} />
        ) : (
          customers.map((c) => {
            const corporate = c.type === "Corporate";
            const passport = passportState(c.passportExpiry);
            const call = telUrl(c.phone || c.whatsapp);
            const whatsapp = whatsappUrl(c.whatsapp || c.phone);
            return (
              <ShortCardRow
                key={c.id}
                className={cn(loading && "opacity-60")}
                short={{
                  icon: <CustomerTypeIcon type={c.type} />,
                  title: c.name,
                  amount: (
                    <bdi dir="ltr" className="font-mono text-sm">
                      {c.phone || c.whatsapp}
                    </bdi>
                  ),
                  line: (
                    <bdi dir="ltr" className="uppercase">
                      {c.nameLatin}
                    </bdi>
                  ),
                  // A company has no passport; one being renewed needs nothing more.
                  note: corporate ? null : c.passportRenewing ? (
                    <span className="font-medium text-orange-700">{short("renewing")}</span>
                  ) : passport === "expired" ? (
                    <span className="font-bold text-red-700">{short("expired")}</span>
                  ) : passport === "soon" ? (
                    <span className="font-medium text-orange-700">{short("soon", { date: isolated(dayFirst(c.passportExpiry!)) })}</span>
                  ) : null,
                  page: { href: `/customers/${c.id}`, label: list("details", { name: isolated(c.name) }) },
                }}
              >
                <CardCell layout="title" className="px-6">
                  <CustomerLink id={c.id} name={c.name} />
                  <p dir="ltr" className="mt-0.5 text-page-start font-mono text-sm tracking-wider text-gray-500 uppercase">
                    {c.nameLatin || "—"}
                  </p>
                </CardCell>
                <CardCell label={column("type")}>
                  <CustomerTypeBadge type={c.type} />
                </CardCell>
                <CardCell label={column("passport")} className="text-sm">
                  {corporate ? (
                    <span className="text-gray-500">{t("company")}</span>
                  ) : (
                    <>
                      <div className="as-table:flex as-table:flex-wrap as-table:gap-x-3">
                        <p className="font-bold text-gray-900 as-cards:mb-0.5">
                          {t.rich("passport", { value: c.passport || "—", v: (chunks) => <span className="font-mono">{chunks}</span> })}
                        </p>
                        {/* In a table, only when there is one: the rows stay low. */}
                        <p className={cn("text-gray-500 as-cards:mb-0.5", !c.nin && "as-table:hidden")}>
                          {t.rich("nin", { value: c.nin || "—", v: (chunks) => <span className="font-mono">{chunks}</span> })}
                        </p>
                      </div>
                      <div className="as-table:flex as-table:flex-wrap as-table:gap-x-3">
                        <p
                          className={cn(
                            "text-xs font-bold",
                            passport === "expired" ? "text-red-700" : passport === "soon" ? "text-orange-700" : "text-gray-500",
                          )}
                        >
                          {t.rich("expires", {
                            value: dayFirst(c.passportExpiry || "—"),
                            v: (chunks) => (
                              <bdi dir="ltr" className="whitespace-nowrap">
                                {chunks}
                              </bdi>
                            ),
                          })}
                          {passport === "expired" && ` ${t("expired")}`}
                        </p>
                        {c.passportRenewing && <p className="font-bold text-orange-700">{t("renewing")}</p>}
                      </div>
                    </>
                  )}
                </CardCell>
                <CardCell label={column("birth")} className="text-sm">
                  {corporate ? (
                    <span className="text-gray-500">—</span>
                  ) : (
                    <>
                      <p className="font-bold text-gray-900 as-cards:mb-0.5">
                        <Day date={c.dateOfBirth} />
                      </p>
                      <div className="as-table:flex as-table:gap-x-2">
                        <p className="text-gray-600 as-cards:mb-0.5">{stored.nationality(c.nationality) || "—"}</p>
                        <p className="text-gray-600">
                          {t.rich("blood", {
                            value: c.bloodType || "?",
                            v: (chunks) => (
                              <span dir="ltr" className="font-mono">
                                {chunks}
                              </span>
                            ),
                          })}
                        </p>
                      </div>
                    </>
                  )}
                </CardCell>
                <CardCell label={column("contact")}>
                  {call ? (
                    <div className="flex w-max items-center gap-1 as-cards:w-auto as-cards:flex-wrap as-cards:justify-end">
                      <a
                        href={call}
                        className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-3 py-1 text-sm as-cards:py-1.5 text-gray-600 transition hover:bg-blue-50 hover:text-blue-700"
                        aria-label={common("callLabel", { name: c.name, phone: c.phone || c.whatsapp || "" })}
                      >
                        <Phone aria-hidden className="size-3.5" />
                        <span dir="ltr" className="font-mono">
                          {c.phone || c.whatsapp}
                        </span>
                      </a>
                      {whatsapp && (
                        <RowAction
                          icon={<MessageCircle aria-hidden />}
                          word={list("whatsapp")}
                          label={t("whatsapp", { name: c.name })}
                          title={t("whatsapp", { name: c.name })}
                          href={whatsapp}
                          className="hover:bg-green-50 hover:text-green-700"
                        />
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-500">{common("noPhone")}</span>
                  )}
                  {c.email && (
                    <p
                      dir="ltr"
                      title={c.email}
                      className="max-w-[140px] truncate as-cards:mt-1 text-page-start text-xs text-gray-500 as-cards:max-w-none"
                    >
                      {c.email}
                    </p>
                  )}
                </CardCell>
                <CardCell layout="actions">
                  <div className="flex items-center justify-center gap-1">
                    {/* On cards, the row itself goes there. */}
                    <Button asChild variant="ghost" size="icon-sm" title={t("viewTitle")} className="as-cards:hidden">
                      <Link href={`/customers/${c.id}`} aria-label={t("view", { name: c.name })}>
                        <Eye aria-hidden />
                      </Link>
                    </Button>
                    <RowAction
                      icon={<Edit2 aria-hidden />}
                      word={common("edit")}
                      label={t("edit", { name: c.name })}
                      title={common("edit")}
                      onClick={() => onEdit(c)}
                    />
                    {onDelete && (
                      <RowMenu label={t("more", { name: isolated(c.name) })}>
                        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(c)}>
                          <Trash2 aria-hidden /> {t("delete", { name: isolated(c.name) })}
                        </DropdownMenuItem>
                      </RowMenu>
                    )}
                  </div>
                </CardCell>
              </ShortCardRow>
            );
          })
        )}
      </CardTableBody>
    </CardTable>
  );
}
