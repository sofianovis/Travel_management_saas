"use client";

import { useState } from "react";
import { MoonStar, TicketPlus, UserPlus, Wallet, type LucideIcon } from "lucide-react";
import { useTranslations } from "use-intl";
import { BookingFormDialog } from "@/components/bookings/BookingFormDialog";
import { CustomerFormDialog } from "@/components/customers/CustomerFormDialog";
import { Day } from "@/components/data/Day";
import { ReadFailed } from "@/components/data/ReadFailed";
import { TransactionFormDialog } from "@/components/finance/TransactionFormDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { UmrahBookingDialog } from "@/components/umrah/UmrahBookingDialog";
import { useUmrahSummary } from "@/lib/api/queries";
import { businessToday } from "@/lib/format";
import { useGoTo } from "@/lib/use-back-button";
import { cn } from "cn";

type Entry = "booking" | "umrah" | "payment" | "customer";
const ENTRIES = [
  { entry: "booking", icon: TicketPlus },
  { entry: "umrah", icon: MoonStar },
  { entry: "payment", icon: Wallet },
  { entry: "customer", icon: UserPlus },
] as const satisfies ReadonlyArray<{ entry: Entry; icon: LucideIcon }>;

/** The four entries staff make most, opened without leaving the page. */
export function QuickEntries() {
  const t = useTranslations("dashboard.entries");
  const goTo = useGoTo();
  const [open, setOpen] = useState<Entry | null>(null);
  const [packageId, setPackageId] = useState<string | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <div role="group" aria-label={t("label")} className="mb-6 grid grid-cols-4 gap-2 sm:gap-4">
        {ENTRIES.map(({ entry, icon: Icon }, i) => (
          <Button
            key={entry}
            variant={i === 0 ? "default" : "outline"}
            onClick={() => setOpen(entry)}
            aria-label={t(`${entry}Label`)}
            className={cn(
              "h-auto min-w-0 flex-col gap-1.5 rounded-2xl px-1 py-3 text-xs whitespace-normal sm:flex-row sm:gap-2 sm:py-4 sm:text-base [&_svg]:size-6!",
              i > 0 && "bg-card",
            )}
          >
            <Icon aria-hidden /> {t(entry)}
          </Button>
        ))}
      </div>
      <BookingFormDialog target={open === "booking" ? { kind: "create" } : null} onClose={close} />
      <TransactionFormDialog open={open === "payment"} onClose={close} />
      <CustomerFormDialog
        target={open === "customer" ? { kind: "create" } : null}
        onClose={close}
        onOpenCustomer={(id) => goTo(`/customers/${id}`)}
      />
      <ProgrammeDialog
        open={open === "umrah"}
        onClose={close}
        onChoose={(id) => {
          close();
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
