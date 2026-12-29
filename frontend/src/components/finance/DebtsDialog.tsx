"use client";

import { CardCell, CardTable, CardTableBody, CardTableHeader, CardTableStatus, ShortCardRow } from "@/components/data/CardTable";
import { useState } from "react";
import { BranchShown } from "@/components/data/BranchShown";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { CustomerLink } from "@/components/customers/CustomerLink";
import { Day } from "@/components/data/Day";
import { PhoneLink } from "@/components/data/PhoneLink";
import { useTranslations } from "use-intl";
import { BellRing, MoonStar, Wallet } from "lucide-react";
import { BookingTypeIcon } from "@/components/bookings/booking-utils";
import { DebtContact, RemindedLine } from "@/components/payments/DebtContact";
import { DueLines } from "@/components/payments/DueLines";
import { useShortDue } from "@/components/payments/use-short-due";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { SearchInput } from "@/components/form/SearchInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TableHead } from "@/components/ui/table";
import { useDebts } from "@/lib/api/queries";
import type { Debt } from "@/lib/api/types";
import { businessToday, isolatedDay } from "@/lib/format";
import { textMatcher } from "@/lib/search-text";
import { useMoney } from "@/lib/i18n/use-money";
import { debtGroups, type DebtFilter } from "@/lib/payments/due";
import { FINANCE_KEYS, debtPaymentTarget } from "./finance-utils";

const FILTERS = ["all", "late", "soon", "leaving"] as const satisfies readonly DebtFilter[];

/** The filter the dashboard asks for in its link; everything otherwise. */
export const debtFilter = (value: string | null): DebtFilter => FILTERS.find((filter) => filter === value) ?? "all";

/**
 * Every booking with money still due, general and Umrah, the most urgent
 * first, with a payment button on each. `startWith`: the filter on when it opens.
 */
export function DebtsDialog({ open, startWith, onClose }: { open: boolean; startWith: DebtFilter; onClose: () => void }) {
  const t = useTranslations("finance.debts");
  const money = useMoney();
  const { data: debts, isError } = useDebts({}, open);
  const [paying, setPaying] = useState<Debt | null>(null);
  const [filter, setFilter] = useState(startWith);
  const [term, setTerm] = useState("");
  const matches = textMatcher(term);
  const found = (debts ?? []).filter((d) => !term.trim() || matches([d.customerName, d.reference, d.title], [d.phone]));
  // The numbers on the filters and the sums are those of what was searched.
  const groups = debtGroups(found, businessToday());
  const shown = groups[filter];

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) return;
          // The next opening shows everything that is owed.
          setTerm("");
          onClose();
        }}
      >
        <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_1fr] overflow-hidden sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>
              {!shown.debts.length
                ? t("description")
                : filter === "all"
                  ? t("summary.all", { count: shown.debts.length, amount: money(shown.amount), late: money(groups.late.amount) })
                  : t(`summary.${filter}`, { count: shown.debts.length, amount: money(shown.amount) })}
            </DialogDescription>
            <BranchShown shared="umrah" className="mt-0" />
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-3">
            <ChoiceButtons
              label={t("filter")}
              options={FILTERS.map((value) => ({ value, label: t(`filters.${value}`, { count: groups[value].debts.length }) }))}
              value={filter}
              onChange={setFilter}
            />
            <SearchInput value={term} onChange={setTerm} label={t("search")} placeholder={t("searchHint")} className="min-w-56 flex-1" />
          </div>
          {/* Phones: closer to the edges of the window, for the names. */}
          <div className="overflow-y-auto max-md:-mx-3">
            <CardTable>
              <CardTableHeader>
                <TableHead>{t("customer")}</TableHead>
                <TableHead>{t("booking")}</TableHead>
                <TableHead>{t("price")}</TableHead>
                <TableHead>{t("paid")}</TableHead>
                <TableHead>{t("due")}</TableHead>
                <TableHead className="text-center">{t("actions")}</TableHead>
              </CardTableHeader>
              <CardTableBody short>
                {!shown.debts.length ? (
                  <CardTableStatus
                    loading={!debts && !isError}
                    columns={6}
                    rows={3}
                    failed={!debts}
                    empty={debts?.length && term.trim() ? t("noMatch") : t(`empty.${filter}`)}
                  />
                ) : (
                  shown.debts.map((d) => <DebtRow key={d.id} debt={d} onPay={() => setPaying(d)} />)
                )}
              </CardTableBody>
            </CardTable>
          </div>
        </DialogContent>
      </Dialog>

      <PaymentDialog target={paying && debtPaymentTarget(paying)} invalidate={FINANCE_KEYS} onClose={() => setPaying(null)} />
    </>
  );
}

function DebtRow({ debt: d, onPay }: { debt: Debt; onPay: () => void }) {
  const t = useTranslations("finance.debts");
  const finance = useTranslations("finance");
  const labels = useTranslations("labels");
  const money = useMoney();
  const contact = useTranslations("payments.contact");
  const shortDue = useShortDue();
  return (
    <ShortCardRow
      short={{
        icon: d.bookingType ? (
          <BookingTypeIcon type={d.bookingType} />
        ) : (
          <>
            <MoonStar aria-hidden className="size-4" />
            <span className="sr-only">{finance("umrah")}</span>
          </>
        ),
        title: d.customerName,
        line: (
          <>
            {d.reminded && (
              <span className="me-1.5 text-blue-800">
                <BellRing aria-hidden className="inline size-3" />
                <span className="sr-only">{contact("reminded", { date: isolatedDay(businessToday(new Date(d.reminded.at))) })}</span>
              </span>
            )}
            {d.title && <bdi>{d.title}</bdi>}
            {d.title && d.date && " · "}
            {d.date && <Day date={d.date} />}
          </>
        ),
        ...shortDue(d),
      }}
    >
      <CardCell layout="title">
        <CustomerLink id={d.customerId} name={d.customerName} />
        <PhoneLink phone={d.phone} name={d.customerName} />
      </CardCell>
      <CardCell label={t("booking")}>
        <p className="text-sm">
          {d.bookingType ? labels(`bookingType.${d.bookingType}`) : finance("umrah")}{" "}
          <span dir="ltr" className="font-mono text-sm font-bold">
            {d.reference}
          </span>
        </p>
        <p className="text-xs text-gray-500">
          {/* Isolated, so the date keeps its order next to a title in the other direction. */}
          {d.title && <bdi>{d.title}</bdi>}
          {d.title && d.date && " · "}
          {d.date && <Day date={d.date} />}
        </p>
      </CardCell>
      <CardCell label={t("price")}>{money(d.total)}</CardCell>
      <CardCell label={t("paid")} className="text-green-700">
        {money(d.paidAmount)}
        {d.pendingAmount > 0 && <p className="text-xs text-orange-700">{finance("pending", { amount: money(d.pendingAmount) })}</p>}
      </CardCell>
      <CardCell label={t("due")}>
        <p className="font-bold text-gray-900">{money(d.remaining)}</p>
        <DueLines late={d.late} next={d.next} remaining={d.remaining} />
        <RemindedLine reminded={d.reminded} />
      </CardCell>
      <CardCell layout="actions">
        <div className="flex items-center justify-center gap-1 as-cards:flex-wrap">
          <Button size="sm" variant="outline" onClick={onPay} aria-label={t("payLabel", { reference: d.reference })}>
            <Wallet aria-hidden /> {t("pay")}
          </Button>
          <DebtContact debt={d} inRow />
        </div>
      </CardCell>
    </ShortCardRow>
  );
}
