"use client";

import { useState } from "react";
import { ChevronDown, Printer } from "lucide-react";
import { useTranslations } from "use-intl";
import { VoidEntryDialog } from "@/components/finance/EntryDialogs";
import { VoucherPrint } from "@/components/finance/VoucherPrint";
import { SignedAmount, StatusBadge, twoBranches } from "@/components/finance/finance-utils";
import { Button } from "@/components/ui/button";
import type { BookingPayments, LedgerEntry } from "@/lib/api/types";
import { cn } from "cn";
import { Day } from "@/components/data/Day";

/**
 * The payments and refunds of a booking, latest first, each with its receipt.
 * One typed by mistake is cancelled here with a reason: the line stays,
 * crossed out.
 */
export function PaymentLines({ payments }: { payments: BookingPayments }) {
  const t = useTranslations("payments.entries");
  const [open, setOpen] = useState(true);
  const [voiding, setVoiding] = useState<LedgerEntry | null>(null);
  const [printing, setPrinting] = useState<LedgerEntry | null>(null);
  const { entries, everPaid } = payments;
  if (!everPaid) return null;
  if (entries.length === 0) return <p className="text-xs text-muted-foreground">{t("hidden")}</p>;
  return (
    <section className="rounded-xl border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {t("title", { count: entries.length })}
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <>
          {entries.some((entry) => entry.mayVoid) && <p className="px-3 pb-2 text-xs text-muted-foreground">{t("help")}</p>}
          <ul className="max-h-48 divide-y overflow-y-auto border-t">
            {entries.map((entry) => (
              <PaymentLine key={entry.id} entry={entry} onPrint={() => setPrinting(entry)} onVoid={() => setVoiding(entry)} />
            ))}
          </ul>
        </>
      )}
      <VoidEntryDialog entry={voiding} onClose={() => setVoiding(null)} />
      {printing && <VoucherPrint key={printing.id} entry={printing} onDone={() => setPrinting(null)} />}
    </section>
  );
}

function PaymentLine({ entry: e, onPrint, onVoid }: { entry: LedgerEntry; onPrint: () => void; onVoid: () => void }) {
  const t = useTranslations("payments.entries");
  const table = useTranslations("finance.table");
  const labels = useTranslations("labels");
  const branches = twoBranches(e);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-sm">
      <div className="min-w-40 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <SignedAmount type={e.type} status={e.status} amount={e.amount} />
          <span className="text-xs text-gray-700">{labels(`paymentMethod.${e.method}`)}</span>
          {e.status !== "confirmed" && <StatusBadge status={e.status} />}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <Day date={e.date} /> · <bdi>{e.reference}</bdi>
          {e.createdBy && (
            <>
              {" "}
              · <bdi>{e.createdBy.name}</bdi>
            </>
          )}
        </p>
        {branches && <p className="text-xs text-blue-800">{table("branches", branches)}</p>}
        {e.statusNote && (
          <p className="text-xs font-medium text-gray-700">
            {table(e.status === "voided" ? "voidReason" : "bankNote", { note: e.statusNote })}
            {e.statusChangedBy && ` (${e.statusChangedBy.name})`}
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        {/* One that bounced or was cancelled brought no money: it has no receipt. */}
        {(e.status === "confirmed" || e.status === "pending") && (
          <Button type="button" size="sm" variant="outline" onClick={onPrint} aria-label={table("printLabel", { reference: e.reference })}>
            <Printer aria-hidden /> {t("receipt")}
          </Button>
        )}
        {e.mayVoid && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onVoid}
            aria-label={t("voidLabel", { reference: e.reference })}
            className="hover:bg-red-50 hover:text-red-600"
          >
            {t("void")}
          </Button>
        )}
      </div>
    </li>
  );
}
