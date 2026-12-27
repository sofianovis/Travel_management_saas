"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { Day } from "@/components/data/Day";
import { useCan } from "@/components/shell/SessionContext";
import { Latest } from "@/components/form/Latest";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTyped } from "@/components/ui/window-guard";
import { api } from "@/lib/api/client";
import { useApiAction } from "@/lib/api/queries";
import type { UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { businessToday, isolated, isolatedDay } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { openPayments, readRows, toRows } from "@/lib/umrah/instalments";
import { editOf } from "@/lib/saving/edit";
import { InstalmentsEditor } from "./InstalmentsEditor";
import { UMRAH_KEYS } from "./umrah-utils";

interface InstalmentsDialogProps {
  booking: UmrahBooking | null;
  /** Of the programme: the last day to pay when the terms do not say. */
  departure: string | null;
  onClose: () => void;
}

/** Only served with its programme. Gone from it, the API will say so on save. */
const readBooking = async (booking: UmrahBooking) =>
  (await api.get<UmrahPackageDetail>(`/umrah/${booking.packageId}`)).bookings.find(({ id }) => id === booking.id) ?? booking;

/** The payment dates of a booking: what is paid, and other dates or amounts for what is left. */
export function InstalmentsDialog({ booking, departure, onClose }: InstalmentsDialogProps) {
  const t = useTranslations("umrahTerms.plan");
  return (
    <Dialog open={booking !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        {booking && (
          <Latest key={booking.id} title={t("dialogTitle", { reference: booking.reference })} read={() => readBooking(booking)}>
            {(latest) => <Dates booking={latest} departure={departure} onDone={onClose} />}
          </Latest>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Dates({ booking, departure, onDone }: { booking: UmrahBooking; departure: string | null; onDone: () => void }) {
  const t = useTranslations("umrahTerms.plan");
  const money = useMoney();
  const run = useApiAction();
  const mayExtend = useCan()("payment.extend");
  const open = openPayments(booking.instalments);
  const [rows, setRows] = useState(() => toRows(open));
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  useTyped(JSON.stringify(rows) !== JSON.stringify(toRows(open)), busy);
  const rules = {
    left: booking.remaining,
    today: businessToday(),
    lastDay: booking.balanceDue ?? departure ?? "",
    agreed: open.map((line) => line.dueOn),
    mayExtend,
  };
  const paid = booking.instalments.filter((line) => line.paid > 0);

  const save = async () => {
    const { valid, lines } = readRows(rows, rules);
    if (!valid) return setChecked(true);
    setBusy(true);
    const edit = editOf({ instalments: open }, { instalments: lines }, { instalments: open });
    const written = (lines: unknown) =>
      (lines as ReturnType<typeof openPayments>).map(({ dueOn, amount }) => `${isolatedDay(dueOn)} ${isolated(money(amount))}`).join(" · ") || null;
    const names = { instalments: { label: t("dialogTitle", { reference: booking.reference }), text: written } };
    const result = await run((save) => save.edit(`/umrah/bookings/${booking.id}/instalments`, edit, names), {
      success: t("saved"),
      invalidate: UMRAH_KEYS,
      fallback: t("saveFailed"),
    });
    setBusy(false);
    if (result.over) onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("dialogTitle", { reference: booking.reference })}</DialogTitle>
        <DialogDescription>{booking.customer.name}</DialogDescription>
      </DialogHeader>

      {paid.length > 0 && (
        <section aria-label={t("paid")} className="rounded-xl bg-muted p-3 text-sm">
          <h3 className="mb-1.5 text-xs text-muted-foreground">{t("paid")}</h3>
          <ul className="space-y-1">
            {paid.map((line) => (
              <li key={line.dueOn} className="flex items-center gap-2">
                <Check aria-hidden className="size-4 shrink-0 text-green-700" />
                <Day date={line.dueOn} />
                <b className="ms-auto">{money(line.paid)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label={t("left", { amount: money(booking.remaining) })} className="space-y-3">
        <h3 className="text-sm font-bold">{t("left", { amount: money(booking.remaining) })}</h3>
        <InstalmentsEditor rows={rows} onChange={setRows} rules={rules} checked={checked} />
      </section>
      <p className="text-xs text-muted-foreground">{t("help")}</p>

      <DialogFooter>
        <DialogCancel />
        <Button type="button" onClick={() => void save()} disabled={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {t("save")}
        </Button>
      </DialogFooter>
    </>
  );
}
