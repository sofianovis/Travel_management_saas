"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "use-intl";
import { BookingFormDialog } from "@/components/bookings/BookingFormDialog";
import { CustomerFormDialog } from "@/components/customers/CustomerFormDialog";
import { Day } from "@/components/data/Day";
import { ReadFailed } from "@/components/data/ReadFailed";
import { TransactionFormDialog } from "@/components/finance/TransactionFormDialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { UmrahBookingDialog } from "@/components/umrah/UmrahBookingDialog";
import { useUmrahSummary } from "@/lib/api/queries";
import { businessToday } from "@/lib/format";
import { useGoTo } from "@/lib/use-back-button";
import type { Entry } from "./entries";

/** The window of the entry chosen, opened over whatever page is on screen. */
export function EntryWindows({ entry, onClose }: { entry: Entry | null; onClose: () => void }) {
  const goTo = useGoTo();
  const pathname = usePathname();
  const [packageId, setPackageId] = useState<string | null>(null);
  return (
    <>
      <BookingFormDialog target={entry === "booking" ? { kind: "create" } : null} onClose={onClose} />
      <TransactionFormDialog open={entry === "payment"} onClose={onClose} />
      <CustomerFormDialog
        target={entry === "customer" ? { kind: "create" } : null}
        onClose={onClose}
        onOpenCustomer={(id) => {
          const file = `/customers/${id}`;
          // Their file is the page underneath: closing the window shows it.
          if (pathname === file) onClose();
          else goTo(file);
        }}
      />
      <ProgrammeDialog
        open={entry === "umrah"}
        onClose={onClose}
        onChoose={(id) => {
          onClose();
          setPackageId(id);
        }}
      />
      <UmrahBookingDialog packageId={packageId} onClose={() => setPackageId(null)} />
    </>
  );
}

/** An Umrah booking is made on a programme: which one? Those open, the first to leave first. */
function ProgrammeDialog({ open, onClose, onChoose }: { open: boolean; onClose: () => void; onChoose: (id: string) => void }) {
  const t = useTranslations("dashboard.entries.programme");
  const seats = useTranslations("dashboard.groups");
  const { data, isError } = useUmrahSummary();
  const today = businessToday();
  const programmes = data
    ?.filter((p) => p.status === "open" && (p.departure === null || p.departure >= today))
    .sort((a, b) => (a.departure ?? "9").localeCompare(b.departure ?? "9"));
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{programmes?.length === 0 ? t("none") : t("body")}</DialogDescription>
        </DialogHeader>
        {!programmes && (isError ? <ReadFailed /> : <Skeleton className="h-32 w-full" />)}
        <ul className="space-y-2">
          {programmes?.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onChoose(p.id)}
                className="block w-full rounded-xl border p-3 text-start text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="block font-bold text-gray-900">{p.name}</span>
                <span className="mt-1 flex justify-between gap-2 text-gray-600">
                  <Day date={p.departure} />
                  <span>{seats("seats", { booked: p.booked, capacity: p.capacity })}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
