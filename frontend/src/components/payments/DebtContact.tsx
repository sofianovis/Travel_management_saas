"use client";

import { useState } from "react";
import { MessageCircle, Phone } from "lucide-react";
import { useTranslations } from "use-intl";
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
import { RowAction } from "@/components/data/RowAction";
import { Button } from "@/components/ui/button";
import { useDebtReminder } from "@/components/finance/use-debt-reminder";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { Debt, Reminded } from "@/lib/api/types";
import { businessToday, isolated, isolatedDay, telUrl } from "@/lib/format";
import { REMINDED_DAYS } from "@/lib/payments/due";

/**
 * Calls a customer who owes money, or writes to them on WhatsApp, then asks
 * whether they were reminded (decided 2026-12-28): opening WhatsApp does not
 * prove that anything was sent, nor a call that somebody answered.
 * `inRow`: at the end of a CardTable's row, where phones show words.
 */
export function DebtContact({ debt, inRow = false }: { debt: Debt; inRow?: boolean }) {
  const t = useTranslations("payments.contact");
  const list = useTranslations("common.list");
  const run = useApiAction();
  const [asking, setAsking] = useState<Reminded["channel"] | null>(null);
  const [busy, setBusy] = useState(false);
  const message = useDebtReminder()(debt);
  const call = telUrl(debt.phone);
  const name = isolated(debt.customerName);

  const record = async () => {
    setBusy(true);
    const result = await run((save) => save.post(`/finance/reminders/${debt.id}`, { channel: asking }), {
      success: t("saved"),
      invalidate: [queryKeys.finance, queryKeys.activity],
    });
    setBusy(false);
    if (result.over) setAsking(null);
  };

  return (
    <>
      {inRow && call && (
        <RowAction
          icon={<Phone aria-hidden />}
          word={t("call")}
          label={t("callLabel", { name })}
          title={t("call")}
          href={call}
          onClick={() => setAsking("call")}
        />
      )}
      {inRow && message && (
        <RowAction
          icon={<MessageCircle aria-hidden />}
          word={list("whatsapp")}
          label={t("whatsappLabel", { name })}
          title={t("whatsapp")}
          href={message}
          onClick={() => setAsking("whatsapp")}
          className="text-green-700 hover:bg-green-50 hover:text-green-800"
        />
      )}
      {!inRow && call && (
        <Button asChild variant="outline" size="icon" title={t("call")}>
          <a href={call} onClick={() => setAsking("call")} aria-label={t("callLabel", { name })}>
            <Phone aria-hidden />
          </a>
        </Button>
      )}
      {!inRow && message && (
        <Button asChild variant="outline" size="icon" title={t("whatsapp")} className="text-green-700 hover:bg-green-50 hover:text-green-800">
          <a href={message} target="_blank" rel="noreferrer" onClick={() => setAsking("whatsapp")} aria-label={t("whatsappLabel", { name })}>
            <MessageCircle aria-hidden />
          </a>
        </Button>
      )}
      <AlertDialog open={asking !== null} onOpenChange={(open) => !open && !busy && setAsking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ask", { name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("askBody", { days: REMINDED_DAYS })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("no")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                // The question stays until the API answers.
                e.preventDefault();
                void record();
              }}
            >
              {t("yes")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** "Reminded on 26/12/2026 by Amine"; nothing when they never were. */
export function RemindedLine({ reminded }: { reminded: Reminded | null }) {
  const t = useTranslations("payments.contact");
  if (!reminded) return null;
  const date = isolatedDay(businessToday(new Date(reminded.at)));
  return (
    <p className="text-xs text-blue-800">{reminded.by ? t("remindedBy", { date, name: isolated(reminded.by.name) }) : t("reminded", { date })}</p>
  );
}
